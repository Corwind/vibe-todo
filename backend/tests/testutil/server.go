// Package testutil gives every acceptance test the same shared bootstrap:
// a real httptest.Server wired to a real SQLite (temp file), with migrations
// applied.  Phase 1 tracks MUST use NewTestServer — no hand-rolled test
// servers.
package testutil

import (
	"database/sql"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/guillaumedore/vibe-todo/backend/internal/adapters/httpapi"
	"github.com/guillaumedore/vibe-todo/backend/internal/adapters/sqlite"
	"github.com/guillaumedore/vibe-todo/backend/internal/app"
)

// TestServer bundles the live httptest.Server with the underlying *sql.DB
// so tests can inspect / seed the DB directly when they need to.
type TestServer struct {
	Server *httptest.Server
	DB     *sql.DB
}

// NewTestServer starts a fresh server for a single test.  It uses a temp
// file-backed DB (not :memory:) because modernc.org/sqlite's :memory: is
// per-connection which breaks multi-statement flows — filesystem DB under
// t.TempDir() is simpler and the test cleans up automatically.
func NewTestServer(t *testing.T) *TestServer {
	t.Helper()

	dbPath := filepath.Join(t.TempDir(), "test.db")
	db, err := sqlite.Open(dbPath)
	if err != nil {
		t.Fatalf("testutil: open db: %v", err)
	}
	if err := sqlite.Migrate(db); err != nil {
		_ = db.Close()
		t.Fatalf("testutil: migrate: %v", err)
	}

	txRunner := sqlite.NewTxRunner(db)
	settingsRepo := sqlite.NewSettingsRepository(db)
	snapshotRepo := sqlite.NewSnapshotRepository(db)
	statusRepo := sqlite.NewStatusRepository(db)
	columnRepo := sqlite.NewColumnRepository(db)
	taskRepo := sqlite.NewTaskRepository(db)

	settingsSvc := &app.SettingsService{Settings: settingsRepo, Tx: txRunner}
	snapshotSvc := &app.SnapshotService{Snapshots: snapshotRepo, Tx: txRunner}
	statusSvc := &app.StatusService{
		Statuses: statusRepo,
		Columns:  columnRepo,
		Tasks:    taskRepo,
		Tx:       txRunner,
	}
	columnSvc := &app.ColumnService{
		Columns:  columnRepo,
		Statuses: statusRepo,
		Tasks:    taskRepo,
		Tx:       txRunner,
	}
	taskSvc := app.NewTaskService(taskRepo, statusRepo, txRunner)

	handler := httpapi.NewRouter(httpapi.Deps{
		Tasks:    taskSvc,
		Statuses: statusSvc,
		Columns:  columnSvc,
		Settings: settingsSvc,
		Snapshot: snapshotSvc,
		// Static omitted: acceptance tests only care about /api.
	})

	srv := httptest.NewServer(handler)
	t.Cleanup(func() {
		srv.Close()
		_ = db.Close()
	})

	return &TestServer{Server: srv, DB: db}
}
