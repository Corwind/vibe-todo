package httpapi

import (
	"time"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// Snapshot JSON shape (GET /api/state response, PUT /api/state request).
//
// Compatible with src/lib/exportImport.ts buildExportData() with TWO
// deliberate differences:
//
//  1. `tasks` is an ARRAY (ordered by sortOrder ASC, createdAt ASC) instead
//     of a `Record<id, Task>` map. An array round-trips through JSON
//     deterministically; the frontend will re-index when it hydrates.
//  2. `viewMode` and `theme` live under `settings: { viewMode, theme }`
//     instead of being top-level fields. Keeps the snapshot shape aligned
//     with the REST API (GET /api/settings returns the same object).
//
// `version` and `exportedAt` are emitted on READ and accepted-but-ignored on
// WRITE, so a payload produced by the legacy frontend exporter parses
// without modification and a payload from this server can be re-uploaded
// unchanged.
//
// Example:
//
//	{
//	  "version": 1,
//	  "exportedAt": "2026-04-22T10:00:00Z",
//	  "tasks": [
//	    {"id":"t1","title":"x","description":"","status":"todo","priority":0,
//	     "dueDate":null,"startDate":null,"dependsOn":[],"sortOrder":0,
//	     "createdAt":"...","updatedAt":"..."}
//	  ],
//	  "columns":  [{"id":"col-todo","title":"To Do","status":"todo","taskIds":["t1"]}],
//	  "statuses": [{"id":"todo","label":"To Do","color":"#94a3b8","isDefault":true}],
//	  "settings": {"viewMode":"list","theme":"light"}
//	}

// snapshotResponse is the GET response shape. Version and ExportedAt are
// always emitted for compatibility with tooling.
type snapshotResponse struct {
	Version    int              `json:"version"`
	ExportedAt string           `json:"exportedAt"`
	Tasks      []domain.Task    `json:"tasks"`
	Columns    []domain.Column  `json:"columns"`
	Statuses   []domain.Status  `json:"statuses"`
	Settings   domain.Settings  `json:"settings"`
}

// snapshotRequest is the PUT body. Version and ExportedAt are accepted and
// ignored; only the four core sections drive the write.
type snapshotRequest struct {
	Version    int              `json:"version,omitempty"`
	ExportedAt string           `json:"exportedAt,omitempty"`
	Tasks      []domain.Task    `json:"tasks"`
	Columns    []domain.Column  `json:"columns"`
	Statuses   []domain.Status  `json:"statuses"`
	Settings   domain.Settings  `json:"settings"`
}

func toSnapshotResponse(s domain.Snapshot) snapshotResponse {
	statuses := s.Statuses
	if statuses == nil {
		statuses = []domain.Status{}
	}
	return snapshotResponse{
		Version:    1,
		ExportedAt: time.Now().UTC().Format(time.RFC3339),
		Tasks:      normaliseTasks(s.Tasks),
		Columns:    normaliseColumns(s.Columns),
		Statuses:   statuses,
		Settings:   s.Settings,
	}
}

func (r snapshotRequest) toDomain() domain.Snapshot {
	statuses := r.Statuses
	if statuses == nil {
		statuses = []domain.Status{}
	}
	return domain.Snapshot{
		Tasks:    normaliseTasks(r.Tasks),
		Columns:  normaliseColumns(r.Columns),
		Statuses: statuses,
		Settings: r.Settings,
	}
}
