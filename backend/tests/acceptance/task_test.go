package acceptance

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/guillaumedore/vibe-todo/backend/tests/testutil"
)

// -------- helpers ---------------------------------------------------------

type taskJSON struct {
	ID          string   `json:"id"`
	Title       string   `json:"title"`
	Description string   `json:"description"`
	Status      string   `json:"status"`
	Priority    int      `json:"priority"`
	DueDate     *string  `json:"dueDate"`
	StartDate   *string  `json:"startDate"`
	DependsOn   []string `json:"dependsOn"`
	SortOrder   int      `json:"sortOrder"`
	CreatedAt   string   `json:"createdAt"`
	UpdatedAt   string   `json:"updatedAt"`
}

type apiErr struct {
	Error struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

// taskReq issues a JSON HTTP request without consuming the body, so callers
// can inspect status and decode at their own pace.  Named distinctly from the
// sibling test helpers (doJSON / getJSON) to avoid package-level collisions.
func taskReq(t *testing.T, method, url string, body any) *http.Response {
	t.Helper()
	var r io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal body: %v", err)
		}
		r = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, url, r)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, url, err)
	}
	return resp
}

func decodeTaskJSON(t *testing.T, resp *http.Response, v any) {
	t.Helper()
	defer resp.Body.Close()
	if err := json.NewDecoder(resp.Body).Decode(v); err != nil {
		t.Fatalf("decode: %v", err)
	}
}

func decodeTaskErr(t *testing.T, resp *http.Response) apiErr {
	t.Helper()
	var e apiErr
	decodeTaskJSON(t, resp, &e)
	return e
}

func readTaskRaw(t *testing.T, resp *http.Response) string {
	t.Helper()
	defer resp.Body.Close()
	b, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	return string(b)
}

func createTask(t *testing.T, baseURL string, body map[string]any) taskJSON {
	t.Helper()
	resp := taskReq(t, http.MethodPost, baseURL+"/api/tasks", body)
	if resp.StatusCode != http.StatusCreated {
		raw := readTaskRaw(t, resp)
		t.Fatalf("create: status = %d, body = %s", resp.StatusCode, raw)
	}
	var tk taskJSON
	decodeTaskJSON(t, resp, &tk)
	return tk
}

// -------- tests -----------------------------------------------------------

func TestCreateTask_MinimalBody_ReturnsDefaults(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := taskReq(t,http.MethodPost, ts.Server.URL+"/api/tasks", map[string]any{
		"title": "buy milk",
	})
	if resp.StatusCode != http.StatusCreated {
		raw := readTaskRaw(t, resp)
		t.Fatalf("status = %d, want 201, body=%s", resp.StatusCode, raw)
	}
	var got taskJSON
	decodeTaskJSON(t, resp,&got)

	if got.ID == "" {
		t.Error("id is empty")
	}
	if got.Title != "buy milk" {
		t.Errorf("title = %q, want %q", got.Title, "buy milk")
	}
	if got.Description != "" {
		t.Errorf("description = %q, want empty", got.Description)
	}
	if got.Status != "todo" {
		t.Errorf("status = %q, want todo", got.Status)
	}
	if got.Priority != 0 {
		t.Errorf("priority = %d, want 0", got.Priority)
	}
	if got.DueDate != nil {
		t.Errorf("dueDate = %v, want nil", *got.DueDate)
	}
	if got.StartDate != nil {
		t.Errorf("startDate = %v, want nil", *got.StartDate)
	}
	if got.DependsOn == nil {
		t.Error("dependsOn is nil, want empty slice")
	}
	if len(got.DependsOn) != 0 {
		t.Errorf("dependsOn = %v, want []", got.DependsOn)
	}
	if got.SortOrder < 0 {
		t.Errorf("sortOrder = %d, want >= 0", got.SortOrder)
	}
	if got.CreatedAt == "" || got.UpdatedAt == "" {
		t.Errorf("timestamps empty: created=%q updated=%q", got.CreatedAt, got.UpdatedAt)
	}
}

func TestCreateTask_MissingOrEmptyTitle_Returns400(t *testing.T) {
	ts := testutil.NewTestServer(t)

	cases := []map[string]any{
		{},
		{"title": ""},
		{"title": "   "},
	}
	for i, body := range cases {
		t.Run(fmt.Sprintf("case_%d", i), func(t *testing.T) {
			resp := taskReq(t,http.MethodPost, ts.Server.URL+"/api/tasks", body)
			if resp.StatusCode != http.StatusBadRequest {
				raw := readTaskRaw(t, resp)
				t.Fatalf("status = %d, want 400, body=%s", resp.StatusCode, raw)
			}
			e := decodeTaskErr(t, resp)
			if e.Error.Code != "validation_error" {
				t.Errorf("code = %q, want validation_error", e.Error.Code)
			}
		})
	}
}

// TestCreateTask_ValidationMessage_NoSentinelSuffix guards the QA-1 finding:
// error payloads must not leak the ": validation error" fmt.Errorf wrap into
// the user-visible message.
func TestCreateTask_ValidationMessage_NoSentinelSuffix(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := taskReq(t, http.MethodPost, ts.Server.URL+"/api/tasks", map[string]any{
		"title": "",
	})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", resp.StatusCode)
	}
	e := decodeTaskErr(t, resp)
	if e.Error.Code != "validation_error" {
		t.Errorf("code = %q, want validation_error", e.Error.Code)
	}
	if strings.HasSuffix(e.Error.Message, ": validation error") {
		t.Errorf("message %q still has %q suffix", e.Error.Message, ": validation error")
	}
	if e.Error.Message == "" {
		t.Errorf("message should still be non-empty after suffix strip")
	}
}

func TestCreateTask_AllOptionalFields_Persisted(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// Create a dependency target first.
	dep := createTask(t, ts.Server.URL, map[string]any{"title": "dep"})

	due := "2026-05-01"
	start := "2026-04-20"
	resp := taskReq(t,http.MethodPost, ts.Server.URL+"/api/tasks", map[string]any{
		"title":       "full",
		"description": "desc",
		"status":      "in-progress",
		"priority":    3,
		"dueDate":     due,
		"startDate":   start,
		"dependsOn":   []string{dep.ID},
	})
	if resp.StatusCode != http.StatusCreated {
		raw := readTaskRaw(t, resp)
		t.Fatalf("status = %d, body = %s", resp.StatusCode, raw)
	}
	var got taskJSON
	decodeTaskJSON(t, resp,&got)

	if got.Description != "desc" {
		t.Errorf("description = %q", got.Description)
	}
	if got.Status != "in-progress" {
		t.Errorf("status = %q", got.Status)
	}
	if got.Priority != 3 {
		t.Errorf("priority = %d", got.Priority)
	}
	if got.DueDate == nil || *got.DueDate != due {
		t.Errorf("dueDate = %v, want %q", got.DueDate, due)
	}
	if got.StartDate == nil || *got.StartDate != start {
		t.Errorf("startDate = %v, want %q", got.StartDate, start)
	}
	if len(got.DependsOn) != 1 || got.DependsOn[0] != dep.ID {
		t.Errorf("dependsOn = %v, want [%s]", got.DependsOn, dep.ID)
	}

	// Re-fetch to ensure it persisted.
	resp2 := taskReq(t,http.MethodGet, ts.Server.URL+"/api/tasks/"+got.ID, nil)
	if resp2.StatusCode != http.StatusOK {
		t.Fatalf("GET status = %d", resp2.StatusCode)
	}
	var got2 taskJSON
	decodeTaskJSON(t, resp2, &got2)
	if got2.Priority != 3 || got2.Status != "in-progress" || len(got2.DependsOn) != 1 {
		t.Errorf("round-trip mismatch: %+v", got2)
	}
}

func TestCreateTask_InvalidPriority_Returns400(t *testing.T) {
	ts := testutil.NewTestServer(t)

	for _, p := range []int{-1, 5, 100} {
		resp := taskReq(t,http.MethodPost, ts.Server.URL+"/api/tasks", map[string]any{
			"title":    "x",
			"priority": p,
		})
		if resp.StatusCode != http.StatusBadRequest {
			raw := readTaskRaw(t, resp)
			t.Fatalf("priority=%d: status = %d, want 400, body=%s", p, resp.StatusCode, raw)
		}
		e := decodeTaskErr(t, resp)
		if e.Error.Code != "validation_error" {
			t.Errorf("priority=%d: code = %q", p, e.Error.Code)
		}
	}
}

func TestCreateTask_UnknownStatus_Returns400(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := taskReq(t,http.MethodPost, ts.Server.URL+"/api/tasks", map[string]any{
		"title":  "x",
		"status": "nonexistent",
	})
	if resp.StatusCode != http.StatusBadRequest {
		raw := readTaskRaw(t, resp)
		t.Fatalf("status = %d, want 400, body=%s", resp.StatusCode, raw)
	}
	e := decodeTaskErr(t, resp)
	if e.Error.Code != "validation_error" {
		t.Errorf("code = %q, want validation_error", e.Error.Code)
	}
}

func TestListTasks_EmptyReturnsArrayNotNull(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := taskReq(t,http.MethodGet, ts.Server.URL+"/api/tasks", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d", resp.StatusCode)
	}
	raw := readTaskRaw(t, resp)
	if strings.TrimSpace(raw) != "[]" {
		t.Errorf("body = %q, want %q", raw, "[]")
	}
}

func TestListTasks_OrderedBySortOrderThenCreatedAt(t *testing.T) {
	ts := testutil.NewTestServer(t)

	a := createTask(t, ts.Server.URL, map[string]any{"title": "a"})
	b := createTask(t, ts.Server.URL, map[string]any{"title": "b"})
	c := createTask(t, ts.Server.URL, map[string]any{"title": "c"})

	// Move 'a' to a larger sortOrder; list should then be b, c, a.
	resp := taskReq(t,http.MethodPost, ts.Server.URL+"/api/tasks/"+a.ID+"/reorder",
		map[string]any{"sortOrder": 999})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("reorder: %d", resp.StatusCode)
	}
	resp.Body.Close()

	resp = taskReq(t,http.MethodGet, ts.Server.URL+"/api/tasks", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list: %d", resp.StatusCode)
	}
	var list []taskJSON
	decodeTaskJSON(t, resp,&list)
	if len(list) != 3 {
		t.Fatalf("len = %d, want 3: %+v", len(list), list)
	}
	wantOrder := []string{b.ID, c.ID, a.ID}
	for i, id := range wantOrder {
		if list[i].ID != id {
			t.Errorf("idx %d = %s, want %s (full: %v)", i, list[i].ID, id, list)
		}
	}
}

func TestGetTask_UnknownID_Returns404(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := taskReq(t,http.MethodGet, ts.Server.URL+"/api/tasks/does-not-exist", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("status = %d", resp.StatusCode)
	}
	e := decodeTaskErr(t, resp)
	if e.Error.Code != "not_found" {
		t.Errorf("code = %q", e.Error.Code)
	}
}

func TestPatchTask_PartialUpdate_LeavesOtherFieldsUntouched(t *testing.T) {
	ts := testutil.NewTestServer(t)

	orig := createTask(t, ts.Server.URL, map[string]any{
		"title":       "original",
		"description": "keep me",
		"priority":    2,
	})

	// Sleep-free timestamp monotonicity: patch and check updatedAt advances.
	resp := taskReq(t,http.MethodPatch, ts.Server.URL+"/api/tasks/"+orig.ID,
		map[string]any{"title": "renamed"})
	if resp.StatusCode != http.StatusOK {
		raw := readTaskRaw(t, resp)
		t.Fatalf("status = %d, body=%s", resp.StatusCode, raw)
	}
	var got taskJSON
	decodeTaskJSON(t, resp,&got)

	if got.Title != "renamed" {
		t.Errorf("title = %q", got.Title)
	}
	if got.Description != "keep me" {
		t.Errorf("description = %q, want preserved", got.Description)
	}
	if got.Priority != 2 {
		t.Errorf("priority = %d, want 2", got.Priority)
	}
	if got.UpdatedAt < orig.UpdatedAt {
		t.Errorf("updatedAt = %q < %q", got.UpdatedAt, orig.UpdatedAt)
	}
	if got.CreatedAt != orig.CreatedAt {
		t.Errorf("createdAt changed: %q -> %q", orig.CreatedAt, got.CreatedAt)
	}
}

func TestPatchTask_UnknownDependsOn_Returns400(t *testing.T) {
	ts := testutil.NewTestServer(t)

	tk := createTask(t, ts.Server.URL, map[string]any{"title": "t"})

	resp := taskReq(t,http.MethodPatch, ts.Server.URL+"/api/tasks/"+tk.ID,
		map[string]any{"dependsOn": []string{"ghost"}})
	if resp.StatusCode != http.StatusBadRequest {
		raw := readTaskRaw(t, resp)
		t.Fatalf("status = %d, body=%s", resp.StatusCode, raw)
	}
	e := decodeTaskErr(t, resp)
	if e.Error.Code != "validation_error" {
		t.Errorf("code = %q", e.Error.Code)
	}
}

func TestDeleteTask_CascadesFromDependsOn(t *testing.T) {
	ts := testutil.NewTestServer(t)

	a := createTask(t, ts.Server.URL, map[string]any{"title": "a"})
	b := createTask(t, ts.Server.URL, map[string]any{
		"title":     "b",
		"dependsOn": []string{a.ID},
	})

	resp := taskReq(t,http.MethodDelete, ts.Server.URL+"/api/tasks/"+a.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		raw := readTaskRaw(t, resp)
		t.Fatalf("delete status = %d, body=%s", resp.StatusCode, raw)
	}
	resp.Body.Close()

	// Subsequent GET is 404.
	resp = taskReq(t,http.MethodGet, ts.Server.URL+"/api/tasks/"+a.ID, nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("after delete, GET = %d, want 404", resp.StatusCode)
	}
	resp.Body.Close()

	// b no longer depends on a.
	resp = taskReq(t,http.MethodGet, ts.Server.URL+"/api/tasks/"+b.ID, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET b: %d", resp.StatusCode)
	}
	var got taskJSON
	decodeTaskJSON(t, resp,&got)
	if len(got.DependsOn) != 0 {
		t.Errorf("b.dependsOn = %v, want []", got.DependsOn)
	}
}

func TestReorderTask_UpdatesOnlySortOrder(t *testing.T) {
	ts := testutil.NewTestServer(t)

	orig := createTask(t, ts.Server.URL, map[string]any{
		"title":       "t",
		"description": "keep",
		"priority":    2,
	})

	resp := taskReq(t,http.MethodPost, ts.Server.URL+"/api/tasks/"+orig.ID+"/reorder",
		map[string]any{"sortOrder": 42})
	if resp.StatusCode != http.StatusOK {
		raw := readTaskRaw(t, resp)
		t.Fatalf("status = %d, body=%s", resp.StatusCode, raw)
	}
	var got taskJSON
	decodeTaskJSON(t, resp,&got)

	if got.SortOrder != 42 {
		t.Errorf("sortOrder = %d, want 42", got.SortOrder)
	}
	if got.Title != orig.Title || got.Description != orig.Description || got.Priority != orig.Priority {
		t.Errorf("non-sortOrder fields changed: %+v vs %+v", got, orig)
	}
	if got.UpdatedAt < orig.UpdatedAt {
		t.Errorf("updatedAt went backwards: %q < %q", got.UpdatedAt, orig.UpdatedAt)
	}
	if got.CreatedAt != orig.CreatedAt {
		t.Errorf("createdAt changed")
	}
}

func TestCreateTask_TwoRapidPOSTs_DistinctIDsAndIncreasingSortOrder(t *testing.T) {
	ts := testutil.NewTestServer(t)

	a := createTask(t, ts.Server.URL, map[string]any{"title": "a"})
	b := createTask(t, ts.Server.URL, map[string]any{"title": "b"})

	if a.ID == b.ID {
		t.Errorf("ids collided: %q", a.ID)
	}
	if !(b.SortOrder > a.SortOrder) {
		t.Errorf("sortOrder did not strictly increase: a=%d b=%d", a.SortOrder, b.SortOrder)
	}
}

func TestCreateTask_InvalidDependsOn_NoPartialInsert(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// Before: list is empty.
	resp := taskReq(t,http.MethodGet, ts.Server.URL+"/api/tasks", nil)
	if strings.TrimSpace(readTaskRaw(t, resp)) != "[]" {
		t.Fatal("precondition: task list should be empty")
	}

	// Attempt create with unknown dependsOn — must fail.
	resp = taskReq(t,http.MethodPost, ts.Server.URL+"/api/tasks", map[string]any{
		"title":     "x",
		"dependsOn": []string{"ghost"},
	})
	if resp.StatusCode != http.StatusBadRequest {
		raw := readTaskRaw(t, resp)
		t.Fatalf("status = %d, want 400, body=%s", resp.StatusCode, raw)
	}
	resp.Body.Close()

	// After: list is STILL empty — no partial row.
	resp = taskReq(t,http.MethodGet, ts.Server.URL+"/api/tasks", nil)
	body := strings.TrimSpace(readTaskRaw(t, resp))
	if body != "[]" {
		t.Errorf("list after failed create = %q, want []", body)
	}
}
