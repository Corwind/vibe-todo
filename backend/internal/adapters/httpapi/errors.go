package httpapi

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// Uniform error shape per BACKEND_PLAN.md: { "error": { "code", "message" } }.
//
// Codes:
//
//	validation_error | not_found | conflict | internal_error

type errorBody struct {
	Error errorPayload `json:"error"`
}

type errorPayload struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// WriteJSON writes v as a JSON response with the given status.
func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if v == nil {
		return
	}
	_ = json.NewEncoder(w).Encode(v)
}

// WriteError maps a domain error (or any error) to the uniform error shape
// plus an HTTP status code.  Sentinel errors (ErrNotFound, ErrValidation,
// ErrConflict) map onto 404/400/409 respectively with the caller-visible
// message; anything else is treated as an unexpected internal error,
// logged with slog.Error, and returned as 500 with a generic "internal
// error" message so raw error text never leaks over the wire.
func WriteError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domain.ErrNotFound):
		WriteJSON(w, http.StatusNotFound, errorBody{Error: errorPayload{
			Code: "not_found", Message: err.Error(),
		}})
	case errors.Is(err, domain.ErrValidation):
		WriteJSON(w, http.StatusBadRequest, errorBody{Error: errorPayload{
			Code: "validation_error", Message: trimSentinelSuffix(err.Error(), ": "+domain.ErrValidation.Error()),
		}})
	case errors.Is(err, domain.ErrConflict):
		WriteJSON(w, http.StatusConflict, errorBody{Error: errorPayload{
			Code: "conflict", Message: trimSentinelSuffix(err.Error(), ": "+domain.ErrConflict.Error()),
		}})
	default:
		slog.Error("httpapi: internal error", "err", err)
		WriteJSON(w, http.StatusInternalServerError, errorBody{Error: errorPayload{
			Code: "internal_error", Message: "internal error",
		}})
	}
}

// trimSentinelSuffix strips the sentinel-error tail (e.g. ": validation
// error") that `fmt.Errorf("...: %w", domain.ErrValidation)` appends to
// the human message.  Keeps the user-facing `message` readable without
// needing every error site to construct a custom struct.
func trimSentinelSuffix(msg, suffix string) string {
	return strings.TrimSuffix(msg, suffix)
}
