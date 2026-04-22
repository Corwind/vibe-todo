// Static serving tests for Phase 1D.
//
// These tests drive the SPA-fallback behavior documented in BACKEND_PLAN.md
// Phase 1D: /api/* passes through to the API, any real file inside dist/ is
// served as-is with correct Content-Type and Cache-Control, and every other
// path falls back to dist/index.html so client-side routing survives reloads.
//
// Written TDD-style before the embed.go rewrite: running them against the
// Phase 0 stub must fail until Handler() is extended.
package static_test

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/guillaumedore/vibe-todo/backend/internal/adapters/httpapi"
	"github.com/guillaumedore/vibe-todo/backend/internal/adapters/static"
)

// Tests assert content-shape (HTML doctype, non-empty asset body) rather than
// a placeholder marker so they pass against both the committed placeholder
// dist/ and a freshly-built Vite dist/ that overwrote it.

// newServer spins up the full router (API + static) so tests exercise the
// real wiring used in production.  The API-only acceptance harness lives in
// tests/testutil; here we need both halves.
func newServer(t *testing.T) *httptest.Server {
	t.Helper()
	handler := httpapi.NewRouter(httpapi.Deps{
		Static: static.Handler(),
	})
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	return srv
}

func mustGet(t *testing.T, url string) (*http.Response, string) {
	t.Helper()
	resp, err := http.Get(url)
	if err != nil {
		t.Fatalf("GET %s: %v", url, err)
	}
	t.Cleanup(func() { _ = resp.Body.Close() })
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read %s body: %v", url, err)
	}
	return resp, string(body)
}

// 1. API healthz still works once the catch-all SPA handler is mounted.
func TestAPIHealthzStillWorks(t *testing.T) {
	srv := newServer(t)
	resp, body := mustGet(t, srv.URL+"/api/healthz")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d (body=%q), want 200", resp.StatusCode, body)
	}
	if !strings.Contains(body, `"status":"ok"`) {
		t.Fatalf("body = %q, want contains status:ok", body)
	}
}

// 2. Root serves the embedded index.html as HTML.
func TestRootServesIndexHTML(t *testing.T) {
	srv := newServer(t)
	resp, body := mustGet(t, srv.URL+"/")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	ct := resp.Header.Get("Content-Type")
	if !strings.HasPrefix(ct, "text/html") {
		t.Fatalf("Content-Type = %q, want text/html...", ct)
	}
	if !looksLikeHTML(body) {
		t.Fatalf("body does not look like HTML; body=%q", body)
	}
}

// 3. Unknown non-API path falls back to index.html so react-router routes
// like /share survive a hard reload.
func TestSPAFallbackServesIndexHTML(t *testing.T) {
	srv := newServer(t)
	resp, body := mustGet(t, srv.URL+"/nope/nope")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	ct := resp.Header.Get("Content-Type")
	if !strings.HasPrefix(ct, "text/html") {
		t.Fatalf("Content-Type = %q, want text/html...", ct)
	}
	if !looksLikeHTML(body) {
		t.Fatalf("body does not look like HTML; body=%q", body)
	}
}

// 4. Unknown /api/* path returns the API 404, not the SPA HTML.  Otherwise
// XHR callers would receive HTML and be unable to distinguish real errors.
func TestUnknownAPIPathReturnsAPI404(t *testing.T) {
	srv := newServer(t)
	resp, body := mustGet(t, srv.URL+"/api/does-not-exist")
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", resp.StatusCode)
	}
	if looksLikeHTML(body) {
		t.Fatalf("unknown /api/* served HTML; body=%q", body)
	}
	// Must not be served as text/html — the API contract is JSON or at
	// worst text/plain from net/http's default NotFound.
	ct := resp.Header.Get("Content-Type")
	if strings.HasPrefix(ct, "text/html") {
		t.Fatalf("Content-Type = %q, want non-HTML for API 404", ct)
	}
}

// looksLikeHTML accepts either an explicit doctype or a <html> tag so the
// assertion works whether dist/index.html is the committed placeholder or a
// freshly-built Vite output (both start with <!doctype html>).
func looksLikeHTML(body string) bool {
	lower := strings.ToLower(strings.TrimSpace(body))
	return strings.HasPrefix(lower, "<!doctype html") || strings.HasPrefix(lower, "<html")
}

// 5. Real asset in dist/assets/ is served with a JavaScript Content-Type.
// discoverJSAsset picks whatever .js file currently lives in dist/assets/ so
// the test works against both the committed placeholder and real Vite output
// (which has content-hashed filenames like index-Cmg8aEZu.js).
func TestAssetServesWithJavaScriptContentType(t *testing.T) {
	srv := newServer(t)
	asset := discoverJSAsset(t)
	resp, body := mustGet(t, srv.URL+asset)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d (body=%q), want 200", resp.StatusCode, body)
	}
	ct := resp.Header.Get("Content-Type")
	if !(strings.HasPrefix(ct, "application/javascript") || strings.HasPrefix(ct, "text/javascript")) {
		t.Fatalf("Content-Type = %q, want application/javascript or text/javascript", ct)
	}
	if body == "" {
		t.Fatalf("asset body is empty")
	}
}

// 6. Assets get long-lived immutable caching (Vite hashes filenames so the
// content is effectively pinned by its URL).
func TestAssetHasImmutableCacheControl(t *testing.T) {
	srv := newServer(t)
	asset := discoverJSAsset(t)
	resp, _ := mustGet(t, srv.URL+asset)
	got := resp.Header.Get("Cache-Control")
	want := "public, max-age=31536000, immutable"
	if got != want {
		t.Fatalf("Cache-Control = %q, want %q", got, want)
	}
}

// discoverJSAsset returns the URL path of some .js file under dist/assets/.
// Fails the test (not the suite) if none is found — dist must always contain
// at least one asset, whether placeholder or built.
func discoverJSAsset(t *testing.T) string {
	t.Helper()
	entries, err := static.DistAssets()
	if err != nil {
		t.Fatalf("list dist/assets: %v", err)
	}
	for _, name := range entries {
		if strings.HasSuffix(name, ".js") {
			return "/assets/" + name
		}
	}
	t.Fatalf("no .js file found under dist/assets/; entries=%v", entries)
	return ""
}

// 7. index.html must NOT be cached — it is the entry point that references
// the hashed bundles; stale index = stale app shell.
func TestIndexHTMLIsNoCache(t *testing.T) {
	srv := newServer(t)
	resp, _ := mustGet(t, srv.URL+"/")
	got := resp.Header.Get("Cache-Control")
	if got != "no-cache" {
		t.Fatalf("Cache-Control = %q, want no-cache", got)
	}
}
