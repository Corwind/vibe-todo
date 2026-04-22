package app

import (
	"context"
	"fmt"
	"strings"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// StatusService orchestrates status CRUD + reorder, and keeps board columns
// in lockstep with the status list: a new status auto-creates a column, a
// deleted status drops its column, and reorder moves both sides together.
type StatusService struct {
	Statuses StatusRepo
	Columns  ColumnRepo
	Tasks    TaskRepo
	Tx       TxRunner
	// NewID returns a fresh id.  Overridable for tests; defaults to a
	// nanoid-like slug the frontend is already happy with.
	NewID func(prefix string) string
}

// CreateStatusResult is what Create returns: the new status plus the board
// column automatically created alongside it.
type CreateStatusResult struct {
	Status domain.Status
	Column domain.Column
}

// List returns every status in the stored (position) order.
func (s *StatusService) List(ctx context.Context) ([]domain.Status, error) {
	return s.Statuses.List(ctx)
}

// Create inserts a user-defined status and appends a matching column.
// label and color are both required (non-empty trimmed strings).
func (s *StatusService) Create(ctx context.Context, label, color string) (CreateStatusResult, error) {
	if strings.TrimSpace(label) == "" {
		return CreateStatusResult{}, fmt.Errorf("status label is required: %w", domain.ErrValidation)
	}
	if strings.TrimSpace(color) == "" {
		return CreateStatusResult{}, fmt.Errorf("status color is required: %w", domain.ErrValidation)
	}

	var out CreateStatusResult
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		statusID := s.newID("status-")
		columnID := s.newID("col-")

		created, err := s.Statuses.Create(ctx, domain.Status{
			ID: statusID, Label: label, Color: color, IsDefault: false,
		})
		if err != nil {
			return err
		}
		column, err := s.Columns.Create(ctx, domain.Column{
			ID: columnID, Title: label, Status: statusID, TaskIDs: []string{},
		})
		if err != nil {
			return err
		}
		out.Status = created
		out.Column = column
		return nil
	})
	return out, err
}

// Update changes label and/or color for the given status.  When the label
// changes, any matching column's title is renamed in lockstep (this mirrors
// the visible behavior of the frontend: new statuses create columns whose
// title is the status label, so the title should track subsequent renames).
func (s *StatusService) Update(ctx context.Context, id string, label, color *string) (domain.Status, error) {
	if label == nil && color == nil {
		return domain.Status{}, fmt.Errorf("no fields to update: %w", domain.ErrValidation)
	}

	var updated domain.Status
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		current, err := s.Statuses.Get(ctx, id)
		if err != nil {
			return err
		}
		next := current
		if label != nil {
			if strings.TrimSpace(*label) == "" {
				return fmt.Errorf("status label cannot be empty: %w", domain.ErrValidation)
			}
			next.Label = *label
		}
		if color != nil {
			if strings.TrimSpace(*color) == "" {
				return fmt.Errorf("status color cannot be empty: %w", domain.ErrValidation)
			}
			next.Color = *color
		}

		saved, err := s.Statuses.Update(ctx, next)
		if err != nil {
			return err
		}
		updated = saved

		// Rename matching columns if the label changed.
		if label != nil && next.Label != current.Label {
			cols, err := s.Columns.List(ctx)
			if err != nil {
				return err
			}
			for _, c := range cols {
				if c.Status == id {
					c.Title = next.Label
					if _, err := s.Columns.Update(ctx, c); err != nil {
						return err
					}
				}
			}
		}
		return nil
	})
	return updated, err
}

// Delete removes a non-default status.  Default statuses return ErrConflict.
// Tasks at this status are reassigned to "todo" and the matching column is
// removed.  All three writes run inside one tx.
func (s *StatusService) Delete(ctx context.Context, id string) error {
	return s.Tx.WithTx(ctx, func(ctx context.Context) error {
		st, err := s.Statuses.Get(ctx, id)
		if err != nil {
			return err
		}
		if st.IsDefault {
			return fmt.Errorf("cannot delete default status %s: %w", id, domain.ErrConflict)
		}

		if err := s.Tasks.UpdateStatusForTasks(ctx, id, "todo"); err != nil {
			return err
		}
		if err := s.Columns.DeleteByStatus(ctx, id); err != nil {
			return err
		}
		return s.Statuses.Delete(ctx, id)
	})
}

// Reorder rewrites status positions to match the given id order, then reorders
// columns so status[i].id == column[i].status_id wherever a column exists.
// The ids slice MUST be a permutation of the current status id set.
func (s *StatusService) Reorder(ctx context.Context, ids []string) ([]domain.Status, error) {
	var out []domain.Status
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		current, err := s.Statuses.List(ctx)
		if err != nil {
			return err
		}
		if err := validatePermutation(ids, current, func(st domain.Status) string { return st.ID }); err != nil {
			return err
		}

		reordered, err := s.Statuses.Reorder(ctx, ids)
		if err != nil {
			return err
		}

		// Reorder columns to follow the new status order.  Columns without a
		// matching status keep their relative order after the ones that do.
		cols, err := s.Columns.List(ctx)
		if err != nil {
			return err
		}
		out = reordered
		colByStatus := make(map[string]domain.Column, len(cols))
		for _, c := range cols {
			colByStatus[c.Status] = c
		}
		newColOrder := make([]string, 0, len(cols))
		seen := make(map[string]struct{}, len(cols))
		for _, id := range ids {
			if c, ok := colByStatus[id]; ok {
				newColOrder = append(newColOrder, c.ID)
				seen[c.ID] = struct{}{}
			}
		}
		for _, c := range cols {
			if _, ok := seen[c.ID]; !ok {
				newColOrder = append(newColOrder, c.ID)
			}
		}
		if _, err := s.Columns.Reorder(ctx, newColOrder); err != nil {
			return err
		}
		return nil
	})
	return out, err
}

func (s *StatusService) newID(prefix string) string {
	if s.NewID != nil {
		return s.NewID(prefix)
	}
	return prefix + newID()
}

// validatePermutation returns ErrValidation if ids is not exactly the set of
// keys taken from items (no missing, no extras, no duplicates).
func validatePermutation[T any](ids []string, items []T, key func(T) string) error {
	if len(ids) != len(items) {
		return fmt.Errorf("expected %d ids, got %d: %w", len(items), len(ids), domain.ErrValidation)
	}
	want := make(map[string]struct{}, len(items))
	for _, it := range items {
		want[key(it)] = struct{}{}
	}
	seen := make(map[string]struct{}, len(ids))
	for _, id := range ids {
		if _, ok := want[id]; !ok {
			return fmt.Errorf("unknown id %q: %w", id, domain.ErrValidation)
		}
		if _, dup := seen[id]; dup {
			return fmt.Errorf("duplicate id %q: %w", id, domain.ErrValidation)
		}
		seen[id] = struct{}{}
	}
	return nil
}
