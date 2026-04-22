// Package static exposes the embedded Vite build output.
//
// Phase 1D:
//   - //go:embed all:dist  pulls the Vite production bundle into the binary.
//   - Handler() serves real files from dist/ as-is (correct Content-Type via
//     http.FileServer / mime.TypeByExtension) and falls back to index.html
//     for any path that is neither a real file nor under /api — that is what
//     makes react-router reloads work.
//   - Assets under /assets/ get immutable year-long caching (Vite hashes
//     filenames so the URL is a perfect content key); index.html gets
//     Cache-Control: no-cache because it references the hashed bundles.
//
// The /api/* pass-through is handled by the router: static.Handler() is only
// reached for paths the API mux does not claim.
package static

import (
	"bytes"
	"embed"
	"io/fs"
	"net/http"
	"path"
	"strings"
	"time"
)

//go:embed all:dist
var distFS embed.FS

// DistAssets lists the filenames present under dist/assets/ in the embedded
// FS. Exposed for tests that need to discover content-hashed Vite output
// without hardcoding filenames that change on every build.
func DistAssets() ([]string, error) {
	entries, err := fs.ReadDir(distFS, "dist/assets")
	if err != nil {
		return nil, err
	}
	names := make([]string, 0, len(entries))
	for _, e := range entries {
		if !e.IsDir() {
			names = append(names, e.Name())
		}
	}
	return names, nil
}

// Handler returns the http.Handler that serves the embedded SPA.
//
// Contract:
//   - GET /                         -> dist/index.html, Cache-Control: no-cache
//   - GET /<real file in dist>      -> that file, correct Content-Type
//   - GET /assets/<x>               -> file served + Cache-Control: immutable
//   - GET /<anything else non-api>  -> dist/index.html (SPA fallback)
//   - Non-GET/HEAD                  -> 405
//
// The handler panics at startup if the embedded FS is malformed; that is a
// build-time bug the tests catch before shipping.
func Handler() http.Handler {
	sub, err := fs.Sub(distFS, "dist")
	if err != nil {
		panic("static: fs.Sub(dist): " + err.Error())
	}

	indexBytes, err := fs.ReadFile(sub, "index.html")
	if err != nil {
		panic("static: read dist/index.html: " + err.Error())
	}

	// modTime is frozen at process start.  The embedded FS has no real
	// mtimes; using a stable value keeps http.ServeContent's conditional
	// logic deterministic without leaking build timestamps.
	modTime := time.Now().UTC()

	fileServer := http.FileServer(http.FS(sub))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Normalise: treat empty/"/" as index.html directly so we can
		// attach no-cache headers without tripping FileServer's
		// directory-redirect to "./".
		upath := r.URL.Path
		if upath == "" || upath == "/" {
			writeIndex(w, r, indexBytes, modTime)
			return
		}

		// Clean "//foo" style paths; reject traversal.  path.Clean
		// collapses "." and ".." safely relative to "/".
		clean := path.Clean(upath)
		if !strings.HasPrefix(clean, "/") {
			clean = "/" + clean
		}

		// Resolve against the embedded FS.  fs paths are rootless, so
		// strip the leading slash.  Directory entries fall through to
		// the SPA fallback (we do not expose directory listings).
		fsPath := strings.TrimPrefix(clean, "/")
		if fsPath == "" {
			writeIndex(w, r, indexBytes, modTime)
			return
		}

		info, statErr := fs.Stat(sub, fsPath)
		if statErr != nil || info.IsDir() {
			// SPA fallback: serve index.html so client-side routes
			// survive a hard reload.
			writeIndex(w, r, indexBytes, modTime)
			return
		}

		// Real asset.  Vite output under /assets/ is content-hashed,
		// so we can safely serve it with an immutable far-future TTL.
		if strings.HasPrefix(clean, "/assets/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		}

		// Delegate to http.FileServer for Content-Type sniffing and
		// range support.  Rewriting URL.Path ensures the server sees
		// the cleaned path even when the inbound URL had quirks.
		r2 := r.Clone(r.Context())
		r2.URL.Path = clean
		fileServer.ServeHTTP(w, r2)
	})
}

// writeIndex serves the embedded index.html with no-cache headers.  We use
// http.ServeContent so conditional-request semantics (If-Modified-Since,
// Range) keep working — the browser still benefits from 304s while the
// no-cache directive forces revalidation on every navigation.
func writeIndex(w http.ResponseWriter, r *http.Request, body []byte, modTime time.Time) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	http.ServeContent(w, r, "index.html", modTime, bytes.NewReader(body))
}
