package acceptance

import (
	"encoding/json"
	"io"
	"net/http"
	"reflect"
	"strings"
	"testing"

	"github.com/guillaumedore/vibe-todo/backend/tests/testutil"
)

// snapshotTask mirrors the frontend Task shape. Pointer fields for nullable
// dates round-trip through JSON as null or a timestamp string.
type snapshotTask struct {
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

type snapshotColumn struct {
	ID      string   `json:"id"`
	Title   string   `json:"title"`
	Status  string   `json:"status"`
	TaskIDs []string `json:"taskIds"`
}

type snapshotStatus struct {
	ID        string `json:"id"`
	Label     string `json:"label"`
	Color     string `json:"color"`
	IsDefault bool   `json:"isDefault,omitempty"`
}

type snapshotSettings struct {
	ViewMode string `json:"viewMode"`
	Theme    string `json:"theme"`
}

// snapshotEnvelope is the shape of GET/PUT /api/state.
type snapshotEnvelope struct {
	Tasks    []snapshotTask   `json:"tasks"`
	Columns  []snapshotColumn `json:"columns"`
	Statuses []snapshotStatus `json:"statuses"`
	Settings snapshotSettings `json:"settings"`
	// Optional / ignored on write; emitted on read.
	Version    int    `json:"version,omitempty"`
	ExportedAt string `json:"exportedAt,omitempty"`
}

func getState(t *testing.T, url string) snapshotEnvelope {
	t.Helper()
	resp, err := http.Get(url + "/api/state")
	if err != nil {
		t.Fatalf("GET /api/state: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("GET status = %d, body=%s", resp.StatusCode, string(body))
	}
	var s snapshotEnvelope
	if err := json.NewDecoder(resp.Body).Decode(&s); err != nil {
		t.Fatalf("decode: %v", err)
	}
	return s
}

func putState(t *testing.T, url, body string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(http.MethodPut, url+"/api/state", strings.NewReader(body))
	if err != nil {
		t.Fatalf("build request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("PUT /api/state: %v", err)
	}
	return resp
}

func putStateJSON(t *testing.T, url string, v any) *http.Response {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return putState(t, url, string(b))
}

func TestSnapshot_FreshGet(t *testing.T) {
	ts := testutil.NewTestServer(t)
	s := getState(t, ts.Server.URL)

	if s.Tasks == nil {
		t.Errorf("tasks is nil, want empty array")
	}
	if len(s.Tasks) != 0 {
		t.Errorf("tasks len = %d, want 0", len(s.Tasks))
	}
	if len(s.Columns) != 3 {
		t.Errorf("columns len = %d, want 3", len(s.Columns))
	}
	if len(s.Statuses) != 4 {
		t.Errorf("statuses len = %d, want 4", len(s.Statuses))
	}
	if s.Settings.ViewMode != "list" || s.Settings.Theme != "light" {
		t.Errorf("settings = %+v, want {list, light}", s.Settings)
	}

	// Columns in the seeded order.
	wantColIDs := []string{"col-todo", "col-in-progress", "col-done"}
	for i, want := range wantColIDs {
		if s.Columns[i].ID != want {
			t.Errorf("columns[%d].id = %q, want %q", i, s.Columns[i].ID, want)
		}
	}

	// Statuses in the seeded order.
	wantStatusIDs := []string{"todo", "in-progress", "done", "archived"}
	for i, want := range wantStatusIDs {
		if s.Statuses[i].ID != want {
			t.Errorf("statuses[%d].id = %q, want %q", i, s.Statuses[i].ID, want)
		}
		if !s.Statuses[i].IsDefault {
			t.Errorf("statuses[%d].isDefault = false, want true", i)
		}
	}
}

func TestSnapshot_PutReplacesEverything(t *testing.T) {
	ts := testutil.NewTestServer(t)

	newState := snapshotEnvelope{
		Tasks: []snapshotTask{
			{
				ID:          "t1",
				Title:       "Task 1",
				Description: "desc",
				Status:      "todo",
				Priority:    2,
				DependsOn:   []string{},
				SortOrder:   0,
				CreatedAt:   "2026-04-22T10:00:00.000Z",
				UpdatedAt:   "2026-04-22T10:00:00.000Z",
			},
		},
		Columns: []snapshotColumn{
			{ID: "c-only", Title: "Only", Status: "todo", TaskIDs: []string{"t1"}},
		},
		Statuses: []snapshotStatus{
			{ID: "todo", Label: "To Do", Color: "#94a3b8", IsDefault: true},
		},
		Settings: snapshotSettings{ViewMode: "board", Theme: "ocean"},
	}

	resp := putStateJSON(t, ts.Server.URL, newState)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent && resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("PUT status = %d, body=%s", resp.StatusCode, string(body))
	}

	got := getState(t, ts.Server.URL)

	if len(got.Tasks) != 1 || got.Tasks[0].ID != "t1" {
		t.Errorf("tasks = %+v, want 1 task id=t1", got.Tasks)
	}
	if len(got.Columns) != 1 || got.Columns[0].ID != "c-only" {
		t.Errorf("columns = %+v, want 1 column id=c-only", got.Columns)
	}
	if len(got.Statuses) != 1 || got.Statuses[0].ID != "todo" {
		t.Errorf("statuses = %+v, want only {todo}", got.Statuses)
	}
	if got.Settings.ViewMode != "board" || got.Settings.Theme != "ocean" {
		t.Errorf("settings = %+v", got.Settings)
	}
}

func TestSnapshot_RoundTrip(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// Seed a non-trivial state via PUT.
	dueDate := "2026-05-01T00:00:00.000Z"
	initial := snapshotEnvelope{
		Tasks: []snapshotTask{
			{
				ID: "a", Title: "A", Description: "", Status: "todo", Priority: 1,
				DueDate: &dueDate, DependsOn: []string{}, SortOrder: 0,
				CreatedAt: "2026-04-22T10:00:00.000Z", UpdatedAt: "2026-04-22T10:00:00.000Z",
			},
			{
				ID: "b", Title: "B", Description: "", Status: "todo", Priority: 0,
				DependsOn: []string{"a"}, SortOrder: 1,
				CreatedAt: "2026-04-22T10:00:01.000Z", UpdatedAt: "2026-04-22T10:00:01.000Z",
			},
		},
		Columns: []snapshotColumn{
			{ID: "col-todo", Title: "To Do", Status: "todo", TaskIDs: []string{"a", "b"}},
		},
		Statuses: []snapshotStatus{
			{ID: "todo", Label: "To Do", Color: "#94a3b8", IsDefault: true},
		},
		Settings: snapshotSettings{ViewMode: "list", Theme: "light"},
	}

	resp := putStateJSON(t, ts.Server.URL, initial)
	resp.Body.Close()
	if resp.StatusCode >= 300 {
		t.Fatalf("PUT status = %d", resp.StatusCode)
	}

	first := getState(t, ts.Server.URL)

	// Now PUT the result back and GET again.
	resp2 := putStateJSON(t, ts.Server.URL, first)
	resp2.Body.Close()
	if resp2.StatusCode >= 300 {
		t.Fatalf("second PUT status = %d", resp2.StatusCode)
	}

	second := getState(t, ts.Server.URL)

	// Compare the interesting parts — ignore version / exportedAt which are
	// timestamps emitted on read and legitimately change.
	first.Version = 0
	first.ExportedAt = ""
	second.Version = 0
	second.ExportedAt = ""

	if !reflect.DeepEqual(first, second) {
		t.Errorf("round-trip mismatch:\nfirst=%+v\nsecond=%+v", first, second)
	}
}

func TestSnapshot_MalformedJSON(t *testing.T) {
	ts := testutil.NewTestServer(t)

	before := getState(t, ts.Server.URL)

	resp := putState(t, ts.Server.URL, `{"tasks": [`)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", resp.StatusCode)
	}
	assertErrorCode(t, resp, "validation_error")

	after := getState(t, ts.Server.URL)
	if !reflect.DeepEqual(stripTimestamps(before), stripTimestamps(after)) {
		t.Errorf("state changed after bad PUT")
	}
}

func TestSnapshot_RejectsUnknownStatusRef(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// Seed with a known state.
	before := snapshotEnvelope{
		Tasks: []snapshotTask{},
		Columns: []snapshotColumn{
			{ID: "col-todo", Title: "To Do", Status: "todo", TaskIDs: []string{}},
		},
		Statuses: []snapshotStatus{
			{ID: "todo", Label: "To Do", Color: "#94a3b8", IsDefault: true},
		},
		Settings: snapshotSettings{ViewMode: "list", Theme: "light"},
	}
	r := putStateJSON(t, ts.Server.URL, before)
	r.Body.Close()
	if r.StatusCode >= 300 {
		t.Fatalf("seed PUT status = %d", r.StatusCode)
	}
	known := getState(t, ts.Server.URL)

	bad := snapshotEnvelope{
		Tasks: []snapshotTask{
			{
				ID: "x", Title: "X", Description: "", Status: "nope",
				DependsOn: []string{}, SortOrder: 0,
				CreatedAt: "2026-04-22T10:00:00.000Z", UpdatedAt: "2026-04-22T10:00:00.000Z",
			},
		},
		Columns: before.Columns,
		Statuses: []snapshotStatus{
			{ID: "todo", Label: "To Do", Color: "#94a3b8", IsDefault: true},
		},
		Settings: before.Settings,
	}

	resp := putStateJSON(t, ts.Server.URL, bad)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("status = %d, want 400, body=%s", resp.StatusCode, string(body))
	}
	assertErrorCode(t, resp, "validation_error")

	after := getState(t, ts.Server.URL)
	if !reflect.DeepEqual(stripTimestamps(known), stripTimestamps(after)) {
		t.Errorf("state changed after bad PUT; before=%+v after=%+v", known, after)
	}
}

func TestSnapshot_RejectsCyclicDependency(t *testing.T) {
	ts := testutil.NewTestServer(t)

	before := getState(t, ts.Server.URL)

	bad := snapshotEnvelope{
		Tasks: []snapshotTask{
			{
				ID: "a", Title: "A", Description: "", Status: "todo",
				DependsOn: []string{"b"}, SortOrder: 0,
				CreatedAt: "2026-04-22T10:00:00.000Z", UpdatedAt: "2026-04-22T10:00:00.000Z",
			},
			{
				ID: "b", Title: "B", Description: "", Status: "todo",
				DependsOn: []string{"a"}, SortOrder: 1,
				CreatedAt: "2026-04-22T10:00:00.000Z", UpdatedAt: "2026-04-22T10:00:00.000Z",
			},
		},
		Columns: []snapshotColumn{
			{ID: "col-todo", Title: "To Do", Status: "todo", TaskIDs: []string{"a", "b"}},
		},
		Statuses: []snapshotStatus{
			{ID: "todo", Label: "To Do", Color: "#94a3b8", IsDefault: true},
		},
		Settings: snapshotSettings{ViewMode: "list", Theme: "light"},
	}

	resp := putStateJSON(t, ts.Server.URL, bad)
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusConflict {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("status = %d, want 409, body=%s", resp.StatusCode, string(body))
	}
	assertErrorCode(t, resp, "conflict")

	after := getState(t, ts.Server.URL)
	if !reflect.DeepEqual(stripTimestamps(before), stripTimestamps(after)) {
		t.Errorf("state changed after cyclic PUT")
	}
}

// stripTimestamps clears the optional version/exportedAt fields so structural
// comparisons are not thrown off by the server-emitted "now" timestamp.
func stripTimestamps(s snapshotEnvelope) snapshotEnvelope {
	s.Version = 0
	s.ExportedAt = ""
	return s
}
