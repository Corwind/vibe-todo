// Package httpapi is the HTTP adapter.  Phase 0 exposes only
// GET /api/healthz and mounts a placeholder SPA at /.  Phase 1 tracks add
// per-resource handlers; they all plug into NewRouter via Deps.
package httpapi

import (
	"net/http"

	"github.com/guillaumedore/vibe-todo/backend/internal/app"
)

// Deps holds the services + static handler the router wires up.  Phase 0
// populates only Static; Phase 1 tracks fill in the services.  Using a struct
// lets additional phases add fields without changing NewRouter's signature.
type Deps struct {
	Tasks    *app.TaskService
	Statuses *app.StatusService
	Columns  *app.ColumnService
	Settings *app.SettingsService
	Snapshot *app.SnapshotService

	// Static is the /-mounted handler that serves the embedded SPA.
	// If nil the router responds 404 at / (useful for API-only tests).
	Static http.Handler
}

// NewRouter builds the HTTP handler.  Uses net/http's Go 1.22+ method routing
// (e.g. "GET /api/healthz") so there is zero third-party router dependency.
//
// The static SPA handler is mounted at "/" and only sees paths /api/* does
// not already claim.  A catch-all "/api/" route returns the uniform JSON
// error shape for unknown API endpoints so XHR callers never get HTML back.
func NewRouter(deps Deps) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/healthz", handleHealth)

	if deps.Tasks != nil {
		(&TaskHandler{Service: deps.Tasks}).Register(mux)
	}

	if deps.Statuses != nil {
		NewStatusHandler(deps.Statuses).Register(mux)
	}
	if deps.Columns != nil {
		NewColumnHandler(deps.Columns).Register(mux)
	}

	if deps.Settings != nil {
		h := NewSettingsHandler(deps.Settings)
		mux.HandleFunc("GET /api/settings", h.Get)
		mux.HandleFunc("PATCH /api/settings", h.Patch)
	}

	if deps.Snapshot != nil {
		h := NewSnapshotHandler(deps.Snapshot)
		mux.HandleFunc("GET /api/state", h.Get)
		mux.HandleFunc("PUT /api/state", h.Put)
	}

	// Catch-all for any /api/* path no handler claimed.  Without this the
	// static handler would swallow unknown API calls and return index.html,
	// which breaks the API contract (handlers must return JSON errors).
	mux.HandleFunc("/api/", handleAPINotFound)

	if deps.Static != nil {
		mux.Handle("/", deps.Static)
	}

	return mux
}

func handleAPINotFound(w http.ResponseWriter, r *http.Request) {
	WriteJSON(w, http.StatusNotFound, map[string]any{
		"error": map[string]string{
			"code":    "not_found",
			"message": "no such endpoint: " + r.Method + " " + r.URL.Path,
		},
	})
}

func handleHealth(w http.ResponseWriter, _ *http.Request) {
	WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}
