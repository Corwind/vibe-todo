package acceptance

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/guillaumedore/vibe-todo/backend/tests/testutil"
)

// settingsBody is the shape of GET/PATCH /api/settings.
type settingsBody struct {
	ViewMode string `json:"viewMode"`
	Theme    string `json:"theme"`
}

func getSettings(t *testing.T, url string) settingsBody {
	t.Helper()
	resp, err := http.Get(url + "/api/settings")
	if err != nil {
		t.Fatalf("GET /api/settings: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("GET status = %d, body=%s", resp.StatusCode, string(body))
	}
	var s settingsBody
	if err := json.NewDecoder(resp.Body).Decode(&s); err != nil {
		t.Fatalf("decode: %v", err)
	}
	return s
}

func patchSettings(t *testing.T, url, body string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(http.MethodPatch, url+"/api/settings", strings.NewReader(body))
	if err != nil {
		t.Fatalf("build request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("PATCH /api/settings: %v", err)
	}
	return resp
}

func TestSettings_GetDefaults(t *testing.T) {
	ts := testutil.NewTestServer(t)
	got := getSettings(t, ts.Server.URL)
	if got.ViewMode != "list" || got.Theme != "light" {
		t.Errorf("defaults = %+v, want {list, light}", got)
	}
}

func TestSettings_PatchViewMode(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := patchSettings(t, ts.Server.URL, `{"viewMode":"board"}`)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("PATCH status = %d, body=%s", resp.StatusCode, string(body))
	}

	got := getSettings(t, ts.Server.URL)
	if got.ViewMode != "board" {
		t.Errorf("viewMode = %q, want board", got.ViewMode)
	}
	if got.Theme != "light" {
		t.Errorf("theme = %q, want light (unchanged)", got.Theme)
	}
}

func TestSettings_PatchBoth(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := patchSettings(t, ts.Server.URL, `{"theme":"ocean","viewMode":"timeline"}`)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("PATCH status = %d, body=%s", resp.StatusCode, string(body))
	}

	got := getSettings(t, ts.Server.URL)
	if got.ViewMode != "timeline" || got.Theme != "ocean" {
		t.Errorf("got = %+v, want {timeline, ocean}", got)
	}
}

func TestSettings_RejectsInvalidViewMode(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := patchSettings(t, ts.Server.URL, `{"viewMode":"grid"}`)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("status = %d, want 400, body=%s", resp.StatusCode, string(body))
	}
	assertErrorCode(t, resp, "validation_error")

	// Unchanged.
	got := getSettings(t, ts.Server.URL)
	if got.ViewMode != "list" {
		t.Errorf("viewMode changed after rejected patch: %q", got.ViewMode)
	}
}

func TestSettings_RejectsInvalidTheme(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := patchSettings(t, ts.Server.URL, `{"theme":"neon"}`)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", resp.StatusCode)
	}
	assertErrorCode(t, resp, "validation_error")
}

func TestSettings_EmptyPatchIsNoOp(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := patchSettings(t, ts.Server.URL, `{}`)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("status = %d, want 200, body=%s", resp.StatusCode, string(body))
	}

	got := getSettings(t, ts.Server.URL)
	if got.ViewMode != "list" || got.Theme != "light" {
		t.Errorf("empty patch changed settings: %+v", got)
	}
}

func TestSettings_RejectsUnknownKey(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := patchSettings(t, ts.Server.URL, `{"viewMode":"board","bogus":"x"}`)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("status = %d, want 400, body=%s", resp.StatusCode, string(body))
	}
	assertErrorCode(t, resp, "validation_error")

	got := getSettings(t, ts.Server.URL)
	if got.ViewMode != "list" {
		t.Errorf("viewMode changed after rejected patch: %q", got.ViewMode)
	}
}

// assertErrorCode reads the response body, JSON-decodes it as the uniform
// error shape, and fails the test if the code doesn't match.
func assertErrorCode(t *testing.T, resp *http.Response, wantCode string) {
	t.Helper()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	// Rewind the body so later reads (if any) still work.
	resp.Body = io.NopCloser(bytes.NewReader(body))

	var env struct {
		Error struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &env); err != nil {
		t.Fatalf("body not uniform error shape: %v; raw=%s", err, string(body))
	}
	if env.Error.Code != wantCode {
		t.Errorf("error.code = %q, want %q; body=%s", env.Error.Code, wantCode, string(body))
	}
}
