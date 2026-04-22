package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// TaskRepository persists domain.Task rows in the `tasks` table plus the
// many-to-many `task_dependencies` join.  All methods honour DBTXFromContext
// so callers drive atomicity through app.TxRunner.WithTx.
//
// A few cross-cutting helpers (UpdateStatusForTasks, ListIDsByStatus, Exists)
// are consumed by Dev-3's StatusService and ColumnService; they live here so
// the task table stays encapsulated in one file.
type TaskRepository struct {
	DB *sql.DB
}

func NewTaskRepository(db *sql.DB) *TaskRepository { return &TaskRepository{DB: db} }

const taskSelectCols = `id, title, description, status_id, priority,
                        due_date, start_date, sort_order, created_at, updated_at`

// scanTask reads one row in the standard column order into a domain.Task.
// Nullable date columns stay as *string (nil when SQL NULL).  DependsOn is
// initialised to an empty slice and filled by loadDependencies.
func scanTask(row interface {
	Scan(dest ...any) error
}) (domain.Task, error) {
	var (
		t     domain.Task
		due   sql.NullString
		start sql.NullString
	)
	if err := row.Scan(
		&t.ID, &t.Title, &t.Description, &t.Status, &t.Priority,
		&due, &start, &t.SortOrder, &t.CreatedAt, &t.UpdatedAt,
	); err != nil {
		return domain.Task{}, err
	}
	if due.Valid {
		v := due.String
		t.DueDate = &v
	}
	if start.Valid {
		v := start.String
		t.StartDate = &v
	}
	t.DependsOn = []string{}
	return t, nil
}

// loadDependencies fills DependsOn for every task in tasks with one IN-query.
func loadDependencies(ctx context.Context, q DBTX, tasks []domain.Task) error {
	if len(tasks) == 0 {
		return nil
	}
	placeholders := make([]string, len(tasks))
	args := make([]any, len(tasks))
	idx := make(map[string]int, len(tasks))
	for i, t := range tasks {
		placeholders[i] = "?"
		args[i] = t.ID
		idx[t.ID] = i
		tasks[i].DependsOn = []string{}
	}
	query := `SELECT task_id, depends_on_id FROM task_dependencies
	          WHERE task_id IN (` + strings.Join(placeholders, ",") + `)
	          ORDER BY task_id, depends_on_id`
	rows, err := q.QueryContext(ctx, query, args...)
	if err != nil {
		return fmt.Errorf("task deps load: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var taskID, depID string
		if err := rows.Scan(&taskID, &depID); err != nil {
			return fmt.Errorf("task deps scan: %w", err)
		}
		if i, ok := idx[taskID]; ok {
			tasks[i].DependsOn = append(tasks[i].DependsOn, depID)
		}
	}
	return rows.Err()
}

func (r *TaskRepository) Get(ctx context.Context, id string) (domain.Task, error) {
	q := DBTXFromContext(ctx, r.DB)
	row := q.QueryRowContext(ctx,
		`SELECT `+taskSelectCols+` FROM tasks WHERE id = ?`, id,
	)
	t, err := scanTask(row)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.Task{}, fmt.Errorf("task %s: %w", id, domain.ErrNotFound)
	}
	if err != nil {
		return domain.Task{}, fmt.Errorf("task get: %w", err)
	}
	tasks := []domain.Task{t}
	if err := loadDependencies(ctx, q, tasks); err != nil {
		return domain.Task{}, err
	}
	return tasks[0], nil
}

// List returns every task ordered by (sort_order, created_at, id) ascending.
// The compound key produces stable output across rapid POSTs that may land
// on the same RFC-3339 second.
func (r *TaskRepository) List(ctx context.Context) ([]domain.Task, error) {
	q := DBTXFromContext(ctx, r.DB)
	rows, err := q.QueryContext(ctx,
		`SELECT `+taskSelectCols+` FROM tasks
		 ORDER BY sort_order ASC, created_at ASC, id ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("task list: %w", err)
	}
	defer rows.Close()

	out := make([]domain.Task, 0)
	for rows.Next() {
		t, err := scanTask(rows)
		if err != nil {
			return nil, fmt.Errorf("task scan: %w", err)
		}
		out = append(out, t)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if err := loadDependencies(ctx, q, out); err != nil {
		return nil, err
	}
	return out, nil
}

// Create inserts a new row plus its dependency edges.  Fields (id, timestamps,
// sort_order) come fully formed from the service.
func (r *TaskRepository) Create(ctx context.Context, t domain.Task) (domain.Task, error) {
	q := DBTXFromContext(ctx, r.DB)
	if _, err := q.ExecContext(ctx,
		`INSERT INTO tasks (id, title, description, status_id, priority,
		                    due_date, start_date, sort_order, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		t.ID, t.Title, t.Description, t.Status, t.Priority,
		nullableString(t.DueDate), nullableString(t.StartDate),
		t.SortOrder, t.CreatedAt, t.UpdatedAt,
	); err != nil {
		return domain.Task{}, fmt.Errorf("task insert: %w", err)
	}
	if err := r.replaceDependencies(ctx, q, t.ID, t.DependsOn); err != nil {
		return domain.Task{}, err
	}
	return r.Get(ctx, t.ID)
}

// UpdateStatus changes only the status_id column of one task, leaving every
// other field (including task_dependencies) untouched.  ColumnService uses
// this when it moves a task across columns; TaskService uses Replace for
// its full PATCH flow.
func (r *TaskRepository) UpdateStatus(ctx context.Context, id, statusID string) error {
	q := DBTXFromContext(ctx, r.DB)
	res, err := q.ExecContext(ctx,
		`UPDATE tasks SET status_id = ? WHERE id = ?`, statusID, id,
	)
	if err != nil {
		return fmt.Errorf("task update status: %w", err)
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("task %s: %w", id, domain.ErrNotFound)
	}
	return nil
}

// Replace overwrites every scalar field on the row and replaces the full
// dependency set.  The service passes a fully merged Task (existing + patch).
func (r *TaskRepository) Replace(ctx context.Context, t domain.Task) (domain.Task, error) {
	q := DBTXFromContext(ctx, r.DB)
	res, err := q.ExecContext(ctx,
		`UPDATE tasks
		    SET title = ?, description = ?, status_id = ?, priority = ?,
		        due_date = ?, start_date = ?, sort_order = ?, updated_at = ?
		  WHERE id = ?`,
		t.Title, t.Description, t.Status, t.Priority,
		nullableString(t.DueDate), nullableString(t.StartDate),
		t.SortOrder, t.UpdatedAt, t.ID,
	)
	if err != nil {
		return domain.Task{}, fmt.Errorf("task replace: %w", err)
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return domain.Task{}, fmt.Errorf("task %s: %w", t.ID, domain.ErrNotFound)
	}
	if err := r.replaceDependencies(ctx, q, t.ID, t.DependsOn); err != nil {
		return domain.Task{}, err
	}
	return r.Get(ctx, t.ID)
}

// Delete removes the task row.  task_dependencies rows referencing the task
// on either side are removed by ON DELETE CASCADE (see migration 001).
func (r *TaskRepository) Delete(ctx context.Context, id string) error {
	q := DBTXFromContext(ctx, r.DB)
	res, err := q.ExecContext(ctx, `DELETE FROM tasks WHERE id = ?`, id)
	if err != nil {
		return fmt.Errorf("task delete: %w", err)
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("task %s: %w", id, domain.ErrNotFound)
	}
	return nil
}

// ReplaceAll rewrites the entire table; used by snapshot import.
func (r *TaskRepository) ReplaceAll(ctx context.Context, tasks []domain.Task) error {
	q := DBTXFromContext(ctx, r.DB)
	if _, err := q.ExecContext(ctx, `DELETE FROM tasks`); err != nil {
		return fmt.Errorf("task replace-all delete: %w", err)
	}
	for _, t := range tasks {
		if _, err := q.ExecContext(ctx,
			`INSERT INTO tasks (id, title, description, status_id, priority,
			                    due_date, start_date, sort_order, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			t.ID, t.Title, t.Description, t.Status, t.Priority,
			nullableString(t.DueDate), nullableString(t.StartDate),
			t.SortOrder, t.CreatedAt, t.UpdatedAt,
		); err != nil {
			return fmt.Errorf("task replace-all insert: %w", err)
		}
		if err := r.replaceDependencies(ctx, q, t.ID, t.DependsOn); err != nil {
			return err
		}
	}
	return nil
}

// MaxSortOrder returns the highest sort_order present, or -1 if the table is
// empty.  The service uses this to pick a new task's sort_order.
func (r *TaskRepository) MaxSortOrder(ctx context.Context) (int, error) {
	q := DBTXFromContext(ctx, r.DB)
	var max sql.NullInt64
	if err := q.QueryRowContext(ctx, `SELECT MAX(sort_order) FROM tasks`).Scan(&max); err != nil {
		return 0, fmt.Errorf("task max sort_order: %w", err)
	}
	if !max.Valid {
		return -1, nil
	}
	return int(max.Int64), nil
}

// BuildDependencyGraph loads every task id with its outgoing dependency ids
// into a single adjacency map.  Used by the service for cycle detection
// against the would-be post-update graph.
func (r *TaskRepository) BuildDependencyGraph(ctx context.Context) (map[string][]string, error) {
	q := DBTXFromContext(ctx, r.DB)
	graph := map[string][]string{}

	idRows, err := q.QueryContext(ctx, `SELECT id FROM tasks`)
	if err != nil {
		return nil, fmt.Errorf("task ids: %w", err)
	}
	for idRows.Next() {
		var id string
		if err := idRows.Scan(&id); err != nil {
			idRows.Close()
			return nil, err
		}
		graph[id] = nil
	}
	idRows.Close()
	if err := idRows.Err(); err != nil {
		return nil, err
	}

	depRows, err := q.QueryContext(ctx, `SELECT task_id, depends_on_id FROM task_dependencies`)
	if err != nil {
		return nil, fmt.Errorf("task deps: %w", err)
	}
	defer depRows.Close()
	for depRows.Next() {
		var taskID, depID string
		if err := depRows.Scan(&taskID, &depID); err != nil {
			return nil, err
		}
		graph[taskID] = append(graph[taskID], depID)
	}
	return graph, depRows.Err()
}

// UpdateStatusForTasks bulk-reassigns every task currently at fromStatusID
// to toStatusID.  Called by StatusService.Delete (Dev-3).
func (r *TaskRepository) UpdateStatusForTasks(ctx context.Context, fromStatusID, toStatusID string) error {
	q := DBTXFromContext(ctx, r.DB)
	_, err := q.ExecContext(ctx,
		`UPDATE tasks SET status_id = ? WHERE status_id = ?`, toStatusID, fromStatusID,
	)
	if err != nil {
		return fmt.Errorf("task bulk status update: %w", err)
	}
	return nil
}

// ListIDsByStatus returns ids for every task at statusID, ordered the same
// way as List / snapshot exports.
func (r *TaskRepository) ListIDsByStatus(ctx context.Context, statusID string) ([]string, error) {
	q := DBTXFromContext(ctx, r.DB)
	rows, err := q.QueryContext(ctx,
		`SELECT id FROM tasks WHERE status_id = ? ORDER BY sort_order ASC, created_at ASC`,
		statusID,
	)
	if err != nil {
		return nil, fmt.Errorf("task ids by status: %w", err)
	}
	defer rows.Close()
	ids := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("task id scan: %w", err)
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// Exists reports whether a task with the given id is present.
func (r *TaskRepository) Exists(ctx context.Context, id string) (bool, error) {
	q := DBTXFromContext(ctx, r.DB)
	var n int
	err := q.QueryRowContext(ctx, `SELECT COUNT(*) FROM tasks WHERE id = ?`, id).Scan(&n)
	if err != nil {
		return false, fmt.Errorf("task exists: %w", err)
	}
	return n > 0, nil
}

// replaceDependencies is the delete-then-insert routine Create/Update/
// ReplaceAll share.  Small N (UI-enforced), one outer transaction — cheap.
func (r *TaskRepository) replaceDependencies(ctx context.Context, q DBTX, taskID string, deps []string) error {
	if _, err := q.ExecContext(ctx, `DELETE FROM task_dependencies WHERE task_id = ?`, taskID); err != nil {
		return fmt.Errorf("task deps clear: %w", err)
	}
	for _, dep := range deps {
		if _, err := q.ExecContext(ctx,
			`INSERT INTO task_dependencies (task_id, depends_on_id) VALUES (?, ?)`,
			taskID, dep,
		); err != nil {
			return fmt.Errorf("task deps insert: %w", err)
		}
	}
	return nil
}

// nullableString turns *string (nil-or-value) into the interface{} arg SQL
// expects: nil → SQL NULL, non-nil → the dereferenced string value.
func nullableString(s *string) any {
	if s == nil {
		return nil
	}
	return *s
}
