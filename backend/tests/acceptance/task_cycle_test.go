package acceptance

import (
	"net/http"
	"testing"

	"github.com/guillaumedore/vibe-todo/backend/tests/testutil"
)

func TestPatchTask_SelfDependency_Returns409(t *testing.T) {
	ts := testutil.NewTestServer(t)

	tk := createTask(t, ts.Server.URL, map[string]any{"title": "solo"})

	resp := taskReq(t, http.MethodPatch, ts.Server.URL+"/api/tasks/"+tk.ID,
		map[string]any{"dependsOn": []string{tk.ID}})
	if resp.StatusCode != http.StatusConflict {
		raw := readTaskRaw(t, resp)
		t.Fatalf("status = %d, want 409, body=%s", resp.StatusCode, raw)
	}
	e := decodeTaskErr(t, resp)
	if e.Error.Code != "conflict" {
		t.Errorf("code = %q, want conflict", e.Error.Code)
	}
}

func TestPatchTask_IndirectCycle_Returns409(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// Build: A -> B (A depends on B), B -> C.
	c := createTask(t, ts.Server.URL, map[string]any{"title": "c"})
	b := createTask(t, ts.Server.URL, map[string]any{
		"title":     "b",
		"dependsOn": []string{c.ID},
	})
	a := createTask(t, ts.Server.URL, map[string]any{
		"title":     "a",
		"dependsOn": []string{b.ID},
	})

	// Now patch C to depend on A — this closes a 3-cycle: C->A->B->C.
	resp := taskReq(t, http.MethodPatch, ts.Server.URL+"/api/tasks/"+c.ID,
		map[string]any{"dependsOn": []string{a.ID}})
	if resp.StatusCode != http.StatusConflict {
		raw := readTaskRaw(t, resp)
		t.Fatalf("status = %d, want 409, body=%s", resp.StatusCode, raw)
	}
	e := decodeTaskErr(t, resp)
	if e.Error.Code != "conflict" {
		t.Errorf("code = %q, want conflict", e.Error.Code)
	}

	// C's dependsOn should still be empty (the patch was rejected atomically).
	resp = taskReq(t, http.MethodGet, ts.Server.URL+"/api/tasks/"+c.ID, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET c: %d", resp.StatusCode)
	}
	var got taskJSON
	decodeTaskJSON(t, resp, &got)
	if len(got.DependsOn) != 0 {
		t.Errorf("c.dependsOn after rejected patch = %v, want []", got.DependsOn)
	}
}
