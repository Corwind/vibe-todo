package app

import (
	"context"
	"fmt"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// SnapshotService orchestrates export / import through a single Tx.
// On Replace it validates the payload (enum values, status id references,
// cycle-free dependency graph) before writing anything.
type SnapshotService struct {
	Snapshots SnapshotRepo
	Tx        TxRunner
}

// Get returns the full state snapshot.
func (s *SnapshotService) Get(ctx context.Context) (domain.Snapshot, error) {
	return s.Snapshots.Snapshot(ctx)
}

// Replace validates the incoming snapshot and atomically wipes-then-inserts
// every entity. Validation errors map to domain.ErrValidation; a cyclic
// dependency graph maps to domain.ErrConflict so the HTTP layer returns 409.
func (s *SnapshotService) Replace(ctx context.Context, snap domain.Snapshot) error {
	if err := validateSnapshot(snap); err != nil {
		return err
	}

	return s.Tx.WithTx(ctx, func(ctx context.Context) error {
		return s.Snapshots.Replace(ctx, snap)
	})
}

// validateSnapshot enforces the invariants we want to reject BEFORE touching
// the database: enum values on settings, referential integrity between
// tasks/columns and statuses, and acyclicity of the task dependency graph.
func validateSnapshot(snap domain.Snapshot) error {
	// Settings enums.
	if !containsString(ValidViewModes, snap.Settings.ViewMode) {
		return fmt.Errorf("%w: settings.viewMode must be one of %v",
			domain.ErrValidation, ValidViewModes)
	}
	if !containsString(ValidThemes, snap.Settings.Theme) {
		return fmt.Errorf("%w: settings.theme must be one of %v",
			domain.ErrValidation, ValidThemes)
	}

	// Status ids unique + referenceable.
	statusIDs := make(map[string]struct{}, len(snap.Statuses))
	for _, st := range snap.Statuses {
		if st.ID == "" {
			return fmt.Errorf("%w: status id must not be empty", domain.ErrValidation)
		}
		if _, dup := statusIDs[st.ID]; dup {
			return fmt.Errorf("%w: duplicate status id %q", domain.ErrValidation, st.ID)
		}
		statusIDs[st.ID] = struct{}{}
	}

	// Task ids unique + statuses reference an existing status.
	taskIDs := make(map[string]struct{}, len(snap.Tasks))
	for _, t := range snap.Tasks {
		if t.ID == "" {
			return fmt.Errorf("%w: task id must not be empty", domain.ErrValidation)
		}
		if _, dup := taskIDs[t.ID]; dup {
			return fmt.Errorf("%w: duplicate task id %q", domain.ErrValidation, t.ID)
		}
		taskIDs[t.ID] = struct{}{}
		if _, ok := statusIDs[t.Status]; !ok {
			return fmt.Errorf("%w: task %q references unknown status %q",
				domain.ErrValidation, t.ID, t.Status)
		}
	}

	// Every dependency points at a known task.
	for _, t := range snap.Tasks {
		for _, dep := range t.DependsOn {
			if _, ok := taskIDs[dep]; !ok {
				return fmt.Errorf("%w: task %q depends on unknown task %q",
					domain.ErrValidation, t.ID, dep)
			}
		}
	}

	// Columns reference an existing status and their taskIds are known tasks.
	columnIDs := make(map[string]struct{}, len(snap.Columns))
	for _, c := range snap.Columns {
		if c.ID == "" {
			return fmt.Errorf("%w: column id must not be empty", domain.ErrValidation)
		}
		if _, dup := columnIDs[c.ID]; dup {
			return fmt.Errorf("%w: duplicate column id %q", domain.ErrValidation, c.ID)
		}
		columnIDs[c.ID] = struct{}{}
		if _, ok := statusIDs[c.Status]; !ok {
			return fmt.Errorf("%w: column %q references unknown status %q",
				domain.ErrValidation, c.ID, c.Status)
		}
		for _, tid := range c.TaskIDs {
			if _, ok := taskIDs[tid]; !ok {
				return fmt.Errorf("%w: column %q references unknown task %q",
					domain.ErrValidation, c.ID, tid)
			}
		}
	}

	// Cycle detection — last because it's the most expensive.
	graph := make(map[string][]string, len(snap.Tasks))
	for _, t := range snap.Tasks {
		graph[t.ID] = t.DependsOn
	}
	if domain.HasCycle(graph) {
		return fmt.Errorf("%w: cyclic task dependency", domain.ErrConflict)
	}

	return nil
}
