package config

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// Each test drives Load with an explicit homeDir so we never touch the real
// $HOME.  This is the precedence ladder we assert:
//
//   CLI flags > env > config file > built-in defaults.

func TestLoad_FirstRun_CreatesHomeDirAndConfigWithDefaults(t *testing.T) {
	home := t.TempDir()

	cfg, err := Load(Options{HomeDir: home})
	if err != nil {
		t.Fatalf("Load: %v", err)
	}

	// Folder perms: 0700.
	info, err := os.Stat(filepath.Join(home, ".vibe-todo"))
	if err != nil {
		t.Fatalf("home dir not created: %v", err)
	}
	if perm := info.Mode().Perm(); perm != 0o700 {
		t.Errorf("home dir perms = %o, want 0700", perm)
	}

	// File perms: 0600.
	cfgPath := filepath.Join(home, ".vibe-todo", "config.toml")
	info, err = os.Stat(cfgPath)
	if err != nil {
		t.Fatalf("config file not created: %v", err)
	}
	if perm := info.Mode().Perm(); perm != 0o600 {
		t.Errorf("config file perms = %o, want 0600", perm)
	}

	// Defaults applied.
	if cfg.Server.Addr != ":8080" {
		t.Errorf("Server.Addr = %q, want %q", cfg.Server.Addr, ":8080")
	}
	wantDB := filepath.Join(home, ".vibe-todo", "data.db")
	if cfg.Database.Path != wantDB {
		t.Errorf("Database.Path = %q, want %q", cfg.Database.Path, wantDB)
	}
	if cfg.Logging.Level != "info" {
		t.Errorf("Logging.Level = %q, want %q", cfg.Logging.Level, "info")
	}
	if cfg.Logging.Format != "text" {
		t.Errorf("Logging.Format = %q, want %q", cfg.Logging.Format, "text")
	}
}

func TestLoad_PartialFile_FillsFromDefaults(t *testing.T) {
	home := t.TempDir()
	dir := filepath.Join(home, ".vibe-todo")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	// File only overrides addr; everything else should fall back to defaults.
	partial := "[server]\naddr = \":9090\"\n"
	if err := os.WriteFile(filepath.Join(dir, "config.toml"), []byte(partial), 0o600); err != nil {
		t.Fatal(err)
	}

	cfg, err := Load(Options{HomeDir: home})
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if cfg.Server.Addr != ":9090" {
		t.Errorf("Server.Addr = %q, want %q", cfg.Server.Addr, ":9090")
	}
	if cfg.Logging.Level != "info" {
		t.Errorf("Logging.Level = %q, want default %q", cfg.Logging.Level, "info")
	}
	if cfg.Database.Path == "" {
		t.Errorf("Database.Path should have defaulted, got empty")
	}
}

func TestLoad_EnvOverridesFile(t *testing.T) {
	home := t.TempDir()
	dir := filepath.Join(home, ".vibe-todo")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	content := "[server]\naddr = \":9090\"\n[database]\npath = \"/from-file.db\"\n[logging]\nlevel = \"warn\"\n"
	if err := os.WriteFile(filepath.Join(dir, "config.toml"), []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}

	env := map[string]string{
		"VIBE_TODO_ADDR":      ":7070",
		"VIBE_TODO_DB":        "/from-env.db",
		"VIBE_TODO_LOG_LEVEL": "debug",
	}
	cfg, err := Load(Options{HomeDir: home, Env: env})
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if cfg.Server.Addr != ":7070" {
		t.Errorf("addr: env should win, got %q", cfg.Server.Addr)
	}
	if cfg.Database.Path != "/from-env.db" {
		t.Errorf("db: env should win, got %q", cfg.Database.Path)
	}
	if cfg.Logging.Level != "debug" {
		t.Errorf("log level: env should win, got %q", cfg.Logging.Level)
	}
}

func TestLoad_CLIBeatsEnvBeatsFile(t *testing.T) {
	home := t.TempDir()
	dir := filepath.Join(home, ".vibe-todo")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	content := "[server]\naddr = \":9090\"\n"
	if err := os.WriteFile(filepath.Join(dir, "config.toml"), []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}

	cliAddr := ":5555"
	cliDB := "/cli.db"
	cfg, err := Load(Options{
		HomeDir: home,
		Env:     map[string]string{"VIBE_TODO_ADDR": ":7070", "VIBE_TODO_DB": "/env.db"},
		Flags:   Flags{Addr: &cliAddr, DBPath: &cliDB},
	})
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if cfg.Server.Addr != ":5555" {
		t.Errorf("CLI should beat env: got %q", cfg.Server.Addr)
	}
	if cfg.Database.Path != "/cli.db" {
		t.Errorf("CLI DB should beat env: got %q", cfg.Database.Path)
	}
}

func TestLoad_UnknownTopLevelKey_Errors(t *testing.T) {
	home := t.TempDir()
	dir := filepath.Join(home, ".vibe-todo")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	// `mystery` is not part of our schema.
	content := "[mystery]\nfoo = \"bar\"\n"
	cfgPath := filepath.Join(dir, "config.toml")
	if err := os.WriteFile(cfgPath, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}

	_, err := Load(Options{HomeDir: home})
	if err == nil {
		t.Fatalf("expected error for unknown top-level key, got nil")
	}
	msg := err.Error()
	if !strings.Contains(msg, "config.toml") {
		t.Errorf("error should mention the config file path, got: %v", err)
	}
	// pelletier/go-toml/v2 strict errors include a row/line reference.
	if !strings.ContainsAny(msg, "0123456789") {
		t.Errorf("error should mention a line number, got: %v", err)
	}
}

func TestLoad_InvalidTOML_ErrorIncludesLineAndColumn(t *testing.T) {
	// pelletier/go-toml/v2 exposes row/col for decode errors; BUG-3 asks the
	// config loader to surface them in a "path:L:C:" coordinate so operators
	// can jump straight to the offending line.
	home := t.TempDir()
	dir := filepath.Join(home, ".vibe-todo")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	// Unterminated string on line 2, column 9 — guaranteed to trip the parser.
	content := "[server]\naddr = \"oops\nfoo\n"
	cfgPath := filepath.Join(dir, "config.toml")
	if err := os.WriteFile(cfgPath, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}

	_, err := Load(Options{HomeDir: home})
	if err == nil {
		t.Fatalf("expected error, got nil")
	}
	msg := err.Error()
	if !strings.Contains(msg, "config.toml:") {
		t.Errorf("error should include config.toml:<line>:<col>, got: %v", err)
	}
	// "path:L:C:" coordinates — e.g. "config.toml:2:9:".  Match by checking
	// that at least one digit-colon-digit-colon sequence follows the path.
	re := regexp.MustCompile(`config\.toml:\d+:\d+:`)
	if !re.MatchString(msg) {
		t.Errorf("error should contain path:L:C: coordinates, got: %v", err)
	}
}

func TestLoad_ExplicitConfigPath(t *testing.T) {
	// Load accepts an override path (--config flag).  HomeDir is still used
	// to compute the default DB path.
	home := t.TempDir()
	explicit := filepath.Join(t.TempDir(), "custom.toml")
	content := "[server]\naddr = \":4242\"\n"
	if err := os.WriteFile(explicit, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}

	cfg, err := Load(Options{HomeDir: home, ConfigPath: explicit})
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if cfg.Server.Addr != ":4242" {
		t.Errorf("explicit config ignored, got %q", cfg.Server.Addr)
	}
}
