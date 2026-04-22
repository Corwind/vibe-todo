package sqlite

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// SnapshotRepository aggregates reads and writes across every persistent
// entity (tasks, statuses, columns, settings + their join tables) so the
// snapshot service can round-trip the full application state in one shot.
//
// This repo does NOT own schema knowledge of the other aggregates beyond
// what is required for a full replace; per-aggregate logic (e.g. cascade
// rules when a single status is deleted) lives in the dedicated repos.
type SnapshotRepository struct {
	DB *sql.DB
}

// NewSnapshotRepository binds the repo to db.
func NewSnapshotRepository(db *sql.DB) *SnapshotRepository {
	return &SnapshotRepository{DB: db}
}

// Snapshot reads the full state. Ordering: tasks by sort_order then created_at;
// columns and statuses by their explicit `position` column; column_tasks by
// their position within a column.
func (r *SnapshotRepository) Snapshot(ctx context.Context) (domain.Snapshot, error) {
	q := DBTXFromContext(ctx, r.DB)

	statuses, err := r.readStatuses(ctx, q)
	if err != nil {
		return domain.Snapshot{}, err
	}
	columns, err := r.readColumns(ctx, q)
	if err != nil {
		return domain.Snapshot{}, err
	}
	tasks, err := r.readTasks(ctx, q)
	if err != nil {
		return domain.Snapshot{}, err
	}
	settings, err := r.readSettings(ctx, q)
	if err != nil {
		return domain.Snapshot{}, err
	}

	return domain.Snapshot{
		Tasks:    tasks,
		Columns:  columns,
		Statuses: statuses,
		Settings: settings,
	}, nil
}

// Replace wipes all rows across the six tables and re-inserts the snapshot's
// entities. Must run inside an outer transaction (via app.TxRunner.WithTx);
// the repo picks the active tx off the context.
//
// Insert order respects foreign keys: statuses → columns → tasks →
// task_dependencies → column_tasks → settings.
func (r *SnapshotRepository) Replace(ctx context.Context, s domain.Snapshot) error {
	q := DBTXFromContext(ctx, r.DB)

	// Children first to satisfy the FK constraints on the parent tables.
	for _, table := range []string{
		"column_tasks",
		"task_dependencies",
		"tasks",
		"columns",
		"statuses",
		"settings",
	} {
		if _, err := q.ExecContext(ctx, "DELETE FROM "+table); err != nil {
			return fmt.Errorf("snapshot: wipe %s: %w", table, err)
		}
	}

	for i, st := range s.Statuses {
		isDefault := 0
		if st.IsDefault {
			isDefault = 1
		}
		if _, err := q.ExecContext(ctx,
			`INSERT INTO statuses (id, label, color, is_default, position) VALUES (?, ?, ?, ?, ?)`,
			st.ID, st.Label, st.Color, isDefault, i,
		); err != nil {
			return fmt.Errorf("snapshot: insert status %s: %w", st.ID, err)
		}
	}

	for i, c := range s.Columns {
		if _, err := q.ExecContext(ctx,
			`INSERT INTO columns (id, title, status_id, position) VALUES (?, ?, ?, ?)`,
			c.ID, c.Title, c.Status, i,
		); err != nil {
			return fmt.Errorf("snapshot: insert column %s: %w", c.ID, err)
		}
	}

	for _, t := range s.Tasks {
		if _, err := q.ExecContext(ctx,
			`INSERT INTO tasks
			   (id, title, description, status_id, priority, due_date, start_date,
			    sort_order, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			t.ID, t.Title, t.Description, t.Status, t.Priority,
			nullableString(t.DueDate), nullableString(t.StartDate),
			t.SortOrder, t.CreatedAt, t.UpdatedAt,
		); err != nil {
			return fmt.Errorf("snapshot: insert task %s: %w", t.ID, err)
		}
	}

	for _, t := range s.Tasks {
		for _, dep := range t.DependsOn {
			if _, err := q.ExecContext(ctx,
				`INSERT INTO task_dependencies (task_id, depends_on_id) VALUES (?, ?)`,
				t.ID, dep,
			); err != nil {
				return fmt.Errorf("snapshot: insert dep %s->%s: %w", t.ID, dep, err)
			}
		}
	}

	for _, c := range s.Columns {
		for pos, taskID := range c.TaskIDs {
			if _, err := q.ExecContext(ctx,
				`INSERT INTO column_tasks (column_id, task_id, position) VALUES (?, ?, ?)`,
				c.ID, taskID, pos,
			); err != nil {
				return fmt.Errorf("snapshot: insert column_task %s/%s: %w", c.ID, taskID, err)
			}
		}
	}

	// settings was just emptied by the DELETE loop above, so a plain INSERT
	// is sufficient — no conflict is possible.
	const insertSetting = `INSERT INTO settings (key, value) VALUES (?, ?)`
	if _, err := q.ExecContext(ctx, insertSetting, "viewMode", s.Settings.ViewMode); err != nil {
		return fmt.Errorf("snapshot: insert viewMode: %w", err)
	}
	if _, err := q.ExecContext(ctx, insertSetting, "theme", s.Settings.Theme); err != nil {
		return fmt.Errorf("snapshot: insert theme: %w", err)
	}

	return nil
}

func (r *SnapshotRepository) readStatuses(ctx context.Context, q DBTX) ([]domain.Status, error) {
	rows, err := q.QueryContext(ctx,
		`SELECT id, label, color, is_default FROM statuses ORDER BY position ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("snapshot: read statuses: %w", err)
	}
	defer rows.Close()

	out := []domain.Status{}
	for rows.Next() {
		var s domain.Status
		var isDefault int
		if err := rows.Scan(&s.ID, &s.Label, &s.Color, &isDefault); err != nil {
			return nil, fmt.Errorf("snapshot: scan status: %w", err)
		}
		s.IsDefault = isDefault != 0
		out = append(out, s)
	}
	return out, rows.Err()
}

func (r *SnapshotRepository) readColumns(ctx context.Context, q DBTX) ([]domain.Column, error) {
	rows, err := q.QueryContext(ctx,
		`SELECT c.id, c.title, c.status_id FROM columns c ORDER BY c.position ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("snapshot: read columns: %w", err)
	}
	defer rows.Close()

	columns := []domain.Column{}
	for rows.Next() {
		var c domain.Column
		if err := rows.Scan(&c.ID, &c.Title, &c.Status); err != nil {
			return nil, fmt.Errorf("snapshot: scan column: %w", err)
		}
		c.TaskIDs = []string{}
		columns = append(columns, c)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	// Second pass: attach task ids, ordered by position.
	taskRows, err := q.QueryContext(ctx,
		`SELECT column_id, task_id FROM column_tasks ORDER BY column_id, position ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("snapshot: read column_tasks: %w", err)
	}
	defer taskRows.Close()

	byID := make(map[string]*domain.Column, len(columns))
	for i := range columns {
		byID[columns[i].ID] = &columns[i]
	}
	for taskRows.Next() {
		var colID, taskID string
		if err := taskRows.Scan(&colID, &taskID); err != nil {
			return nil, fmt.Errorf("snapshot: scan column_task: %w", err)
		}
		if c, ok := byID[colID]; ok {
			c.TaskIDs = append(c.TaskIDs, taskID)
		}
	}
	return columns, taskRows.Err()
}

func (r *SnapshotRepository) readTasks(ctx context.Context, q DBTX) ([]domain.Task, error) {
	rows, err := q.QueryContext(ctx,
		`SELECT id, title, description, status_id, priority, due_date, start_date,
		        sort_order, created_at, updated_at
		 FROM tasks
		 ORDER BY sort_order ASC, created_at ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("snapshot: read tasks: %w", err)
	}
	defer rows.Close()

	tasks := []domain.Task{}
	for rows.Next() {
		var t domain.Task
		var due, start sql.NullString
		if err := rows.Scan(
			&t.ID, &t.Title, &t.Description, &t.Status, &t.Priority,
			&due, &start, &t.SortOrder, &t.CreatedAt, &t.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("snapshot: scan task: %w", err)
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
		tasks = append(tasks, t)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	depRows, err := q.QueryContext(ctx,
		`SELECT task_id, depends_on_id FROM task_dependencies ORDER BY task_id, depends_on_id`,
	)
	if err != nil {
		return nil, fmt.Errorf("snapshot: read task_dependencies: %w", err)
	}
	defer depRows.Close()

	byID := make(map[string]*domain.Task, len(tasks))
	for i := range tasks {
		byID[tasks[i].ID] = &tasks[i]
	}
	for depRows.Next() {
		var id, dep string
		if err := depRows.Scan(&id, &dep); err != nil {
			return nil, fmt.Errorf("snapshot: scan task_dep: %w", err)
		}
		if t, ok := byID[id]; ok {
			t.DependsOn = append(t.DependsOn, dep)
		}
	}
	return tasks, depRows.Err()
}

func (r *SnapshotRepository) readSettings(ctx context.Context, q DBTX) (domain.Settings, error) {
	rows, err := q.QueryContext(ctx, `SELECT key, value FROM settings`)
	if err != nil {
		return domain.Settings{}, fmt.Errorf("snapshot: read settings: %w", err)
	}
	defer rows.Close()

	var s domain.Settings
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			return domain.Settings{}, fmt.Errorf("snapshot: scan setting: %w", err)
		}
		switch k {
		case "viewMode":
			s.ViewMode = v
		case "theme":
			s.Theme = v
		}
	}
	return s, rows.Err()
}

