package app

import (
	"context"
	"crypto/rand"
	"fmt"
	"strings"
	"time"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// TaskService orchestrates task CRUD, validation, reorder, and dependency-
// cycle detection.  Every write goes through Tx.WithTx for atomicity.
type TaskService struct {
	Tasks    TaskRepo
	Statuses StatusRepo
	Tx       TxRunner
}

// NewTaskService returns a service bound to the given ports.
func NewTaskService(tasks TaskRepo, statuses StatusRepo, tx TxRunner) *TaskService {
	return &TaskService{Tasks: tasks, Statuses: statuses, Tx: tx}
}

func (s *TaskService) timeNow() time.Time {
	return time.Now().UTC()
}

// CreateInput carries the user-supplied fields for POST /api/tasks.  Pointers
// mark optional fields so "absent" is distinguishable from "explicitly zero".
type CreateInput struct {
	Title       string
	Description *string
	Status      *string
	Priority    *int
	DueDate     *string
	StartDate   *string
	DependsOn   []string
}

// PatchInput carries PATCH /api/tasks/:id fields.  Every field is a pointer
// so the handler can express "leave unchanged" by leaving it nil.  DependsOn
// uses a separate set-flag because the slice itself may legitimately be
// empty (clear all deps).
type PatchInput struct {
	Title        *string
	Description  *string
	Status       *string
	Priority     *int
	DueDate      *string // pointer-of-pointer semantics via Set flag below
	DueDateSet   bool
	ClearDueDate bool
	StartDate    *string
	StartDateSet bool
	ClearStartDate bool
	DependsOn    []string
	DependsOnSet bool
}

// Create inserts a new task.  Validation rules:
//   - Title must be non-empty after trim.
//   - Priority, if provided, must be in 0..4.
//   - Status, if provided, must exist in the statuses table; default is "todo".
//   - Every dependsOn id must reference an existing task.
//
// sort_order is assigned as MaxSortOrder()+1 so new tasks appear last; id is
// a freshly minted nanoid-compatible string.
func (s *TaskService) Create(ctx context.Context, in CreateInput) (domain.Task, error) {
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return domain.Task{}, fmt.Errorf("title is required: %w", domain.ErrValidation)
	}
	priority := 0
	if in.Priority != nil {
		if *in.Priority < 0 || *in.Priority > 4 {
			return domain.Task{}, fmt.Errorf("priority must be 0..4: %w", domain.ErrValidation)
		}
		priority = *in.Priority
	}
	status := "todo"
	if in.Status != nil && *in.Status != "" {
		status = *in.Status
	}

	var out domain.Task
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		// Validate status exists.
		if _, err := s.Statuses.Get(ctx, status); err != nil {
			// Normalise "not found" to validation_error on this boundary.
			return fmt.Errorf("status %q does not exist: %w", status, domain.ErrValidation)
		}
		// Validate every dependency refers to an existing task.
		if err := s.validateDepsExist(ctx, in.DependsOn); err != nil {
			return err
		}

		next, err := s.Tasks.MaxSortOrder(ctx)
		if err != nil {
			return err
		}
		nowStr := s.timeNow().Format(time.RFC3339Nano)

		deps := in.DependsOn
		if deps == nil {
			deps = []string{}
		}

		description := ""
		if in.Description != nil {
			description = *in.Description
		}

		t := domain.Task{
			ID:          newID(),
			Title:       title,
			Description: description,
			Status:      status,
			Priority:    priority,
			DueDate:     in.DueDate,
			StartDate:   in.StartDate,
			DependsOn:   deps,
			SortOrder:   next + 1,
			CreatedAt:   nowStr,
			UpdatedAt:   nowStr,
		}
		created, err := s.Tasks.Create(ctx, t)
		if err != nil {
			return err
		}
		out = created
		return nil
	})
	return out, err
}

// Get returns a single task by id; maps repo ErrNotFound through.
func (s *TaskService) Get(ctx context.Context, id string) (domain.Task, error) {
	return s.Tasks.Get(ctx, id)
}

// List returns every task ordered by (sort_order ASC, created_at ASC).
func (s *TaskService) List(ctx context.Context) ([]domain.Task, error) {
	return s.Tasks.List(ctx)
}

// Patch applies a partial update inside a single transaction.  Cycle checks
// run against the post-update dependency graph before commit.
func (s *TaskService) Patch(ctx context.Context, id string, in PatchInput) (domain.Task, error) {
	// Up-front scalar validation (fail before opening a tx).
	if in.Priority != nil && (*in.Priority < 0 || *in.Priority > 4) {
		return domain.Task{}, fmt.Errorf("priority must be 0..4: %w", domain.ErrValidation)
	}
	if in.Title != nil && strings.TrimSpace(*in.Title) == "" {
		return domain.Task{}, fmt.Errorf("title must not be empty: %w", domain.ErrValidation)
	}

	var out domain.Task
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		existing, err := s.Tasks.Get(ctx, id)
		if err != nil {
			return err
		}

		merged := existing
		if in.Title != nil {
			merged.Title = strings.TrimSpace(*in.Title)
		}
		if in.Description != nil {
			merged.Description = *in.Description
		}
		if in.Status != nil {
			if _, err := s.Statuses.Get(ctx, *in.Status); err != nil {
				return fmt.Errorf("status %q does not exist: %w", *in.Status, domain.ErrValidation)
			}
			merged.Status = *in.Status
		}
		if in.Priority != nil {
			merged.Priority = *in.Priority
		}
		if in.DueDateSet {
			if in.ClearDueDate {
				merged.DueDate = nil
			} else {
				merged.DueDate = in.DueDate
			}
		}
		if in.StartDateSet {
			if in.ClearStartDate {
				merged.StartDate = nil
			} else {
				merged.StartDate = in.StartDate
			}
		}
		if in.DependsOnSet {
			if err := s.validateDepsExist(ctx, in.DependsOn); err != nil {
				return err
			}
			deps := in.DependsOn
			if deps == nil {
				deps = []string{}
			}
			merged.DependsOn = deps

			// Cycle check: build the current graph, overlay the proposed
			// edges for this task, then test the post-update graph.
			graph, err := s.Tasks.BuildDependencyGraph(ctx)
			if err != nil {
				return err
			}
			graph[id] = deps
			if domain.HasCycle(graph) {
				return fmt.Errorf("dependency cycle: %w", domain.ErrConflict)
			}
		}

		merged.UpdatedAt = s.advanceUpdatedAt(existing.UpdatedAt)

		replaced, err := s.Tasks.Replace(ctx, merged)
		if err != nil {
			return err
		}
		out = replaced
		return nil
	})
	return out, err
}

// Delete removes a task.  FK cascade on task_dependencies removes any
// incoming edges, so other tasks' dependsOn lists no longer reference it.
func (s *TaskService) Delete(ctx context.Context, id string) error {
	return s.Tx.WithTx(ctx, func(ctx context.Context) error {
		return s.Tasks.Delete(ctx, id)
	})
}

// Reorder updates only sort_order (and updated_at) on one task.
func (s *TaskService) Reorder(ctx context.Context, id string, sortOrder int) (domain.Task, error) {
	var out domain.Task
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		existing, err := s.Tasks.Get(ctx, id)
		if err != nil {
			return err
		}
		existing.SortOrder = sortOrder
		existing.UpdatedAt = s.advanceUpdatedAt(existing.UpdatedAt)
		replaced, err := s.Tasks.Replace(ctx, existing)
		if err != nil {
			return err
		}
		out = replaced
		return nil
	})
	return out, err
}

// advanceUpdatedAt returns a timestamp strictly greater than prev.  The RFC-
// 3339-nano resolution is usually enough, but fast consecutive writes on some
// platforms can produce equal nanos; we nudge by 1ns in that case to preserve
// the "updatedAt advances" contract.
func (s *TaskService) advanceUpdatedAt(prev string) string {
	now := s.timeNow()
	nowStr := now.Format(time.RFC3339Nano)
	if nowStr <= prev {
		// Try to parse prev; on failure, fall back to now+1ns.
		if p, err := time.Parse(time.RFC3339Nano, prev); err == nil {
			return p.Add(time.Nanosecond).Format(time.RFC3339Nano)
		}
		return now.Add(time.Nanosecond).Format(time.RFC3339Nano)
	}
	return nowStr
}

// validateDepsExist returns ErrValidation if any id in deps is not present
// in the tasks table.  Self-dependency is NOT detected here (that is a cycle
// conflict, surfaced by HasCycle).
func (s *TaskService) validateDepsExist(ctx context.Context, deps []string) error {
	for _, id := range deps {
		ok, err := s.Tasks.Exists(ctx, id)
		if err != nil {
			return err
		}
		if !ok {
			return fmt.Errorf("depends_on references unknown task %q: %w", id, domain.ErrValidation)
		}
	}
	return nil
}

// newID returns a URL-safe, 21-character identifier using the nanoid alphabet.
// A tiny local implementation avoids a library dependency; collision odds for
// 21 chars of 64-alphabet entropy are negligible for a single-user app.
func newID() string {
	const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"
	const size = 21
	// Read slightly more random bytes than needed; rejecting is unnecessary
	// because len(alphabet)==64 divides 256 evenly (modulo bias is zero).
	b := make([]byte, size)
	if _, err := rand.Read(b); err != nil {
		// crypto/rand.Read should never fail on supported platforms; if it
		// does the program is in a degraded state and we panic rather than
		// issue a guessable fallback.
		panic(fmt.Errorf("newID: rand.Read: %w", err))
	}
	out := make([]byte, size)
	for i, v := range b {
		out[i] = alphabet[v&0x3F]
	}
	return string(out)
}
