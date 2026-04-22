# Backend Augmentation — Detailed Plan

## Goal

Replace the current browser-localStorage persistence with a Go 1.26 backend serving a REST API backed by SQLite. Ship a **single binary** on a **single port** that embeds the Vite-built frontend and exposes `/api/*` endpoints. Preserve every existing feature and the current look-and-feel of the UI. Architecture: hexagonal (ports & adapters). Server is as stateless as possible — no caches, no sessions; each request round-trips to SQLite. Tests assert behavior (end-to-end through HTTP → service → DB), not implementation details. Writing order: tests first, then implementation (TDD/BDD).

---

## What exists today (reference)

**Frontend state shape** (persisted by Zustand `persist`):
- `tasks: Record<TaskId, Task>` — Task = `{ id, title, description, status, priority, dueDate, startDate, dependsOn[], sortOrder, createdAt, updatedAt }`
- `columns: BoardColumn[]` — ordered; column = `{ id, title, status, taskIds[] }`
- `statuses: StatusDefinition[]` — ordered; status = `{ id, label, color, isDefault }`
- `viewMode: 'list' | 'board' | 'timeline'`
- `theme: 'light' | 'dark' | 'ocean' | 'forest' | 'sunset'`

**Features to preserve**:
1. Task CRUD with all fields (incl. dependencies + cycle detection client-side).
2. Task sort order (list-view drag reorder).
3. Board: move task cross-column, reorder within column, column reorder, column creation/deletion linked to status lifecycle.
4. Statuses: CRUD (defaults can't be removed), reorder.
5. Settings: viewMode + theme.
6. JSON export / import (full snapshot).
7. URL sharing via `lz-string` — remains 100% client-side (server not involved).
8. Theming, all three views.

---

## High-level architecture

```
┌─────────────────────── vibe-todo (single binary) ─────────────────────┐
│                                                                       │
│   HTTP :8080                                                          │
│   ┌───────────────────────────────────────────────────────────────┐   │
│   │  router (adapters/http)                                       │   │
│   │    /api/*  →  handlers  →  services  →  ports ← repositories  │   │
│   │    /*      →  embed.FS (Vite dist) with SPA fallback          │   │
│   └───────────────────────────────────────────────────────────────┘   │
│                                    │                                  │
│                                    ▼                                  │
│                             SQLite (file)                             │
└───────────────────────────────────────────────────────────────────────┘
```

**Directory layout**:
```
backend/
  cmd/vibe-todo/main.go            # composition root
  internal/
    domain/                        # pure types + rules, no I/O
      task.go column.go status.go settings.go snapshot.go errors.go
      cycle.go                     # dependency cycle detection
    app/                           # use-case services (orchestration)
      task_service.go
      status_service.go
      column_service.go
      settings_service.go
      snapshot_service.go          # export/import
      ports.go                     # TaskRepo, StatusRepo, ColumnRepo, SettingsRepo, Tx
    config/                        # TOML config loader + defaults + precedence
      config.go config_test.go
    adapters/
      httpapi/                     # HTTP handlers + DTOs + router
        router.go
        task_handler.go status_handler.go column_handler.go
        settings_handler.go snapshot_handler.go health_handler.go
        dto.go errors.go middleware.go
      sqlite/                      # SQLite repository + migrations
        db.go tx.go
        task_repository.go status_repository.go
        column_repository.go settings_repository.go
        migrations/001_init.sql
        migrations.go              # embed + apply
      static/
        embed.go                   # //go:embed dist/*
        dist/                      # populated by `make build-frontend`
  tests/
    acceptance/                    # black-box HTTP-level tests
      state_test.go task_test.go board_test.go import_export_test.go
    testutil/
      server.go fixtures.go
  Makefile
  go.mod go.sum
```

**Hexagonal boundaries** — enforced by code review:
- `domain/` depends on nothing.
- `app/` depends on `domain/` and `app/ports.go` only. No HTTP, no SQL.
- `adapters/*` depends on `app/` and `domain/`. No adapter depends on another adapter.
- Repositories return domain objects, never SQL rows or DTOs.

---

## Frontend integration approach

**Preserve UI and UX by minimizing churn.** The Zustand store stays; we swap its persistence layer and its mutators.

1. On app mount: single `GET /api/state` → hydrate the store. A tiny loading state (spinner in existing app chrome) until hydration completes.
2. Each mutator in each slice wraps an `api.*` call. Semantics: **optimistic update** — mutate local state synchronously (as today), dispatch the API call, roll back and show a non-blocking error toast on failure. Users see the same snappy UX.
3. Remove the `persist` middleware from `src/store/index.ts`. Remove the `partialize`/`migrate` block. Keep slice internals.
4. Export / import continues through the `SettingsMenu`, but:
   - Export = `GET /api/state` → download JSON.
   - Import = upload file → `PUT /api/state` → re-hydrate store.
5. URL sharing (`lz-string`) unchanged — payloads come from the store, not the server.
6. Dev workflow: Vite dev server on `:5173` proxies `/api` to the Go server on `:8080` (via `vite.config.ts` `server.proxy`). Production: single Go binary.

**Files that change on the frontend**:
- `src/lib/api.ts` (new) — typed fetch wrappers.
- `src/lib/hydration.ts` (new) — loads `/api/state` and populates store at startup.
- `src/store/index.ts` — drop persist middleware.
- `src/store/*.ts` — wrap mutators with API calls + optimistic-update + rollback. (Shape of state unchanged.)
- `src/lib/exportImport.ts` — retarget to `/api/state`.
- `vite.config.ts` — add `/api` proxy for dev.
- `src/main.tsx` or `App.tsx` — suspense/loader gate during hydration.

---

## REST API

All bodies are JSON. All IDs are opaque strings (nanoid-compatible). Timestamps are RFC 3339 / ISO-8601.

### Snapshot
| Method | Path | Body | Response |
|---|---|---|---|
| GET  | `/api/state` | — | `{ tasks, columns, statuses, settings }` |
| PUT  | `/api/state` | full snapshot | `204` (replaces all data atomically) |

### Tasks
| Method | Path | Body | Response |
|---|---|---|---|
| GET    | `/api/tasks` | — | `Task[]` |
| POST   | `/api/tasks` | `{ title, description?, status?, priority?, dueDate?, startDate?, dependsOn? }` | `Task` |
| PATCH  | `/api/tasks/:id` | subset of fields | `Task` |
| DELETE | `/api/tasks/:id` | — | `204` (cascade-cleans `dependsOn` refs) |
| POST   | `/api/tasks/:id/reorder` | `{ sortOrder: number }` | `Task` |

### Statuses
| Method | Path | Body | Response |
|---|---|---|---|
| GET    | `/api/statuses` | — | `Status[]` |
| POST   | `/api/statuses` | `{ label, color }` | `{ status, column }` (auto-creates board column) |
| PATCH  | `/api/statuses/:id` | `{ label?, color? }` | `Status` |
| DELETE | `/api/statuses/:id` | — | `204` (tasks reassigned to `todo`; column removed) |
| POST   | `/api/statuses/reorder` | `{ ids: string[] }` | `Status[]` (also reorders columns to match) |

### Columns
| Method | Path | Body | Response |
|---|---|---|---|
| GET    | `/api/columns` | — | `Column[]` |
| POST   | `/api/columns/reorder` | `{ ids: string[] }` | `Column[]` (reorders statuses to match) |
| POST   | `/api/columns/:id/tasks/:taskId` | `{ index: number }` | `Column` (places task; updates task.status to match) |
| POST   | `/api/columns/:id/tasks/reorder` | `{ oldIndex, newIndex }` | `Column` |
| POST   | `/api/columns/sync` | — | `Column[]` (runs syncColumnsFromTasks equivalent) |

### Settings
| Method | Path | Body | Response |
|---|---|---|---|
| GET    | `/api/settings` | — | `{ viewMode, theme }` |
| PATCH  | `/api/settings` | partial | `{ viewMode, theme }` |

### Infra
| Method | Path | Purpose |
|---|---|---|
| GET    | `/api/healthz` | Liveness |

### Errors
Uniform error shape: `{ error: { code, message } }` with HTTP status. Codes: `validation_error`, `not_found`, `conflict` (e.g. cycle), `internal_error`. Validation at the handler boundary; domain invariants enforced in services.

---

## SQLite schema (`migrations/001_init.sql`)

```sql
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE statuses (
  id         TEXT PRIMARY KEY,
  label      TEXT NOT NULL,
  color      TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  position   INTEGER NOT NULL
);

CREATE TABLE columns (
  id        TEXT PRIMARY KEY,
  title     TEXT NOT NULL,
  status_id TEXT NOT NULL REFERENCES statuses(id),
  position  INTEGER NOT NULL
);

CREATE TABLE tasks (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status_id   TEXT NOT NULL REFERENCES statuses(id),
  priority    INTEGER NOT NULL DEFAULT 0,
  due_date    TEXT,
  start_date  TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE task_dependencies (
  task_id       TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  depends_on_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, depends_on_id)
);

CREATE TABLE column_tasks (
  column_id TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
  task_id   TEXT NOT NULL REFERENCES tasks(id)   ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  PRIMARY KEY (column_id, task_id)
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Seed defaults (matches DEFAULT_STATUSES in statusSlice.ts)
INSERT INTO statuses (id, label, color, is_default, position) VALUES
  ('todo',        'To Do',       '#94a3b8', 1, 0),
  ('in-progress', 'In Progress', '#fbbf24', 1, 1),
  ('done',        'Done',        '#4ade80', 1, 2),
  ('archived',    'Archived',    '#d1d5db', 1, 3);

INSERT INTO columns (id, title, status_id, position) VALUES
  ('col-todo',        'To Do',       'todo',        0),
  ('col-in-progress', 'In Progress', 'in-progress', 1),
  ('col-done',        'Done',        'done',        2);

INSERT INTO settings (key, value) VALUES
  ('viewMode', 'list'),
  ('theme',    'light');
```

**SQLite driver**: `modernc.org/sqlite` (pure Go, no CGO). Simplifies cross-compile and `go build`. On startup, if the DB path's parent directory or the DB file itself does not exist, the app creates them (directory with `0700`, file implicitly by the driver on first open) before running migrations.

**Transactions**: Every service method that writes runs in a single DB transaction. `app.Tx` is a narrow port; the SQLite adapter provides `WithTx(ctx, fn)`.

---

## Test strategy (behavior, not implementation)

### Acceptance tests (`backend/tests/acceptance/`)
Black-box over HTTP using `net/http/httptest.NewServer` against the real router wired to a fresh `:memory:` SQLite per test. These tests prove behavior users can observe. No mocks. Examples:
- `POST /api/tasks` → `GET /api/tasks/:id` returns same data.
- Creating a task that depends on itself → 409 cycle.
- Deleting a task that others depend on → it disappears from their `dependsOn`.
- Create status → column auto-appears in `GET /api/columns`.
- Delete non-default status → its tasks move to `todo`; its column vanishes.
- Reorder statuses → columns reorder to match.
- Move task across columns via `/api/columns/:id/tasks/:taskId` → task.status reflects target column.
- Export-then-import yields identical `GET /api/state`.

### Domain unit tests
Pure-logic tests co-located with `domain/` (e.g. `cycle_test.go`). Table-driven.

### Frontend
- Keep existing Vitest suites green.
- New: `src/lib/__tests__/api.test.ts` with `vi.fn()` fetch mocks asserts API client shapes outgoing requests correctly.
- Hydration test: mount `App` with mocked `fetch` → verify store populated.
- **No unit tests of slice internals changed** — their public behavior is tested by the existing store tests, which still drive the slices in isolation (no fetch).
- End-to-end smoke: after build, start the binary against a temp SQLite, load `http://localhost:8080` in a headless browser (manual QA pass — automation optional).

---

## Configuration

**Home folder**: `~/.vibe-todo/` holds everything (config + DB). Auto-created on first run.
**TOML config file**, default location: `~/.vibe-todo/config.toml`.
- Missing folder or file → created with defaults on first run (dir perms `0700`, file perms `0600`).
- Precedence (highest wins): CLI flags > environment variables > config file > built-in defaults.
- Parser: `github.com/pelletier/go-toml/v2` (maintained, fast, strict).
- Loaded in `internal/config/config.go`; `main.go` is the only place that reads it.

**Schema** (defaults shown):
```toml
[server]
addr = ":8080"            # listen address

[database]
# Default: ~/.vibe-todo/data.db
# Parent directory and file auto-created on first run if missing.
path = ""

[logging]
level = "info"            # debug | info | warn | error
format = "text"           # text | json
```

**Overrides**:
- CLI: `--config <path>`, `--addr`, `--db`
- Env: `VIBE_TODO_ADDR`, `VIBE_TODO_DB`, `VIBE_TODO_LOG_LEVEL`

**Acceptance tests** for config + bootstrap:
1. No `~/.vibe-todo/` folder → first run creates it and writes `config.toml` with defaults; values load as defaults.
2. Partial config file → missing keys fall back to defaults without error.
3. CLI flag overrides config file value.
4. Env var overrides config file, CLI overrides env.
5. Unknown top-level key in TOML → startup error with path + line.
6. No DB file → first run auto-creates parent dir (if needed) and initializes the DB via migrations; second run reuses the existing file.

---

## Build & run

**Makefile** targets:
- `make build-frontend` → `npm run build` then copies `dist/` to `backend/internal/adapters/static/dist/`
- `make build-backend`  → `go build -o bin/vibe-todo ./backend/cmd/vibe-todo`
- `make build`          → both
- `make run`            → `go run ./backend/cmd/vibe-todo` (requires `build-frontend` first in prod mode; dev uses Vite+proxy)
- `make test`           → `go test ./backend/... && npm test`
- `make dev-backend`    → live-reload backend on :8080
- `make dev-frontend`   → `npm run dev` on :5173 with proxy to :8080

**Runtime flags** (single binary):
- `--config` (default `~/.vibe-todo/config.toml`)
- `--addr` (overrides `[server].addr`)
- `--db` (overrides `[database].path`)

---

## Parallelizable work breakdown

### Phase 0 — Scaffolding (serial, blocks all of Phase 1)
**Owner: Dev-1 (Foundation)**
- Initialize `backend/go.mod` with Go 1.26 module.
- Create directory skeleton per the layout above.
- Write `domain/` pure types (Task, Column, Status, Settings, Snapshot, errors).
- Write `app/ports.go` interfaces (TaskRepo, StatusRepo, ColumnRepo, SettingsRepo, SnapshotRepo, Tx).
- Write `internal/config/config.go` (TOML via `pelletier/go-toml/v2`, defaults, flags+env precedence, auto-creates `~/.vibe-todo/` + `config.toml` on first run). Include acceptance tests listed in the Configuration section.
- Write SQLite `db.go` (open, ensure parent dir exists, set pragmas, WAL; auto-creates DB file if missing), `migrations.go` (embed + apply `001_init.sql`), and `001_init.sql`.
- Write minimal HTTP router with `/api/healthz` only.
- Wire `main.go`: load config, flags, DB open, migrations, router, graceful shutdown.
- Write a first acceptance test: `TestHealth` via `httptest.NewServer`.
- Set up `backend/internal/adapters/static/embed.go` with a placeholder file.
- Makefile skeleton with `build-backend`, `test-backend` targets.

**Exit criterion**: `go test ./backend/...` passes with the health test; `go build` produces a binary that serves `/api/healthz` and a placeholder `/`.

---

### Phase 1 — Parallel backend development (four tracks)

#### Track A — Tasks (Dev-2)
Tests first, in this order, all behavioral HTTP-level in `tests/acceptance/task_test.go`:
1. POST task with minimal body → returns Task with defaults matching frontend defaults.
2. GET `/api/tasks` lists them ordered by `sortOrder` then `createdAt`.
3. PATCH task fields individually (title/description/status/priority/dueDate/startDate/dependsOn).
4. DELETE task cascades out of other tasks' `dependsOn`.
5. POST reorder updates `sortOrder` only.
6. PATCH dependsOn that forms a cycle → 409.

Then implementation: `app.TaskService`, `adapters/sqlite/task_repository.go`, `adapters/httpapi/task_handler.go` + DTO mapping + validation.

#### Track B — Statuses + Columns (Dev-3)
Tests first in `tests/acceptance/board_test.go`:
1. GET statuses returns four defaults in insert order.
2. POST status creates status + auto-creates a column appended at the end.
3. DELETE default status → 409.
4. DELETE non-default status → its tasks reassigned to `todo`; its column removed.
5. POST `/api/statuses/reorder` reorders both statuses and columns in lockstep.
6. POST `/api/columns/reorder` reorders both columns and statuses in lockstep.
7. POST `/api/columns/:id/tasks/:taskId` moves the task, updates its status to the column's status, sets its position in that column.
8. POST `/api/columns/:id/tasks/reorder` reorders within a column.
9. POST `/api/columns/sync` removes stale task refs and appends unassigned tasks by status.

Then implementation: `app.StatusService`, `app.ColumnService`, two SQLite repositories, HTTP handlers. All writes run inside a single `Tx`.

#### Track C — Settings + Snapshot/Import-Export (Dev-4)
Tests first in `tests/acceptance/state_test.go` and `import_export_test.go`:
1. GET settings returns defaults.
2. PATCH settings with partial body.
3. PATCH settings rejects invalid enum values.
4. GET `/api/state` returns the whole picture.
5. PUT `/api/state` replaces data atomically; GET afterward matches round-trip.
6. Invalid snapshot body → 400 and data unchanged.

Then: `app.SettingsService`, `app.SnapshotService` (uses all four repositories inside one Tx for PUT), HTTP handlers.

#### Track D — Static embed + Build pipeline (Dev-6)
- Add `//go:embed all:dist` in `adapters/static/embed.go` with SPA fallback handler.
- `make build-frontend` writes Vite output into `backend/internal/adapters/static/dist/`.
- Full `make build` produces one self-contained binary.
- Add `vite.config.ts` `server.proxy['/api']` for dev.
- Test: compile the binary, curl `/api/healthz` and `/` (should serve index.html).

---

### Phase 2 — Frontend integration (serial, after Phase 1 merges)

**Owner: Dev-5 (Frontend)**

Tests first (Vitest):
1. `api.ts` unit tests for each endpoint (fetch mocked).
2. `hydration.ts` test — mocks `/api/state`, asserts store populated.
3. Store slice behavior tests updated to cover the optimistic-update + rollback path (fetch mocked).

Then implementation:
- Write `src/lib/api.ts` client.
- Write `src/lib/hydration.ts`.
- Drop `persist` middleware; add a small loader in `App.tsx`.
- Convert slice mutators to dispatch API calls post-state-change with rollback on failure.
- Rewire `exportImport.ts` to `/api/state`.
- Keep share codec untouched.

Exit criterion: existing Vitest suite passes; manual clickthrough of all three views still works against the running backend; data survives restarts.

---

### Phase 3 — QA + Review (parallel)

**QA-1 (Backend)**:
- Run `go test ./backend/...` + race flag.
- Manual curl scripts for happy and sad paths of each endpoint.
- Stress: 10k tasks smoke test; verify latencies reasonable; DB file size bounded.

**QA-2 (Frontend/E2E)**:
- `npm test`, `npm run lint`, `npm run build`.
- Start the single binary; load `http://localhost:8080`; exercise: create, edit, delete, reorder in list/board, drag across columns, reorder columns, add/remove statuses, switch views, switch themes, export, import, share URL. Verify reload preserves state.

**Reviewer-1 (Architecture)**:
- Verify `domain` has no non-stdlib imports.
- Verify `app` imports only `domain` + its own ports.
- Verify adapters never import each other.
- Verify every service write path uses a transaction.
- Verify no in-memory state on server beyond DB handle and router.

**Reviewer-2 (Quality)**:
- Check tests assert behavior, not implementation (no mocking of our own code from within acceptance tests).
- Check for dead code, dead helpers, premature abstractions.
- Check error paths: do handlers return the uniform error shape?
- Check that the frontend look-and-feel is unchanged (screenshot-diff manual).

---

### Phase 4 — Ship
- Merge `feature/go-backend-sqlite` → `main`.
- Update `README.md` with new dev/prod instructions.
- Tag.

---

## Explicit non-goals
- Authentication / multi-user. This remains a single-user local app.
- Live sync / WebSockets. Optimistic updates are sufficient.
- Server-side share URLs. Client-side `lz-string` continues.
- ORM. Hand-written SQL, compiled to simple `database/sql` queries.
