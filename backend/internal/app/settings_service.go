package app

import (
	"context"
	"fmt"

	"github.com/guillaumedore/vibe-todo/backend/internal/domain"
)

// Valid enum values for settings. Mirrors src/lib/exportImport.ts.
var (
	ValidViewModes = []string{"list", "board", "timeline"}
	ValidThemes    = []string{"light", "dark", "ocean", "forest", "sunset"}
)

// SettingsService orchestrates reads and partial updates of (viewMode, theme).
// Validation of enum values lives here (not in the HTTP layer) so it applies
// uniformly to both the settings endpoint and the snapshot endpoint.
type SettingsService struct {
	Settings SettingsRepo
	Tx       TxRunner
}

// Get returns the current settings.
func (s *SettingsService) Get(ctx context.Context) (domain.Settings, error) {
	return s.Settings.Get(ctx)
}

// SettingsPatch is a partial update. A nil pointer means "leave alone".
type SettingsPatch struct {
	ViewMode *string
	Theme    *string
}

// Patch applies the partial update after validating each provided field.
// Runs inside a transaction so read-modify-write is atomic with respect to
// concurrent writers.
func (s *SettingsService) Patch(ctx context.Context, p SettingsPatch) (domain.Settings, error) {
	if p.ViewMode != nil {
		if !containsString(ValidViewModes, *p.ViewMode) {
			return domain.Settings{}, fmt.Errorf(
				"%w: viewMode must be one of %v", domain.ErrValidation, ValidViewModes,
			)
		}
	}
	if p.Theme != nil {
		if !containsString(ValidThemes, *p.Theme) {
			return domain.Settings{}, fmt.Errorf(
				"%w: theme must be one of %v", domain.ErrValidation, ValidThemes,
			)
		}
	}

	var out domain.Settings
	err := s.Tx.WithTx(ctx, func(ctx context.Context) error {
		cur, err := s.Settings.Get(ctx)
		if err != nil {
			return err
		}
		if p.ViewMode != nil {
			cur.ViewMode = *p.ViewMode
		}
		if p.Theme != nil {
			cur.Theme = *p.Theme
		}
		written, err := s.Settings.Update(ctx, cur)
		if err != nil {
			return err
		}
		out = written
		return nil
	})
	return out, err
}

func containsString(xs []string, s string) bool {
	for _, x := range xs {
		if x == s {
			return true
		}
	}
	return false
}
