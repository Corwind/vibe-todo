package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// StatusRepository persists domain.Status rows in the `statuses` table.
// Ordering is driven by the `position` column; callers either pass positions
// through domain objects (Create) or through the ordered ids in Reorder.
type StatusRepository struct {
	DB *sql.DB
}

func NewStatusRepository(db *sql.DB) *StatusRepository {
	return &StatusRepository{DB: db}
}

func (r *StatusRepository) Get(ctx context.Context, id string) (domain.Status, error) {
	q := DBTXFromContext(ctx, r.DB)

	var s domain.Status
	var isDefault int
	err := q.QueryRowContext(ctx,
		`SELECT id, label, color, is_default FROM statuses WHERE id = ?`, id,
	).Scan(&s.ID, &s.Label, &s.Color, &isDefault)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.Status{}, fmt.Errorf("status %s: %w", id, domain.ErrNotFound)
	}
	if err != nil {
		return domain.Status{}, fmt.Errorf("status get: %w", err)
	}
	s.IsDefault = isDefault != 0
	return s, nil
}

func (r *StatusRepository) List(ctx context.Context) ([]domain.Status, error) {
	q := DBTXFromContext(ctx, r.DB)

	rows, err := q.QueryContext(ctx,
		`SELECT id, label, color, is_default FROM statuses ORDER BY position ASC`,
	)
	if err != nil {
		return nil, fmt.Errorf("status list: %w", err)
	}
	defer rows.Close()

	var out []domain.Status
	for rows.Next() {
		var s domain.Status
		var isDefault int
		if err := rows.Scan(&s.ID, &s.Label, &s.Color, &isDefault); err != nil {
			return nil, fmt.Errorf("status scan: %w", err)
		}
		s.IsDefault = isDefault != 0
		out = append(out, s)
	}
	return out, rows.Err()
}

// Create inserts a new status at the next free position (count(*)).
// isDefault is always persisted as 0 for user-created statuses; migrations
// handle the seed rows.
func (r *StatusRepository) Create(ctx context.Context, s domain.Status) (domain.Status, error) {
	q := DBTXFromContext(ctx, r.DB)

	var nextPos int
	if err := q.QueryRowContext(ctx, `SELECT COUNT(*) FROM statuses`).Scan(&nextPos); err != nil {
		return domain.Status{}, fmt.Errorf("status count: %w", err)
	}

	isDefault := 0
	if s.IsDefault {
		isDefault = 1
	}
	if _, err := q.ExecContext(ctx,
		`INSERT INTO statuses (id, label, color, is_default, position) VALUES (?, ?, ?, ?, ?)`,
		s.ID, s.Label, s.Color, isDefault, nextPos,
	); err != nil {
		return domain.Status{}, fmt.Errorf("status insert: %w", err)
	}
	return s, nil
}

// Update writes label and color.  Position and is_default are immutable
// post-seed; reorder and create control those.
func (r *StatusRepository) Update(ctx context.Context, s domain.Status) (domain.Status, error) {
	q := DBTXFromContext(ctx, r.DB)

	res, err := q.ExecContext(ctx,
		`UPDATE statuses SET label = ?, color = ? WHERE id = ?`,
		s.Label, s.Color, s.ID,
	)
	if err != nil {
		return domain.Status{}, fmt.Errorf("status update: %w", err)
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return domain.Status{}, fmt.Errorf("status %s: %w", s.ID, domain.ErrNotFound)
	}
	return r.Get(ctx, s.ID)
}

// Delete removes the status and compacts positions to stay contiguous.
// The caller is responsible for ensuring no rows in other tables reference
// this status (tasks must be reassigned, columns dropped) before calling.
func (r *StatusRepository) Delete(ctx context.Context, id string) error {
	q := DBTXFromContext(ctx, r.DB)

	var pos int
	err := q.QueryRowContext(ctx, `SELECT position FROM statuses WHERE id = ?`, id).Scan(&pos)
	if errors.Is(err, sql.ErrNoRows) {
		return fmt.Errorf("status %s: %w", id, domain.ErrNotFound)
	}
	if err != nil {
		return fmt.Errorf("status delete lookup: %w", err)
	}

	if _, err := q.ExecContext(ctx, `DELETE FROM statuses WHERE id = ?`, id); err != nil {
		return fmt.Errorf("status delete: %w", err)
	}
	if _, err := q.ExecContext(ctx,
		`UPDATE statuses SET position = position - 1 WHERE position > ?`, pos,
	); err != nil {
		return fmt.Errorf("status compact: %w", err)
	}
	return nil
}

// Reorder assigns positions 0..N-1 to the ids in order.  The caller is
// responsible for passing every current status id exactly once.
func (r *StatusRepository) Reorder(ctx context.Context, ids []string) ([]domain.Status, error) {
	q := DBTXFromContext(ctx, r.DB)

	// Two-phase to avoid UNIQUE-like collisions if there were a unique index
	// on position in the future.  Offset by a large number then settle.
	const offset = 1_000_000
	for i, id := range ids {
		if _, err := q.ExecContext(ctx,
			`UPDATE statuses SET position = ? WHERE id = ?`, i+offset, id,
		); err != nil {
			return nil, fmt.Errorf("status reorder phase1: %w", err)
		}
	}
	for i, id := range ids {
		if _, err := q.ExecContext(ctx,
			`UPDATE statuses SET position = ? WHERE id = ?`, i, id,
		); err != nil {
			return nil, fmt.Errorf("status reorder phase2: %w", err)
		}
	}
	return r.List(ctx)
}

// ReplaceAll is used by snapshot import (Dev-4).  Phase 1B leaves a minimal
// implementation that deletes all rows then re-inserts in order.
func (r *StatusRepository) ReplaceAll(ctx context.Context, statuses []domain.Status) error {
	q := DBTXFromContext(ctx, r.DB)
	if _, err := q.ExecContext(ctx, `DELETE FROM statuses`); err != nil {
		return fmt.Errorf("status replace-all delete: %w", err)
	}
	for i, s := range statuses {
		isDefault := 0
		if s.IsDefault {
			isDefault = 1
		}
		if _, err := q.ExecContext(ctx,
			`INSERT INTO statuses (id, label, color, is_default, position) VALUES (?, ?, ?, ?, ?)`,
			s.ID, s.Label, s.Color, isDefault, i,
		); err != nil {
			return fmt.Errorf("status replace-all insert: %w", err)
		}
	}
	return nil
}
