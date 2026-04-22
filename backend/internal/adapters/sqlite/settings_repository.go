package sqlite

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// SettingsRepository persists the (viewMode, theme) key/value pair in the
// `settings` table. Values not present in the table are returned as empty
// strings — the service layer is responsible for applying defaults, though
// migrations seed the two known keys on first run.
type SettingsRepository struct {
	DB *sql.DB
}

// NewSettingsRepository binds the repo to db.
func NewSettingsRepository(db *sql.DB) *SettingsRepository {
	return &SettingsRepository{DB: db}
}

// Get returns the current settings. Missing rows yield empty strings.
func (r *SettingsRepository) Get(ctx context.Context) (domain.Settings, error) {
	q := DBTXFromContext(ctx, r.DB)

	rows, err := q.QueryContext(ctx, `SELECT key, value FROM settings`)
	if err != nil {
		return domain.Settings{}, fmt.Errorf("settings: select: %w", err)
	}
	defer rows.Close()

	var s domain.Settings
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			return domain.Settings{}, fmt.Errorf("settings: scan: %w", err)
		}
		switch k {
		case "viewMode":
			s.ViewMode = v
		case "theme":
			s.Theme = v
		}
	}
	if err := rows.Err(); err != nil {
		return domain.Settings{}, fmt.Errorf("settings: rows: %w", err)
	}
	return s, nil
}

// Update writes both settings keys via UPSERT and returns the stored state.
func (r *SettingsRepository) Update(ctx context.Context, s domain.Settings) (domain.Settings, error) {
	q := DBTXFromContext(ctx, r.DB)

	const upsert = `
		INSERT INTO settings (key, value) VALUES (?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value
	`
	if _, err := q.ExecContext(ctx, upsert, "viewMode", s.ViewMode); err != nil {
		return domain.Settings{}, fmt.Errorf("settings: upsert viewMode: %w", err)
	}
	if _, err := q.ExecContext(ctx, upsert, "theme", s.Theme); err != nil {
		return domain.Settings{}, fmt.Errorf("settings: upsert theme: %w", err)
	}
	return s, nil
}
