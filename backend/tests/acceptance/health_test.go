package acceptance

import (
	"encoding/json"
	"io"
	"net/http"
	"testing"

	"github.com/guillaumedore/vibe-todo/backend/tests/testutil"
)

// TestHealth is the canonical pattern every Phase 1 acceptance test copies:
// spin up a real server via testutil, hit a real HTTP endpoint, assert the
// response body.  No mocks, no shortcuts.
func TestHealth(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp, err := http.Get(ts.Server.URL + "/api/healthz")
	if err != nil {
		t.Fatalf("GET /api/healthz: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}

	var got map[string]string
	if err := json.Unmarshal(body, &got); err != nil {
		t.Fatalf("body not JSON: %v; raw=%s", err, string(body))
	}
	if got["status"] != "ok" {
		t.Errorf("body = %v, want {status: ok}", got)
	}
}
