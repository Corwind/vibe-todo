package sqlite

import (
	"os"
	"path/filepath"
	"testing"
)

// TestOpenAndMigrate_CreatesFileAndSeedsData asserts the Phase 0 bootstrap
// contract: given a nonexistent DB path, Open+Migrate must create the file,
// run all migrations, and leave the seed rows in place.
func TestOpenAndMigrate_CreatesFileAndSeedsData(t *testing.T) {
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "sub", "data.db")

	if _, err := os.Stat(dbPath); !os.IsNotExist(err) {
		t.Fatalf("pre-condition failed: db file should not exist, got err=%v", err)
	}

	db, err := Open(dbPath)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	if _, err := os.Stat(dbPath); err != nil {
		t.Fatalf("db file not created by Open: %v", err)
	}

	if err := Migrate(db); err != nil {
		t.Fatalf("Migrate: %v", err)
	}

	check := func(query string, want int) {
		t.Helper()
		var n int
		if err := db.QueryRow(query).Scan(&n); err != nil {
			t.Fatalf("%s: %v", query, err)
		}
		if n != want {
			t.Errorf("%s = %d, want %d", query, n, want)
		}
	}
	check("SELECT COUNT(*) FROM statuses", 4)
	check("SELECT COUNT(*) FROM columns", 3)
	check("SELECT COUNT(*) FROM settings", 2)
}

func TestOpen_MemoryDB(t *testing.T) {
	db, err := Open(":memory:")
	if err != nil {
		t.Fatalf("Open memory: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err := Migrate(db); err != nil {
		t.Fatalf("Migrate memory: %v", err)
	}
	var n int
	if err := db.QueryRow("SELECT COUNT(*) FROM statuses").Scan(&n); err != nil {
		t.Fatalf("query: %v", err)
	}
	if n != 4 {
		t.Errorf("statuses = %d, want 4", n)
	}
}

// TestMigrationsAreIdempotent reproduces QA-1 / QA-2: opening a DB that
// already has the schema applied must not re-run the initial migration.
// The second Migrate call is expected to complete without error and leave
// the seed data intact.
func TestMigrationsAreIdempotent(t *testing.T) {
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "data.db")

	// First boot: fresh DB → migrations apply → 4 statuses present.
	db1, err := Open(dbPath)
	if err != nil {
		t.Fatalf("Open #1: %v", err)
	}
	if err := Migrate(db1); err != nil {
		t.Fatalf("Migrate #1: %v", err)
	}
	var n int
	if err := db1.QueryRow("SELECT COUNT(*) FROM statuses").Scan(&n); err != nil {
		t.Fatalf("count #1: %v", err)
	}
	if n != 4 {
		t.Errorf("after first migrate: statuses = %d, want 4", n)
	}
	if err := db1.Close(); err != nil {
		t.Fatalf("Close #1: %v", err)
	}

	// Second boot: existing DB → Migrate must not fail with "table statuses
	// already exists" and must leave the data alone.
	db2, err := Open(dbPath)
	if err != nil {
		t.Fatalf("Open #2: %v", err)
	}
	t.Cleanup(func() { _ = db2.Close() })
	if err := Migrate(db2); err != nil {
		t.Fatalf("Migrate #2: %v", err)
	}
	if err := db2.QueryRow("SELECT COUNT(*) FROM statuses").Scan(&n); err != nil {
		t.Fatalf("count #2: %v", err)
	}
	if n != 4 {
		t.Errorf("after second migrate: statuses = %d, want 4", n)
	}

	// schema_migrations table records exactly one applied version.
	rows, err := db2.Query("SELECT version FROM schema_migrations ORDER BY version")
	if err != nil {
		t.Fatalf("schema_migrations query: %v", err)
	}
	defer rows.Close()
	var versions []string
	for rows.Next() {
		var v string
		if err := rows.Scan(&v); err != nil {
			t.Fatalf("scan version: %v", err)
		}
		versions = append(versions, v)
	}
	if len(versions) != 1 {
		t.Errorf("schema_migrations rows = %d, want 1 (got %v)", len(versions), versions)
	}
}
