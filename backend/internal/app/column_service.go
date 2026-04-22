package app

import (
	"context"
	"fmt"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// ColumnService orchestrates board column operations: reorder, move task
// across columns, reorder within a column, and sync (reconcile column_tasks
// with the authoritative tasks.status_id).
type ColumnService struct {
	Columns  ColumnRepo
	Statuses StatusRepo
	Tasks    TaskRepo
	Tx       TxRunner
}

// List returns every column in stored (position) order with ordered taskIDs.
func (s *ColumnService) List(ctx context.Context) ([]domain.Column, error) {
	return s.Columns.List(ctx)
}

// Reorder writes column positions to match ids; statuses are reordered in
// lockstep so status[i].id == column[i].status_id.  ids must be a permutation
// of the current column ids.
func (s *ColumnService) Reorder(ctx context.Context, ids []string) ([]domain.Column, error) {
	var out []domain.Column
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		current, err := s.Columns.List(ctx)
		if err != nil {
			return err
		}
		if err := validatePermutation(ids, current, func(c domain.Column) string { return c.ID }); err != nil {
			return err
		}

		reordered, err := s.Columns.Reorder(ctx, ids)
		if err != nil {
			return err
		}
		out = reordered

		// Status order: columns' statuses first (in new order), then any
		// remaining statuses without a column (e.g. "archived" initially).
		colByID := make(map[string]domain.Column, len(current))
		for _, c := range current {
			colByID[c.ID] = c
		}
		statuses, err := s.Statuses.List(ctx)
		if err != nil {
			return err
		}
		seen := make(map[string]struct{}, len(statuses))
		newStatusOrder := make([]string, 0, len(statuses))
		for _, cid := range ids {
			if c, ok := colByID[cid]; ok {
				newStatusOrder = append(newStatusOrder, c.Status)
				seen[c.Status] = struct{}{}
			}
		}
		for _, st := range statuses {
			if _, ok := seen[st.ID]; !ok {
				newStatusOrder = append(newStatusOrder, st.ID)
			}
		}
		if _, err := s.Statuses.Reorder(ctx, newStatusOrder); err != nil {
			return err
		}
		return nil
	})
	return out, err
}

// MoveTaskToColumn places taskID at the given index in columnID.  The task is
// first removed from whichever other column currently holds it, its status
// field is updated to match the destination column, and the destination
// column's task ordering is rewritten with contiguous positions.
func (s *ColumnService) MoveTaskToColumn(ctx context.Context, columnID, taskID string, index int) (domain.Column, error) {
	var out domain.Column
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		target, err := s.Columns.Get(ctx, columnID)
		if err != nil {
			return err
		}
		exists, err := s.Tasks.Exists(ctx, taskID)
		if err != nil {
			return err
		}
		if !exists {
			return fmt.Errorf("task %s: %w", taskID, domain.ErrNotFound)
		}

		// Remove task from every column that currently holds it.
		cols, err := s.Columns.List(ctx)
		if err != nil {
			return err
		}
		for _, c := range cols {
			if c.ID == columnID {
				continue
			}
			removed := filterOut(c.TaskIDs, taskID)
			if len(removed) != len(c.TaskIDs) {
				if err := s.Columns.SetTasks(ctx, c.ID, removed); err != nil {
					return err
				}
			}
		}

		// Insert into target at index.
		existing := filterOut(target.TaskIDs, taskID)
		if index < 0 {
			index = 0
		}
		if index > len(existing) {
			index = len(existing)
		}
		next := make([]string, 0, len(existing)+1)
		next = append(next, existing[:index]...)
		next = append(next, taskID)
		next = append(next, existing[index:]...)
		if err := s.Columns.SetTasks(ctx, columnID, next); err != nil {
			return err
		}

		// Flip the task's status to match the column.
		if err := s.Tasks.UpdateStatus(ctx, taskID, target.Status); err != nil {
			return err
		}

		updated, err := s.Columns.Get(ctx, columnID)
		if err != nil {
			return err
		}
		out = updated
		return nil
	})
	return out, err
}

// ReorderInColumn moves the element at oldIndex to newIndex within a column.
// Indices must be within [0, len-1] (newIndex may equal len-1; out-of-bounds
// returns ErrValidation).
func (s *ColumnService) ReorderInColumn(ctx context.Context, columnID string, oldIndex, newIndex int) (domain.Column, error) {
	var out domain.Column
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		col, err := s.Columns.Get(ctx, columnID)
		if err != nil {
			return err
		}
		n := len(col.TaskIDs)
		if oldIndex < 0 || oldIndex >= n || newIndex < 0 || newIndex >= n {
			return fmt.Errorf("reorder index out of bounds: %w", domain.ErrValidation)
		}

		ids := make([]string, len(col.TaskIDs))
		copy(ids, col.TaskIDs)
		moved := ids[oldIndex]
		ids = append(ids[:oldIndex], ids[oldIndex+1:]...)
		ids = append(ids[:newIndex], append([]string{moved}, ids[newIndex:]...)...)

		if err := s.Columns.SetTasks(ctx, columnID, ids); err != nil {
			return err
		}
		updated, err := s.Columns.Get(ctx, columnID)
		if err != nil {
			return err
		}
		out = updated
		return nil
	})
	return out, err
}

// Sync reconciles column_tasks against the authoritative tasks.status_id:
// stale entries (task deleted or its status changed) are removed, tasks with
// a matching status but no current column assignment are appended.  Run
// inside a single tx; idempotent.
func (s *ColumnService) Sync(ctx context.Context) ([]domain.Column, error) {
	var out []domain.Column
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		cols, err := s.Columns.List(ctx)
		if err != nil {
			return err
		}

		// Track which tasks are already assigned to any column, so we do not
		// double-assign when appending unassigned tasks.
		assigned := make(map[string]struct{})

		// First pass: trim stale refs and collect the survivor list per column.
		survivors := make(map[string][]string, len(cols))
		for _, c := range cols {
			keep := make([]string, 0, len(c.TaskIDs))
			for _, tid := range c.TaskIDs {
				t, err := s.Tasks.Get(ctx, tid)
				if err != nil {
					// Task vanished → drop it.
					continue
				}
				if t.Status != c.Status {
					// Status no longer matches → drop it from this column
					// (it will be appended to the correct column below).
					continue
				}
				keep = append(keep, tid)
				assigned[tid] = struct{}{}
			}
			survivors[c.ID] = keep
		}

		// Second pass: append tasks whose status matches a column but that
		// are not yet assigned anywhere.
		for _, c := range cols {
			matching, err := s.Tasks.ListIDsByStatus(ctx, c.Status)
			if err != nil {
				return err
			}
			for _, tid := range matching {
				if _, alreadyAssigned := assigned[tid]; alreadyAssigned {
					continue
				}
				survivors[c.ID] = append(survivors[c.ID], tid)
				assigned[tid] = struct{}{}
			}
			if err := s.Columns.SetTasks(ctx, c.ID, survivors[c.ID]); err != nil {
				return err
			}
		}

		updated, err := s.Columns.List(ctx)
		if err != nil {
			return err
		}
		out = updated
		return nil
	})
	return out, err
}

func filterOut(xs []string, x string) []string {
	out := make([]string, 0, len(xs))
	for _, v := range xs {
		if v != x {
			out = append(out, v)
		}
	}
	return out
}
