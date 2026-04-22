// Package sqlite contains the SQLite adapter: DB open, migrations, and the
// repositories implementing the app/ ports.  The Phase 0 scaffolding only
// provides Open + Migrate; repositories arrive in Phase 1.
package sqlite

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	_ "modernc.org/sqlite"
)

// Open opens (or creates) a SQLite database at path.  The special value
// ":memory:" opens a private in-memory DB and is used by tests.
//
// Behaviour:
//   - For a file path, the parent directory is created (0700) if missing.
//     The DB file itself is created by the driver on first connect.
//   - PRAGMA foreign_keys=ON and journal_mode=WAL are set on the connection.
//     WAL is skipped for :memory: where it is meaningless.
//   - PRAGMA busy_timeout=5000 tells SQLite to spin-wait up to 5s for a
//     contended write lock instead of returning SQLITE_BUSY immediately.
//   - db.SetMaxOpenConns(1) serialises writes at the Go pool level so the
//     single-writer SQLite contract is honoured without relying on retry.
//     WAL still lets readers proceed in parallel with writers.
func Open(path string) (*sql.DB, error) {
	if path == "" {
		return nil, fmt.Errorf("sqlite: empty path")
	}

	isMemory := path == ":memory:"
	if !isMemory {
		dir := filepath.Dir(path)
		if dir != "" && dir != "." {
			if err := os.MkdirAll(dir, 0o700); err != nil {
				return nil, fmt.Errorf("sqlite: create parent dir %s: %w", dir, err)
			}
		}
	}

	// modernc.org/sqlite registers under the "sqlite" driver name.  The DSN
	// embeds busy_timeout so every new connection inherits it before the
	// first query runs (a connection-scoped PRAGMA set via Exec only takes
	// effect on that one connection from the pool).
	dsn := path
	if !isMemory {
		if strings.Contains(dsn, "?") {
			dsn += "&_pragma=busy_timeout(5000)"
		} else {
			dsn += "?_pragma=busy_timeout(5000)"
		}
	}
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("sqlite: open %s: %w", path, err)
	}
	if err := db.Ping(); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("sqlite: ping %s: %w", path, err)
	}

	// Serialise writers at the pool layer.  SQLite allows only one writer
	// at a time; giving the pool one connection prevents parallel writes
	// from racing into SQLITE_BUSY.  WAL mode keeps reads concurrent.
	db.SetMaxOpenConns(1)

	if _, err := db.Exec("PRAGMA foreign_keys = ON;"); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("sqlite: enable foreign keys: %w", err)
	}
	if !isMemory {
		if _, err := db.Exec("PRAGMA journal_mode = WAL;"); err != nil {
			_ = db.Close()
			return nil, fmt.Errorf("sqlite: enable WAL: %w", err)
		}
	}

	return db, nil
}
