package httpapi

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/guillaumedore/vibe-todo/backend/internal/app"
	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// ColumnHandler routes board column HTTP verbs to ColumnService.
type ColumnHandler struct {
	Service *app.ColumnService
}

func NewColumnHandler(s *app.ColumnService) *ColumnHandler { return &ColumnHandler{Service: s} }

// Register mounts all column routes on mux.
func (h *ColumnHandler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/columns", h.list)
	mux.HandleFunc("POST /api/columns/reorder", h.reorder)
	mux.HandleFunc("POST /api/columns/sync", h.sync)
	mux.HandleFunc("POST /api/columns/{id}/tasks/reorder", h.reorderTasks)
	mux.HandleFunc("POST /api/columns/{id}/tasks/{taskId}", h.moveTask)
}

func (h *ColumnHandler) list(w http.ResponseWriter, r *http.Request) {
	cols, err := h.Service.List(r.Context())
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, normaliseColumns(cols))
}

func (h *ColumnHandler) reorder(w http.ResponseWriter, r *http.Request) {
	var body reorderBody
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		WriteError(w, fmt.Errorf("invalid JSON body: %w", domain.ErrValidation))
		return
	}
	cols, err := h.Service.Reorder(r.Context(), body.IDs)
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, normaliseColumns(cols))
}

func (h *ColumnHandler) sync(w http.ResponseWriter, r *http.Request) {
	cols, err := h.Service.Sync(r.Context())
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, normaliseColumns(cols))
}

type moveTaskBody struct {
	Index int `json:"index"`
}

func (h *ColumnHandler) moveTask(w http.ResponseWriter, r *http.Request) {
	columnID := r.PathValue("id")
	taskID := r.PathValue("taskId")

	var body moveTaskBody
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		WriteError(w, fmt.Errorf("invalid JSON body: %w", domain.ErrValidation))
		return
	}
	col, err := h.Service.MoveTaskToColumn(r.Context(), columnID, taskID, body.Index)
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, normaliseColumn(col))
}

type reorderTasksBody struct {
	OldIndex int `json:"oldIndex"`
	NewIndex int `json:"newIndex"`
}

func (h *ColumnHandler) reorderTasks(w http.ResponseWriter, r *http.Request) {
	columnID := r.PathValue("id")
	var body reorderTasksBody
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		WriteError(w, fmt.Errorf("invalid JSON body: %w", domain.ErrValidation))
		return
	}
	col, err := h.Service.ReorderInColumn(r.Context(), columnID, body.OldIndex, body.NewIndex)
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, normaliseColumn(col))
}
