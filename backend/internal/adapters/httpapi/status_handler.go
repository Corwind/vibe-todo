package httpapi

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/guillaumedore/vibe-todo/backend/internal/app"
	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// StatusHandler wires HTTP verbs to StatusService.  All JSON bodies are
// validated at this boundary; domain errors travel back through WriteError.
type StatusHandler struct {
	Service *app.StatusService
}

func NewStatusHandler(s *app.StatusService) *StatusHandler { return &StatusHandler{Service: s} }

// Register mounts all status routes on mux.  Called from router.NewRouter.
func (h *StatusHandler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/statuses", h.list)
	mux.HandleFunc("POST /api/statuses", h.create)
	mux.HandleFunc("PATCH /api/statuses/{id}", h.update)
	mux.HandleFunc("DELETE /api/statuses/{id}", h.delete)
	mux.HandleFunc("POST /api/statuses/reorder", h.reorder)
}

func (h *StatusHandler) list(w http.ResponseWriter, r *http.Request) {
	statuses, err := h.Service.List(r.Context())
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, statuses)
}

type createStatusBody struct {
	Label string `json:"label"`
	Color string `json:"color"`
}

type createStatusResponse struct {
	Status domain.Status `json:"status"`
	Column domain.Column `json:"column"`
}

func (h *StatusHandler) create(w http.ResponseWriter, r *http.Request) {
	var body createStatusBody
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		WriteError(w, fmt.Errorf("invalid JSON body: %w", domain.ErrValidation))
		return
	}
	res, err := h.Service.Create(r.Context(), body.Label, body.Color)
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusCreated, createStatusResponse{
		Status: res.Status,
		Column: normaliseColumn(res.Column),
	})
}

type updateStatusBody struct {
	Label *string `json:"label,omitempty"`
	Color *string `json:"color,omitempty"`
}

func (h *StatusHandler) update(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var body updateStatusBody
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		WriteError(w, fmt.Errorf("invalid JSON body: %w", domain.ErrValidation))
		return
	}
	updated, err := h.Service.Update(r.Context(), id, body.Label, body.Color)
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, updated)
}

func (h *StatusHandler) delete(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if err := h.Service.Delete(r.Context(), id); err != nil {
		WriteError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

type reorderBody struct {
	IDs []string `json:"ids"`
}

func (h *StatusHandler) reorder(w http.ResponseWriter, r *http.Request) {
	var body reorderBody
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		WriteError(w, fmt.Errorf("invalid JSON body: %w", domain.ErrValidation))
		return
	}
	statuses, err := h.Service.Reorder(r.Context(), body.IDs)
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, statuses)
}
