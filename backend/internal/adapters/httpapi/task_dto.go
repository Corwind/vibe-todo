package httpapi

import (
	"encoding/json"
	"fmt"

	"github.com/guillaumedore/vibe-todo/backend/internal/app"
	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// createTaskRequest captures POST /api/tasks body.  Every optional field is
// a pointer so the handler can detect "not sent" vs "explicit zero value"
// when forwarding to the service layer.
type createTaskRequest struct {
	Title       *string  `json:"title"`
	Description *string  `json:"description"`
	Status      *string  `json:"status"`
	Priority    *int     `json:"priority"`
	DueDate     *string  `json:"dueDate"`
	StartDate   *string  `json:"startDate"`
	DependsOn   []string `json:"dependsOn"`
}

func (r createTaskRequest) toInput() app.CreateInput {
	title := ""
	if r.Title != nil {
		title = *r.Title
	}
	return app.CreateInput{
		Title:       title,
		Description: r.Description,
		Status:      r.Status,
		Priority:    r.Priority,
		DueDate:     r.DueDate,
		StartDate:   r.StartDate,
		DependsOn:   r.DependsOn,
	}
}

// patchTaskRequest captures PATCH /api/tasks/:id.  Nullable date fields use
// json.RawMessage so the three cases can be distinguished:
//
//	field absent        → leave unchanged
//	field set to null   → clear it (set to NULL in DB)
//	field set to string → update to that value
type patchTaskRequest struct {
	Title       *string         `json:"title"`
	Description *string         `json:"description"`
	Status      *string         `json:"status"`
	Priority    *int            `json:"priority"`
	DueDate     json.RawMessage `json:"dueDate"`
	StartDate   json.RawMessage `json:"startDate"`
	DependsOn   []string        `json:"dependsOn"`
}

// decodePatchRequest parses the PATCH body and produces an app.PatchInput.
// Key-presence (re-parsed from the raw payload) lets us distinguish "absent"
// from "set to zero value" for the three nullable/collection fields.
func decodePatchRequest(raw []byte) (app.PatchInput, error) {
	var req patchTaskRequest
	if err := json.Unmarshal(raw, &req); err != nil {
		return app.PatchInput{},
			fmt.Errorf("invalid JSON body: %w", domain.ErrValidation)
	}

	var keys map[string]json.RawMessage
	if err := json.Unmarshal(raw, &keys); err != nil {
		return app.PatchInput{},
			fmt.Errorf("invalid JSON body: %w", domain.ErrValidation)
	}
	_, dependsOnKey := keys["dependsOn"]
	_, dueKey := keys["dueDate"]
	_, startKey := keys["startDate"]

	in := app.PatchInput{
		Title:       req.Title,
		Description: req.Description,
		Status:      req.Status,
		Priority:    req.Priority,
	}

	if dueKey {
		in.DueDateSet = true
		if len(req.DueDate) == 0 || string(req.DueDate) == "null" {
			in.ClearDueDate = true
		} else {
			var s string
			if err := json.Unmarshal(req.DueDate, &s); err != nil {
				return app.PatchInput{},
					fmt.Errorf("dueDate must be string or null: %w", domain.ErrValidation)
			}
			in.DueDate = &s
		}
	}
	if startKey {
		in.StartDateSet = true
		if len(req.StartDate) == 0 || string(req.StartDate) == "null" {
			in.ClearStartDate = true
		} else {
			var s string
			if err := json.Unmarshal(req.StartDate, &s); err != nil {
				return app.PatchInput{},
					fmt.Errorf("startDate must be string or null: %w", domain.ErrValidation)
			}
			in.StartDate = &s
		}
	}
	if dependsOnKey {
		in.DependsOnSet = true
		in.DependsOn = req.DependsOn
		if in.DependsOn == nil {
			in.DependsOn = []string{}
		}
	}
	return in, nil
}

// reorderRequest captures POST /api/tasks/:id/reorder.  SortOrder is
// required; we use a pointer so "missing" triggers a validation error
// distinct from "zero".
type reorderRequest struct {
	SortOrder *int `json:"sortOrder"`
}

// normaliseTask ensures a domain.Task encodes its slice fields as [] rather
// than null.  Handlers call this before WriteJSON to keep the JSON contract
// stable for frontend callers that type DependsOn as `string[]`.
func normaliseTask(t domain.Task) domain.Task {
	if t.DependsOn == nil {
		t.DependsOn = []string{}
	}
	return t
}

// normaliseTasks returns a copy of tasks with every DependsOn non-nil.  Used
// for list responses so [] round-trips cleanly through JSON.
func normaliseTasks(tasks []domain.Task) []domain.Task {
	out := make([]domain.Task, len(tasks))
	for i, t := range tasks {
		out[i] = normaliseTask(t)
	}
	return out
}

// normaliseColumn ensures TaskIDs is non-nil so JSON renders [] not null.
func normaliseColumn(c domain.Column) domain.Column {
	if c.TaskIDs == nil {
		c.TaskIDs = []string{}
	}
	return c
}

// normaliseColumns is the slice counterpart of normaliseColumn.
func normaliseColumns(cs []domain.Column) []domain.Column {
	out := make([]domain.Column, len(cs))
	for i, c := range cs {
		out[i] = normaliseColumn(c)
	}
	return out
}
