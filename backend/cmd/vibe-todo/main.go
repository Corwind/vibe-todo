// vibe-todo is the single-binary server.  Phase 0 composition root: load
// config, open SQLite, run migrations, mount /api/healthz and the embedded
// SPA, start an HTTP server with graceful shutdown.
//
// Smoke test (Phase 0 exit criterion):
//
//	HOME=$(mktemp -d) go run ./cmd/vibe-todo &
//	sleep 1 && curl -sS http://127.0.0.1:8080/api/healthz   # {"status":"ok"}
//	ls $HOME/.vibe-todo/                                    # config.toml data.db
package main

import (
	"context"
	"errors"
	"flag"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/guillaumedore/vibe-todo/backend/internal/adapters/httpapi"
	"github.com/guillaumedore/vibe-todo/backend/internal/adapters/sqlite"
	"github.com/guillaumedore/vibe-todo/backend/internal/adapters/static"
	"github.com/guillaumedore/vibe-todo/backend/internal/app"
	"github.com/guillaumedore/vibe-todo/backend/internal/config"
)

func main() {
	if err := run(); err != nil {
		slog.Error("vibe-todo: fatal", "err", err)
		os.Exit(1)
	}
}

func run() error {
	// Flags.  Default values are intentionally empty strings so config.Load
	// can distinguish "not set" from "explicitly set".
	configPath := flag.String("config", "", "path to config.toml (default: $HOME/.vibe-todo/config.toml)")
	addrFlag := flag.String("addr", "", "listen address (overrides [server].addr)")
	dbFlag := flag.String("db", "", "sqlite file path (overrides [database].path)")
	flag.Parse()

	home, err := os.UserHomeDir()
	if err != nil {
		return err
	}

	env := map[string]string{}
	for _, kv := range os.Environ() {
		if i := strings.IndexByte(kv, '='); i >= 0 {
			env[kv[:i]] = kv[i+1:]
		}
	}

	cfg, err := config.Load(config.Options{
		HomeDir:    home,
		ConfigPath: *configPath,
		Env:        env,
		Flags: config.Flags{
			Addr:   addrFlag,
			DBPath: dbFlag,
		},
	})
	if err != nil {
		return err
	}

	logger := newLogger(cfg.Logging.Level, cfg.Logging.Format)
	slog.SetDefault(logger)
	logger.Info("starting", "addr", cfg.Server.Addr, "db", cfg.Database.Path)

	db, err := sqlite.Open(cfg.Database.Path)
	if err != nil {
		return err
	}
	defer db.Close()
	if err := sqlite.Migrate(db); err != nil {
		return err
	}

	// Compose the app services (matches tests/testutil/server.go so the
	// production binary serves the same /api/* surface the acceptance suite
	// validates).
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
		Static:   static.Handler(),
	})

	srv := &http.Server{
		Addr:              cfg.Server.Addr,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	errCh := make(chan error, 1)
	go func() {
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
		logger.Info("shutdown signal received, draining connections")
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}

func newLogger(level, format string) *slog.Logger {
	lvl := slog.LevelInfo
	switch strings.ToLower(level) {
	case "debug":
		lvl = slog.LevelDebug
	case "warn":
		lvl = slog.LevelWarn
	case "error":
		lvl = slog.LevelError
	}
	opts := &slog.HandlerOptions{Level: lvl}
	if strings.ToLower(format) == "json" {
		return slog.New(slog.NewJSONHandler(os.Stderr, opts))
	}
	return slog.New(slog.NewTextHandler(os.Stderr, opts))
}
