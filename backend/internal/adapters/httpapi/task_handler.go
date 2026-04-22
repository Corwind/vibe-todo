package httpapi

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"

	"github.com/guillaumedore/vibe-todo/backend/internal/app"
	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// TaskHandler owns HTTP routing for /api/tasks and subresources.  It converts
// JSON bodies into app.CreateInput / app.PatchInput, delegates to the
// service, and encodes domain.Task back as a DTO.  No business logic lives
// here — this file is a thin translation boundary.
type TaskHandler struct {
	Service *app.TaskService
}

// Register wires every task-related route into mux.  Called from router.go.
func (h *TaskHandler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/tasks", h.list)
	mux.HandleFunc("POST /api/tasks", h.create)
	mux.HandleFunc("GET /api/tasks/{id}", h.get)
	mux.HandleFunc("PATCH /api/tasks/{id}", h.patch)
	mux.HandleFunc("DELETE /api/tasks/{id}", h.delete)
	mux.HandleFunc("POST /api/tasks/{id}/reorder", h.reorder)
}

func (h *TaskHandler) list(w http.ResponseWriter, r *http.Request) {
	tasks, err := h.Service.List(r.Context())
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, normaliseTasks(tasks))
}

func (h *TaskHandler) get(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	t, err := h.Service.Get(r.Context(), id)
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, normaliseTask(t))
}

func (h *TaskHandler) create(w http.ResponseWriter, r *http.Request) {
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		WriteError(w, fmt.Errorf("read body: %w", domain.ErrValidation))
		return
	}
	defer r.Body.Close()

	var req createTaskRequest
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &req); err != nil {
			WriteError(w, fmt.Errorf("invalid JSON body: %w", domain.ErrValidation))
			return
		}
	}
	created, err := h.Service.Create(r.Context(), req.toInput())
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusCreated, normaliseTask(created))
}

func (h *TaskHandler) patch(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		WriteError(w, fmt.Errorf("read body: %w", domain.ErrValidation))
		return
	}
	defer r.Body.Close()
	if len(raw) == 0 {
		WriteError(w, fmt.Errorf("empty body: %w", domain.ErrValidation))
		return
	}
	in, err := decodePatchRequest(raw)
	if err != nil {
		WriteError(w, err)
		return
	}
	updated, err := h.Service.Patch(r.Context(), id, in)
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, normaliseTask(updated))
}

func (h *TaskHandler) delete(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if err := h.Service.Delete(r.Context(), id); err != nil {
		WriteError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *TaskHandler) reorder(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		WriteError(w, fmt.Errorf("read body: %w", domain.ErrValidation))
		return
	}
	defer r.Body.Close()
	var req reorderRequest
	if len(raw) == 0 {
		WriteError(w, fmt.Errorf("empty body: %w", domain.ErrValidation))
		return
	}
	if err := json.Unmarshal(raw, &req); err != nil {
		WriteError(w, fmt.Errorf("invalid JSON body: %w", domain.ErrValidation))
		return
	}
	if req.SortOrder == nil {
		WriteError(w, fmt.Errorf("sortOrder is required: %w", domain.ErrValidation))
		return
	}
	updated, err := h.Service.Reorder(r.Context(), id, *req.SortOrder)
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, normaliseTask(updated))
}
