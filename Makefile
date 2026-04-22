# vibe-todo root Makefile.  The npm scripts defined in package.json remain the
# primary entrypoints for the frontend; these targets wrap the Go backend and
# a Phase 0 end-to-end smoke check.

BACKEND_DIR := backend
BIN_DIR     := bin
BIN         := $(BIN_DIR)/vibe-todo
STATIC_DIST := $(BACKEND_DIR)/internal/adapters/static/dist

.PHONY: build build-backend build-frontend test-backend tidy \
        dev-backend dev-frontend smoke-phase0 smoke-full

## Build the Go backend binary into ./bin/vibe-todo.
build-backend:
	@mkdir -p $(BIN_DIR)
	cd $(BACKEND_DIR) && go build -o ../$(BIN) ./cmd/vibe-todo

## Build the Vite frontend and publish it into the Go embed directory.
## Installs node dependencies only when node_modules is missing so repeated
## local builds stay fast.  Uses real file copies (not symlinks) because
## //go:embed refuses to follow symlinks.
build-frontend:
	@if [ ! -d node_modules ]; then \
	  echo "build-frontend: installing node dependencies"; \
	  npm ci; \
	else \
	  echo "build-frontend: node_modules present, skipping npm ci"; \
	fi
	npm run build
	@echo "build-frontend: syncing dist/ -> $(STATIC_DIST)"
	@mkdir -p $(STATIC_DIST)
	@# Wipe the target, preserving .gitkeep so the package keeps compiling.
	@find $(STATIC_DIST) -mindepth 1 ! -name .gitkeep -exec rm -rf {} +
	@cp -R dist/. $(STATIC_DIST)/

## Build the whole thing: frontend assets, then the Go binary.
build: build-frontend build-backend

## Run the Go test suite (domain, config, migrations, acceptance).
test-backend:
	cd $(BACKEND_DIR) && go test ./...

## Resolve Go module dependencies.
tidy:
	cd $(BACKEND_DIR) && go mod tidy

## Dev mode: run the Go backend on :8080.  Pair with `make dev-frontend` for
## a Vite dev server on :5173 that proxies /api to :8080 (see vite.config.ts).
dev-backend:
	cd $(BACKEND_DIR) && go run ./cmd/vibe-todo --addr :8080

## Dev mode: run Vite on :5173.  The /api proxy is configured in vite.config.ts.
dev-frontend:
	npm run dev

## End-to-end Phase 0 smoke test: with a pristine $HOME, the binary should
## create ~/.vibe-todo/{config.toml,data.db}, start HTTP, and 200 /api/healthz.
smoke-phase0: build-backend
	@set -eu; \
	TMPHOME=$$(mktemp -d); \
	PORT=18080; \
	trap 'kill $$PID 2>/dev/null || true; rm -rf $$TMPHOME' EXIT; \
	echo "smoke: HOME=$$TMPHOME addr=:$$PORT"; \
	HOME=$$TMPHOME ./$(BIN) --addr :$$PORT & \
	PID=$$!; \
	for i in 1 2 3 4 5 6 7 8 9 10; do \
	  sleep 0.3; \
	  if curl -sSf "http://127.0.0.1:$$PORT/api/healthz" > /tmp/vibe-smoke.out; then \
	    break; \
	  fi; \
	done; \
	echo "healthz: $$(cat /tmp/vibe-smoke.out)"; \
	test -f "$$TMPHOME/.vibe-todo/config.toml" || (echo "missing config.toml" && exit 1); \
	test -f "$$TMPHOME/.vibe-todo/data.db"     || (echo "missing data.db"     && exit 1); \
	grep -q '"status":"ok"' /tmp/vibe-smoke.out

## Full-stack smoke test for Phase 1D: build the complete binary (frontend +
## backend), start it with a pristine $HOME, and verify both /api/healthz and
## / (the embedded SPA) respond 200.
smoke-full: build
	@set -eu; \
	TMPHOME=$$(mktemp -d); \
	PORT=18081; \
	trap 'kill $$PID 2>/dev/null || true; rm -rf $$TMPHOME' EXIT; \
	echo "smoke-full: HOME=$$TMPHOME addr=:$$PORT"; \
	HOME=$$TMPHOME ./$(BIN) --addr :$$PORT & \
	PID=$$!; \
	for i in 1 2 3 4 5 6 7 8 9 10; do \
	  sleep 0.3; \
	  if curl -sSf "http://127.0.0.1:$$PORT/api/healthz" > /tmp/vibe-smoke-full-api.out; then \
	    break; \
	  fi; \
	done; \
	echo "healthz: $$(cat /tmp/vibe-smoke-full-api.out)"; \
	grep -q '"status":"ok"' /tmp/vibe-smoke-full-api.out; \
	ROOT_STATUS=$$(curl -sS -o /tmp/vibe-smoke-full-root.out -w '%{http_code}' "http://127.0.0.1:$$PORT/"); \
	echo "root: HTTP $$ROOT_STATUS ($$(wc -c < /tmp/vibe-smoke-full-root.out) bytes)"; \
	test "$$ROOT_STATUS" = "200" || (echo "GET / did not return 200" && exit 1)
