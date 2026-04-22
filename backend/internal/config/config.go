// Package config loads the vibe-todo runtime configuration.
//
// Precedence (highest wins): CLI flags > environment variables > config file >
// built-in defaults.  On first run the home folder (~/.vibe-todo, 0700) and
// config file (config.toml, 0600) are created with defaults.
//
// To keep tests hermetic, Load never reads os.Environ or os.UserHomeDir
// directly: callers pass HomeDir + Env.  main.go wires those from the OS.
package config

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/pelletier/go-toml/v2"
)

// Config is the fully-resolved runtime configuration.
type Config struct {
	Server   ServerConfig   `toml:"server"`
	Database DatabaseConfig `toml:"database"`
	Logging  LoggingConfig  `toml:"logging"`
}

type ServerConfig struct {
	Addr string `toml:"addr"`
}

type DatabaseConfig struct {
	// Path is the sqlite file path.  Default: $HOME/.vibe-todo/data.db
	// (expanded inside Load, never at parse time).
	Path string `toml:"path"`
}

type LoggingConfig struct {
	Level  string `toml:"level"`  // debug | info | warn | error
	Format string `toml:"format"` // text | json
}

// Flags carries CLI overrides.  Nil pointer = flag was not set.
// Using pointers (not "" sentinel) lets callers distinguish "unset" from
// "explicitly set to empty".
type Flags struct {
	Addr   *string
	DBPath *string
}

// Options configures Load.  HomeDir is required (tests pass t.TempDir();
// main.go passes os.UserHomeDir).  ConfigPath overrides the default
// $HOME/.vibe-todo/config.toml.
type Options struct {
	HomeDir    string
	ConfigPath string
	Env        map[string]string
	Flags      Flags
}

const (
	envAddr     = "VIBE_TODO_ADDR"
	envDB       = "VIBE_TODO_DB"
	envLogLevel = "VIBE_TODO_LOG_LEVEL"

	dirName  = ".vibe-todo"
	fileName = "config.toml"
	dbName   = "data.db"
)

func defaults(homeDir string) Config {
	return Config{
		Server:   ServerConfig{Addr: ":8080"},
		Database: DatabaseConfig{Path: filepath.Join(homeDir, dirName, dbName)},
		Logging:  LoggingConfig{Level: "info", Format: "text"},
	}
}

// defaultConfigBytes is the content written when the config file is created
// on first run.  It documents the schema and leaves database.path empty so
// the loader expands it to $HOME/.vibe-todo/data.db dynamically (portable
// across machines that share the file).
const defaultConfigBytes = `# vibe-todo configuration.
# CLI flags override env vars; env vars override values here; missing values
# fall back to built-in defaults.

[server]
addr = ":8080"

[database]
# Leave empty to use $HOME/.vibe-todo/data.db.
path = ""

[logging]
level = "info"   # debug | info | warn | error
format = "text"  # text | json
`

// Load resolves the final Config according to the documented precedence.
// On first run it ensures ~/.vibe-todo/ and config.toml exist.
func Load(opts Options) (Config, error) {
	if opts.HomeDir == "" {
		return Config{}, fmt.Errorf("config: HomeDir is required")
	}

	cfgPath := opts.ConfigPath
	bootstrapped := false
	if cfgPath == "" {
		dir := filepath.Join(opts.HomeDir, dirName)
		cfgPath = filepath.Join(dir, fileName)
		if _, err := os.Stat(cfgPath); os.IsNotExist(err) {
			if err := os.MkdirAll(dir, 0o700); err != nil {
				return Config{}, fmt.Errorf("config: create %s: %w", dir, err)
			}
			if err := os.WriteFile(cfgPath, []byte(defaultConfigBytes), 0o600); err != nil {
				return Config{}, fmt.Errorf("config: write %s: %w", cfgPath, err)
			}
			bootstrapped = true
		} else if err != nil {
			return Config{}, fmt.Errorf("config: stat %s: %w", cfgPath, err)
		}
	}

	cfg := defaults(opts.HomeDir)

	if !bootstrapped {
		// Read the file + strictly decode into a temp struct so unknown keys
		// surface as errors with file + line.
		raw, err := os.ReadFile(cfgPath)
		if err != nil {
			return Config{}, fmt.Errorf("config: read %s: %w", cfgPath, err)
		}
		var fileCfg Config
		dec := toml.NewDecoder(bytes.NewReader(raw))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&fileCfg); err != nil {
			var decErr *toml.DecodeError
			if errors.As(err, &decErr) {
				row, col := decErr.Position()
				return Config{}, fmt.Errorf("config %s:%d:%d: %w", cfgPath, row, col, err)
			}
			return Config{}, fmt.Errorf("config: %s: %w", cfgPath, err)
		}
		// Merge non-empty fields from file onto defaults.  Empty strings mean
		// "not set in the file" — we keep the default.
		if fileCfg.Server.Addr != "" {
			cfg.Server.Addr = fileCfg.Server.Addr
		}
		if fileCfg.Database.Path != "" {
			cfg.Database.Path = expandHome(fileCfg.Database.Path, opts.HomeDir)
		}
		if fileCfg.Logging.Level != "" {
			cfg.Logging.Level = fileCfg.Logging.Level
		}
		if fileCfg.Logging.Format != "" {
			cfg.Logging.Format = fileCfg.Logging.Format
		}
	}

	// Env overrides file.
	if v, ok := opts.Env[envAddr]; ok && v != "" {
		cfg.Server.Addr = v
	}
	if v, ok := opts.Env[envDB]; ok && v != "" {
		cfg.Database.Path = expandHome(v, opts.HomeDir)
	}
	if v, ok := opts.Env[envLogLevel]; ok && v != "" {
		cfg.Logging.Level = v
	}

	// CLI flags override env.
	if opts.Flags.Addr != nil && *opts.Flags.Addr != "" {
		cfg.Server.Addr = *opts.Flags.Addr
	}
	if opts.Flags.DBPath != nil && *opts.Flags.DBPath != "" {
		cfg.Database.Path = expandHome(*opts.Flags.DBPath, opts.HomeDir)
	}

	return cfg, nil
}

// expandHome expands a leading "~" using the provided homeDir.  We do NOT
// call os.UserHomeDir here: Load gets the home dir from its caller so tests
// remain hermetic.
func expandHome(path, homeDir string) string {
	if path == "~" {
		return homeDir
	}
	if len(path) > 1 && path[0] == '~' && (path[1] == '/' || path[1] == filepath.Separator) {
		return filepath.Join(homeDir, path[2:])
	}
	return path
}
