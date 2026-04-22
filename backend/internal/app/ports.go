package app

import (
	"context"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// TxRunner scopes a set of repository operations to a single database
// transaction. Adapters implement this; services consume it.
// A service write that spans multiple repositories MUST go through WithTx so
// all writes commit or abort together.
type TxRunner interface {
	WithTx(ctx context.Context, fn func(ctx context.Context) error) error
}

// TaskRepo is the persistence port for Task aggregates. All methods take
// context.Context so they can participate in a transaction initiated by
// TxRunner.WithTx (adapters thread the tx through the context).
type TaskRepo interface {
	Get(ctx context.Context, id string) (domain.Task, error)
	List(ctx context.Context) ([]domain.Task, error)
	Create(ctx context.Context, t domain.Task) (domain.Task, error)
	// UpdateStatus writes only the status_id column of one task.
	// ColumnService.MoveTaskToColumn uses this after flipping a task across
	// columns; other fields stay untouched.
	UpdateStatus(ctx context.Context, id, statusID string) error
	// Replace overwrites every scalar field on the row and replaces the full
	// dependency set.  TaskService uses this for its PATCH / reorder flow.
	Replace(ctx context.Context, t domain.Task) (domain.Task, error)
	Delete(ctx context.Context, id string) error
	ReplaceAll(ctx context.Context, tasks []domain.Task) error

	// UpdateStatusForTasks reassigns every task currently at fromStatusID to
	// toStatusID.  Used by StatusService.Delete when a non-default status is
	// removed; its tasks fall back to "todo".  Idempotent: passing an unused
	// status is a no-op.
	UpdateStatusForTasks(ctx context.Context, fromStatusID, toStatusID string) error

	// ListIDsByStatus returns task IDs grouped by status for ColumnService.Sync.
	// Ordered by sort_order, then created_at.
	ListIDsByStatus(ctx context.Context, statusID string) ([]string, error)

	// Exists reports whether a task with the given id is present.
	Exists(ctx context.Context, id string) (bool, error)

	// MaxSortOrder returns the highest sort_order across all tasks, or -1
	// when the table is empty.  TaskService uses it to append new rows.
	MaxSortOrder(ctx context.Context) (int, error)

	// BuildDependencyGraph loads every task's outgoing dependency edges into
	// a single adjacency map.  TaskService overlays a proposed update on
	// this graph before cycle-checking.
	BuildDependencyGraph(ctx context.Context) (map[string][]string, error)
}

// StatusRepo is the persistence port for Status definitions.
type StatusRepo interface {
	Get(ctx context.Context, id string) (domain.Status, error)
	List(ctx context.Context) ([]domain.Status, error)
	Create(ctx context.Context, s domain.Status) (domain.Status, error)
	Update(ctx context.Context, s domain.Status) (domain.Status, error)
	Delete(ctx context.Context, id string) error
	Reorder(ctx context.Context, ids []string) ([]domain.Status, error)
	ReplaceAll(ctx context.Context, statuses []domain.Status) error
}

// ColumnRepo is the persistence port for board Columns.  Column.TaskIDs is
// persisted in the column_tasks join table; list/get return the ordered slice
// and SetTasks rewrites it for a single column.
type ColumnRepo interface {
	Get(ctx context.Context, id string) (domain.Column, error)
	List(ctx context.Context) ([]domain.Column, error)
	Create(ctx context.Context, c domain.Column) (domain.Column, error)
	Update(ctx context.Context, c domain.Column) (domain.Column, error)
	Delete(ctx context.Context, id string) error
	Reorder(ctx context.Context, ids []string) ([]domain.Column, error)
	ReplaceAll(ctx context.Context, columns []domain.Column) error

	// DeleteByStatus removes every column matching the given status id.
	// Used when a status is removed.
	DeleteByStatus(ctx context.Context, statusID string) error

	// SetTasks rewrites the ordered taskIds of a single column.  Positions
	// are assigned contiguously 0..N-1 in order.
	SetTasks(ctx context.Context, columnID string, taskIDs []string) error
}

// SettingsRepo is the persistence port for the (viewMode, theme) key/value pair.
type SettingsRepo interface {
	Get(ctx context.Context) (domain.Settings, error)
	Update(ctx context.Context, s domain.Settings) (domain.Settings, error)
}

// SnapshotRepo composes the others for full-state export / import.
type SnapshotRepo interface {
	Snapshot(ctx context.Context) (domain.Snapshot, error)
	Replace(ctx context.Context, s domain.Snapshot) error
}
