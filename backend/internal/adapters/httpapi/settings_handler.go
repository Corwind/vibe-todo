package httpapi

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"

	"github.com/guillaumedore/vibe-todo/backend/internal/app"
	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// SettingsHandler translates HTTP to SettingsService calls.
type SettingsHandler struct {
	Service *app.SettingsService
}

// NewSettingsHandler wires a handler over svc.
func NewSettingsHandler(svc *app.SettingsService) *SettingsHandler {
	return &SettingsHandler{Service: svc}
}

// Get implements GET /api/settings.
func (h *SettingsHandler) Get(w http.ResponseWriter, r *http.Request) {
	s, err := h.Service.Get(r.Context())
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, s)
}

// validSettingsKeys is the allowed top-level key set for PATCH bodies.
// Anything else is rejected with validation_error.
var validSettingsKeys = map[string]struct{}{
	"viewMode": {},
	"theme":    {},
}

// Patch implements PATCH /api/settings. The body is read into a generic map
// so we can reject unknown keys without tolerating them silently.
func (h *SettingsHandler) Patch(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(r.Body)
	if err != nil {
		WriteError(w, fmt.Errorf("%w: read body: %v", domain.ErrValidation, err))
		return
	}

	raw := map[string]json.RawMessage{}
	if len(body) > 0 {
		dec := json.NewDecoder(bytes.NewReader(body))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&raw); err != nil {
			WriteError(w, fmt.Errorf("%w: malformed JSON: %v", domain.ErrValidation, err))
			return
		}
	}

	for k := range raw {
		if _, ok := validSettingsKeys[k]; !ok {
			WriteError(w, fmt.Errorf("%w: unknown field %q", domain.ErrValidation, k))
			return
		}
	}

	var patch app.SettingsPatch
	if r, ok := raw["viewMode"]; ok {
		var v string
		if err := json.Unmarshal(r, &v); err != nil {
			WriteError(w, fmt.Errorf("%w: viewMode must be a string", domain.ErrValidation))
			return
		}
		patch.ViewMode = &v
	}
	if r, ok := raw["theme"]; ok {
		var v string
		if err := json.Unmarshal(r, &v); err != nil {
			WriteError(w, fmt.Errorf("%w: theme must be a string", domain.ErrValidation))
			return
		}
		patch.Theme = &v
	}

	out, err := h.Service.Patch(r.Context(), patch)
	if err != nil {
		WriteError(w, err)
		return
	}
	WriteJSON(w, http.StatusOK, out)
}
