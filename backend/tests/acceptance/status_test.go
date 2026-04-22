package acceptance

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"testing"

	"github.com/guillaumedore/vibe-todo/backend/tests/testutil"
)

type statusDTO struct {
	ID        string `json:"id"`
	Label     string `json:"label"`
	Color     string `json:"color"`
	IsDefault bool   `json:"isDefault"`
}

type columnDTO struct {
	ID      string   `json:"id"`
	Title   string   `json:"title"`
	Status  string   `json:"status"`
	TaskIDs []string `json:"taskIds"`
}

type createStatusResponse struct {
	Status statusDTO `json:"status"`
	Column columnDTO `json:"column"`
}

func getJSON(t *testing.T, url string, out any) *http.Response {
	t.Helper()
	resp, err := http.Get(url)
	if err != nil {
		t.Fatalf("GET %s: %v", url, err)
	}
	t.Cleanup(func() { resp.Body.Close() })
	if out != nil && resp.StatusCode < 300 {
		if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
			t.Fatalf("decode %s: %v", url, err)
		}
	}
	return resp
}

func doJSON(t *testing.T, method, url string, body any, out any) *http.Response {
	t.Helper()
	var r io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal: %v", err)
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
	t.Cleanup(func() { resp.Body.Close() })
	if out != nil && resp.StatusCode < 300 {
		if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
			t.Fatalf("decode %s: %v", url, err)
		}
	}
	return resp
}

func TestStatuses_InitialDefaults(t *testing.T) {
	ts := testutil.NewTestServer(t)

	var got []statusDTO
	resp := getJSON(t, ts.Server.URL+"/api/statuses", &got)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if len(got) != 4 {
		t.Fatalf("got %d statuses, want 4", len(got))
	}

	expectLabel := []string{"To Do", "In Progress", "Done", "Archived"}
	expectID := []string{"todo", "in-progress", "done", "archived"}
	expectColor := []string{"#94a3b8", "#fbbf24", "#4ade80", "#d1d5db"}
	for i, s := range got {
		if s.ID != expectID[i] {
			t.Errorf("[%d] id=%s want %s", i, s.ID, expectID[i])
		}
		if s.Label != expectLabel[i] {
			t.Errorf("[%d] label=%s want %s", i, s.Label, expectLabel[i])
		}
		if s.Color != expectColor[i] {
			t.Errorf("[%d] color=%s want %s", i, s.Color, expectColor[i])
		}
		if !s.IsDefault {
			t.Errorf("[%d] isDefault=false, want true", i)
		}
	}
}

func TestStatuses_CreateAppendsStatusAndColumn(t *testing.T) {
	ts := testutil.NewTestServer(t)

	var created createStatusResponse
	resp := doJSON(t, "POST", ts.Server.URL+"/api/statuses",
		map[string]string{"label": "Review", "color": "#abc123"}, &created)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("status = %d, want 201", resp.StatusCode)
	}
	if created.Status.ID == "" {
		t.Fatal("new status id is empty")
	}
	if created.Status.Label != "Review" || created.Status.Color != "#abc123" {
		t.Errorf("new status fields = %+v", created.Status)
	}
	if created.Status.IsDefault {
		t.Errorf("new status isDefault = true, want false")
	}
	if created.Column.Status != created.Status.ID {
		t.Errorf("column.status=%s want %s", created.Column.Status, created.Status.ID)
	}
	if created.Column.Title != "Review" {
		t.Errorf("column.title=%s want Review", created.Column.Title)
	}

	// Status is appended to the end of GET /api/statuses
	var statuses []statusDTO
	getJSON(t, ts.Server.URL+"/api/statuses", &statuses)
	if len(statuses) != 5 {
		t.Fatalf("got %d statuses, want 5", len(statuses))
	}
	if statuses[4].ID != created.Status.ID {
		t.Errorf("last status id=%s want %s", statuses[4].ID, created.Status.ID)
	}

	// Column is appended to the end of GET /api/columns
	var columns []columnDTO
	getJSON(t, ts.Server.URL+"/api/columns", &columns)
	if len(columns) != 4 {
		t.Fatalf("got %d columns, want 4", len(columns))
	}
	if columns[3].Status != created.Status.ID {
		t.Errorf("last column status=%s want %s", columns[3].Status, created.Status.ID)
	}
}

func TestStatuses_CreateValidation(t *testing.T) {
	ts := testutil.NewTestServer(t)

	cases := []map[string]string{
		{"color": "#abc123"},      // missing label
		{"label": "x"},            // missing color
		{"label": "", "color": ""},
	}
	for _, body := range cases {
		resp := doJSON(t, "POST", ts.Server.URL+"/api/statuses", body, nil)
		if resp.StatusCode != http.StatusBadRequest {
			t.Errorf("body=%v -> status=%d, want 400", body, resp.StatusCode)
		}
	}
}

func TestStatuses_UpdateLabelAndRenameColumn(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// Create a new status first
	var created createStatusResponse
	doJSON(t, "POST", ts.Server.URL+"/api/statuses",
		map[string]string{"label": "Review", "color": "#abc123"}, &created)

	var updated statusDTO
	resp := doJSON(t, "PATCH", ts.Server.URL+"/api/statuses/"+created.Status.ID,
		map[string]string{"label": "Reviewing"}, &updated)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status=%d, want 200", resp.StatusCode)
	}
	if updated.Label != "Reviewing" {
		t.Errorf("label=%s want Reviewing", updated.Label)
	}

	// Frontend renames the column title when the status label changes
	// (DEFAULT_COLUMNS are seeded from DEFAULT_STATUSES and new status
	// creation mirrors the label).  The backend mirrors this so the UI
	// stays consistent when it receives the column list.
	var columns []columnDTO
	getJSON(t, ts.Server.URL+"/api/columns", &columns)
	var found bool
	for _, c := range columns {
		if c.Status == created.Status.ID {
			found = true
			if c.Title != "Reviewing" {
				t.Errorf("column title=%s want Reviewing", c.Title)
			}
		}
	}
	if !found {
		t.Errorf("no column for status %s", created.Status.ID)
	}
}

func TestStatuses_DeleteDefaultConflict(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := doJSON(t, "DELETE", ts.Server.URL+"/api/statuses/todo", nil, nil)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("status=%d, want 409", resp.StatusCode)
	}
}

func TestStatuses_DeleteNonDefaultReassignsTasksAndRemovesColumn(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// Create a new status + column
	var created createStatusResponse
	doJSON(t, "POST", ts.Server.URL+"/api/statuses",
		map[string]string{"label": "Review", "color": "#abc123"}, &created)

	// Seed a task with that status directly via DB (Dev-2 owns the tasks API).
	_, err := ts.DB.Exec(`INSERT INTO tasks (id, title, description, status_id, priority, sort_order, created_at, updated_at)
		VALUES (?, ?, '', ?, 0, 0, '2024-01-01T00:00:00Z', '2024-01-01T00:00:00Z')`,
		"task-1", "T1", created.Status.ID)
	if err != nil {
		t.Fatalf("seed task: %v", err)
	}

	// Delete the non-default status
	resp := doJSON(t, "DELETE", ts.Server.URL+"/api/statuses/"+created.Status.ID, nil, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("status=%d, want 204", resp.StatusCode)
	}

	// Task is now at todo
	var taskStatus string
	if err := ts.DB.QueryRow("SELECT status_id FROM tasks WHERE id = ?", "task-1").Scan(&taskStatus); err != nil {
		t.Fatalf("scan: %v", err)
	}
	if taskStatus != "todo" {
		t.Errorf("task status=%s want todo", taskStatus)
	}

	// Column is gone
	var columns []columnDTO
	getJSON(t, ts.Server.URL+"/api/columns", &columns)
	for _, c := range columns {
		if c.Status == created.Status.ID {
			t.Errorf("column for deleted status still present")
		}
	}
}

func TestStatuses_ReorderUpdatesStatusesAndColumns(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// New permutation: in-progress, todo, done, archived
	newOrder := []string{"in-progress", "todo", "done", "archived"}

	var reordered []statusDTO
	resp := doJSON(t, "POST", ts.Server.URL+"/api/statuses/reorder",
		map[string]any{"ids": newOrder}, &reordered)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status=%d, want 200", resp.StatusCode)
	}
	if len(reordered) != 4 {
		t.Fatalf("len=%d want 4", len(reordered))
	}
	for i, id := range newOrder {
		if reordered[i].ID != id {
			t.Errorf("[%d] id=%s want %s", i, reordered[i].ID, id)
		}
	}

	// Columns follow (same status => same column).  Seeded columns exist only
	// for todo/in-progress/done so len(columns)==3 and their order must match.
	var columns []columnDTO
	getJSON(t, ts.Server.URL+"/api/columns", &columns)
	if len(columns) != 3 {
		t.Fatalf("columns len=%d want 3", len(columns))
	}
	wantColStatus := []string{"in-progress", "todo", "done"}
	for i, s := range wantColStatus {
		if columns[i].Status != s {
			t.Errorf("col[%d] status=%s want %s", i, columns[i].Status, s)
		}
	}
}

func TestStatuses_ReorderMissingOrExtraIDs(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// Missing one id
	resp := doJSON(t, "POST", ts.Server.URL+"/api/statuses/reorder",
		map[string]any{"ids": []string{"todo", "in-progress", "done"}}, nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("missing -> status=%d, want 400", resp.StatusCode)
	}

	// Extra/unknown id
	resp = doJSON(t, "POST", ts.Server.URL+"/api/statuses/reorder",
		map[string]any{"ids": []string{"todo", "in-progress", "done", "archived", "nope"}}, nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("extra -> status=%d, want 400", resp.StatusCode)
	}

	// Duplicates
	resp = doJSON(t, "POST", ts.Server.URL+"/api/statuses/reorder",
		map[string]any{"ids": []string{"todo", "todo", "done", "archived"}}, nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("dup -> status=%d, want 400", resp.StatusCode)
	}
}

func TestStatuses_DeleteAtomicity(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// Grab the initial count of each table to verify no partial changes on
	// a rejected (default) delete.
	type counts struct{ statuses, columns, tasks int }
	snap := func() counts {
		var c counts
		ts.DB.QueryRow("SELECT COUNT(*) FROM statuses").Scan(&c.statuses)
		ts.DB.QueryRow("SELECT COUNT(*) FROM columns").Scan(&c.columns)
		ts.DB.QueryRow("SELECT COUNT(*) FROM tasks").Scan(&c.tasks)
		return c
	}
	before := snap()

	resp := doJSON(t, "DELETE", ts.Server.URL+"/api/statuses/todo", nil, nil)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("status=%d, want 409", resp.StatusCode)
	}

	after := snap()
	if before != after {
		t.Errorf("db state changed on rejected delete: before=%+v after=%+v", before, after)
	}
}
