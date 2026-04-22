package httpapi

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/guillaumedore/vibe-todo/backend/internal/app"
	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// SnapshotHandler translates HTTP to SnapshotService calls for
// GET/PUT /api/state.
type SnapshotHandler struct {
	Service *app.SnapshotService
}

// NewSnapshotHandler wires a handler over svc.
func NewSnapshotHandler(svc *app.SnapshotService) *SnapshotHandler {
	return &SnapshotHandler{Service: svc}
}

// Get implements GET /api/state.
func (h *SnapshotHandler) Get(w http.ResponseWriter, r *http.Request) {
	snap, err := h.Service.Get(r.Context())
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, toSnapshotResponse(snap))
}

// Put implements PUT /api/state. The body is decoded strictly so that an
// unknown top-level key surfaces as validation_error instead of silently
// dropping data.
func (h *SnapshotHandler) Put(w http.ResponseWriter, r *http.Request) {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()

	var req snapshotRequest
	if err := dec.Decode(&req); err != nil {
		WriteError(w, fmt.Errorf("%w: malformed snapshot: %v", domain.ErrValidation, err))
		return
	}

	if err := h.Service.Replace(r.Context(), req.toDomain()); err != nil {
		WriteError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
