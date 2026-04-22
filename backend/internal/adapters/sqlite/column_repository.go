package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// ColumnRepository persists domain.Column rows in the `columns` table and the
// `column_tasks` join table.  TaskIDs are always returned ordered by
// column_tasks.position.
type ColumnRepository struct {
	DB *sql.DB
}

func NewColumnRepository(db *sql.DB) *ColumnRepository {
	return &ColumnRepository{DB: db}
}

func (r *ColumnRepository) Get(ctx context.Context, id string) (domain.Column, error) {
	q := DBTXFromContext(ctx, r.DB)

	var c domain.Column
	err := q.QueryRowContext(ctx,
		`SELECT id, title, status_id FROM columns WHERE id = ?`, id,
	).Scan(&c.ID, &c.Title, &c.Status)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.Column{}, fmt.Errorf("column %s: %w", id, domain.ErrNotFound)
	}
	if err != nil {
		return domain.Column{}, fmt.Errorf("column get: %w", err)
	}

	taskIDs, err := r.taskIDs(ctx, q, id)
	if err != nil {
		return domain.Column{}, err
	}
	c.TaskIDs = taskIDs
	return c, nil
}

// List returns every column ordered by position.  Each column's TaskIDs are
// hydrated in the order stored in column_tasks.position.
func (r *ColumnRepository) List(ctx context.Context) ([]domain.Column, error) {
	q := DBTXFromContext(ctx, r.DB)

	rows, err := q.QueryContext(ctx,
		`SELECT id, title, status_id FROM columns ORDER BY position ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("column list: %w", err)
	}
	defer rows.Close()

	var cols []domain.Column
	for rows.Next() {
		var c domain.Column
		if err := rows.Scan(&c.ID, &c.Title, &c.Status); err != nil {
			return nil, fmt.Errorf("column scan: %w", err)
		}
		cols = append(cols, c)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	for i := range cols {
		ids, err := r.taskIDs(ctx, q, cols[i].ID)
		if err != nil {
			return nil, err
		}
		cols[i].TaskIDs = ids
	}
	return cols, nil
}

func (r *ColumnRepository) taskIDs(ctx context.Context, q DBTX, columnID string) ([]string, error) {
	rows, err := q.QueryContext(ctx,
		`SELECT task_id FROM column_tasks WHERE column_id = ? ORDER BY position ASC`,
		columnID,
	)
	if err != nil {
		return nil, fmt.Errorf("column_tasks query: %w", err)
	}
	defer rows.Close()

	ids := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("column_tasks scan: %w", err)
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// Create appends a column at the next free position.
func (r *ColumnRepository) Create(ctx context.Context, c domain.Column) (domain.Column, error) {
	q := DBTXFromContext(ctx, r.DB)

	var nextPos int
	if err := q.QueryRowContext(ctx, `SELECT COUNT(*) FROM columns`).Scan(&nextPos); err != nil {
		return domain.Column{}, fmt.Errorf("column count: %w", err)
	}
	if _, err := q.ExecContext(ctx,
		`INSERT INTO columns (id, title, status_id, position) VALUES (?, ?, ?, ?)`,
		c.ID, c.Title, c.Status, nextPos,
	); err != nil {
		return domain.Column{}, fmt.Errorf("column insert: %w", err)
	}
	if c.TaskIDs == nil {
		c.TaskIDs = []string{}
	}
	return c, nil
}

// Update writes title + status_id for the given id.  Position is untouched.
func (r *ColumnRepository) Update(ctx context.Context, c domain.Column) (domain.Column, error) {
	q := DBTXFromContext(ctx, r.DB)

	res, err := q.ExecContext(ctx,
		`UPDATE columns SET title = ?, status_id = ? WHERE id = ?`,
		c.Title, c.Status, c.ID,
	)
	if err != nil {
		return domain.Column{}, fmt.Errorf("column update: %w", err)
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return domain.Column{}, fmt.Errorf("column %s: %w", c.ID, domain.ErrNotFound)
	}
	return r.Get(ctx, c.ID)
}

// Delete drops the column (cascading column_tasks via FK) and compacts positions.
func (r *ColumnRepository) Delete(ctx context.Context, id string) error {
	q := DBTXFromContext(ctx, r.DB)

	var pos int
	err := q.QueryRowContext(ctx, `SELECT position FROM columns WHERE id = ?`, id).Scan(&pos)
	if errors.Is(err, sql.ErrNoRows) {
		return fmt.Errorf("column %s: %w", id, domain.ErrNotFound)
	}
	if err != nil {
		return fmt.Errorf("column delete lookup: %w", err)
	}

	if _, err := q.ExecContext(ctx, `DELETE FROM columns WHERE id = ?`, id); err != nil {
		return fmt.Errorf("column delete: %w", err)
	}
	if _, err := q.ExecContext(ctx,
		`UPDATE columns SET position = position - 1 WHERE position > ?`, pos,
	); err != nil {
		return fmt.Errorf("column compact: %w", err)
	}
	return nil
}

// DeleteByStatus removes every column whose status_id matches.
func (r *ColumnRepository) DeleteByStatus(ctx context.Context, statusID string) error {
	q := DBTXFromContext(ctx, r.DB)

	rows, err := q.QueryContext(ctx,
		`SELECT id FROM columns WHERE status_id = ?`, statusID,
	)
	if err != nil {
		return fmt.Errorf("column by status: %w", err)
	}
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return fmt.Errorf("column by status scan: %w", err)
		}
		ids = append(ids, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}

	for _, id := range ids {
		if err := r.Delete(ctx, id); err != nil {
			return err
		}
	}
	return nil
}

// Reorder writes position 0..N-1 in the given id order.
func (r *ColumnRepository) Reorder(ctx context.Context, ids []string) ([]domain.Column, error) {
	q := DBTXFromContext(ctx, r.DB)

	const offset = 1_000_000
	for i, id := range ids {
		if _, err := q.ExecContext(ctx,
			`UPDATE columns SET position = ? WHERE id = ?`, i+offset, id,
		); err != nil {
			return nil, fmt.Errorf("column reorder phase1: %w", err)
		}
	}
	for i, id := range ids {
		if _, err := q.ExecContext(ctx,
			`UPDATE columns SET position = ? WHERE id = ?`, i, id,
		); err != nil {
			return nil, fmt.Errorf("column reorder phase2: %w", err)
		}
	}
	return r.List(ctx)
}

// ReplaceAll is used by snapshot import.  Clears columns + column_tasks and
// re-inserts both in order.
func (r *ColumnRepository) ReplaceAll(ctx context.Context, columns []domain.Column) error {
	q := DBTXFromContext(ctx, r.DB)
	if _, err := q.ExecContext(ctx, `DELETE FROM column_tasks`); err != nil {
		return fmt.Errorf("column_tasks clear: %w", err)
	}
	if _, err := q.ExecContext(ctx, `DELETE FROM columns`); err != nil {
		return fmt.Errorf("columns clear: %w", err)
	}
	for i, c := range columns {
		if _, err := q.ExecContext(ctx,
			`INSERT INTO columns (id, title, status_id, position) VALUES (?, ?, ?, ?)`,
			c.ID, c.Title, c.Status, i,
		); err != nil {
			return fmt.Errorf("column replace-all insert: %w", err)
		}
		if err := r.SetTasks(ctx, c.ID, c.TaskIDs); err != nil {
			return err
		}
	}
	return nil
}

// SetTasks rewrites column_tasks for a column in the given order.
func (r *ColumnRepository) SetTasks(ctx context.Context, columnID string, taskIDs []string) error {
	q := DBTXFromContext(ctx, r.DB)

	if _, err := q.ExecContext(ctx,
		`DELETE FROM column_tasks WHERE column_id = ?`, columnID,
	); err != nil {
		return fmt.Errorf("column_tasks clear: %w", err)
	}
	for i, tid := range taskIDs {
		if _, err := q.ExecContext(ctx,
			`INSERT INTO column_tasks (column_id, task_id, position) VALUES (?, ?, ?)`,
			columnID, tid, i,
		); err != nil {
			return fmt.Errorf("column_tasks insert: %w", err)
		}
	}
	return nil
}
