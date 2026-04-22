package acceptance

import (
	"net/http"
	"testing"

	"github.com/guillaumedore/vibe-todo/backend/tests/testutil"
)

func seedTask(t *testing.T, ts *testutil.TestServer, id, status string) {
	t.Helper()
	_, err := ts.DB.Exec(`INSERT INTO tasks (id, title, description, status_id, priority, sort_order, created_at, updated_at)
		VALUES (?, ?, '', ?, 0, 0, '2024-01-01T00:00:00Z', '2024-01-01T00:00:00Z')`,
		id, id, status)
	if err != nil {
		t.Fatalf("seed task %s: %v", id, err)
	}
}

func TestColumns_InitialSeed(t *testing.T) {
	ts := testutil.NewTestServer(t)

	var got []columnDTO
	resp := getJSON(t, ts.Server.URL+"/api/columns", &got)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status=%d, want 200", resp.StatusCode)
	}
	if len(got) != 3 {
		t.Fatalf("len=%d want 3", len(got))
	}
	wantID := []string{"col-todo", "col-in-progress", "col-done"}
	wantStatus := []string{"todo", "in-progress", "done"}
	for i, c := range got {
		if c.ID != wantID[i] {
			t.Errorf("[%d] id=%s want %s", i, c.ID, wantID[i])
		}
		if c.Status != wantStatus[i] {
			t.Errorf("[%d] status=%s want %s", i, c.Status, wantStatus[i])
		}
		if c.TaskIDs == nil {
			t.Errorf("[%d] taskIds is nil, want empty slice", i)
		}
	}
}

func TestColumns_ReorderUpdatesStatusesInLockstep(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// Reorder columns: col-done first, then col-todo, then col-in-progress
	newOrder := []string{"col-done", "col-todo", "col-in-progress"}
	var reordered []columnDTO
	resp := doJSON(t, "POST", ts.Server.URL+"/api/columns/reorder",
		map[string]any{"ids": newOrder}, &reordered)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status=%d, want 200", resp.StatusCode)
	}
	for i, id := range newOrder {
		if reordered[i].ID != id {
			t.Errorf("col[%d]=%s want %s", i, reordered[i].ID, id)
		}
	}

	// Statuses follow: done, todo, in-progress, then archived (no column)
	var statuses []statusDTO
	getJSON(t, ts.Server.URL+"/api/statuses", &statuses)
	wantStatusOrder := []string{"done", "todo", "in-progress", "archived"}
	if len(statuses) != len(wantStatusOrder) {
		t.Fatalf("statuses len=%d want %d", len(statuses), len(wantStatusOrder))
	}
	for i, id := range wantStatusOrder {
		if statuses[i].ID != id {
			t.Errorf("status[%d]=%s want %s", i, statuses[i].ID, id)
		}
	}
}

func TestColumns_MoveTaskToColumn(t *testing.T) {
	ts := testutil.NewTestServer(t)

	seedTask(t, ts, "task-1", "todo")
	seedTask(t, ts, "task-2", "in-progress")
	seedTask(t, ts, "task-3", "in-progress")

	// Sync so column_tasks has rows
	doJSON(t, "POST", ts.Server.URL+"/api/columns/sync", nil, nil)

	// Move task-1 to col-in-progress at index 1
	var updated columnDTO
	resp := doJSON(t, "POST", ts.Server.URL+"/api/columns/col-in-progress/tasks/task-1",
		map[string]any{"index": 1}, &updated)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status=%d, want 200", resp.StatusCode)
	}
	if len(updated.TaskIDs) != 3 {
		t.Fatalf("updated.taskIds len=%d want 3", len(updated.TaskIDs))
	}
	if updated.TaskIDs[1] != "task-1" {
		t.Errorf("taskIds[1]=%s want task-1", updated.TaskIDs[1])
	}

	// task-1 is gone from col-todo
	var columns []columnDTO
	getJSON(t, ts.Server.URL+"/api/columns", &columns)
	for _, c := range columns {
		if c.ID == "col-todo" {
			for _, tid := range c.TaskIDs {
				if tid == "task-1" {
					t.Errorf("task-1 still in col-todo")
				}
			}
		}
	}

	// task-1.status is now "in-progress"
	var status string
	if err := ts.DB.QueryRow("SELECT status_id FROM tasks WHERE id = ?", "task-1").Scan(&status); err != nil {
		t.Fatalf("scan: %v", err)
	}
	if status != "in-progress" {
		t.Errorf("task-1 status=%s want in-progress", status)
	}
}

func TestColumns_MoveTaskUnknownColumnOrTask(t *testing.T) {
	ts := testutil.NewTestServer(t)
	seedTask(t, ts, "task-1", "todo")

	resp := doJSON(t, "POST", ts.Server.URL+"/api/columns/col-nope/tasks/task-1",
		map[string]any{"index": 0}, nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("unknown column status=%d want 404", resp.StatusCode)
	}

	resp = doJSON(t, "POST", ts.Server.URL+"/api/columns/col-todo/tasks/task-nope",
		map[string]any{"index": 0}, nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("unknown task status=%d want 404", resp.StatusCode)
	}
}

func TestColumns_ReorderWithinColumn(t *testing.T) {
	ts := testutil.NewTestServer(t)
	for _, id := range []string{"a", "b", "c", "d"} {
		seedTask(t, ts, id, "todo")
	}
	doJSON(t, "POST", ts.Server.URL+"/api/columns/sync", nil, nil)

	// oldIndex 1 -> newIndex 3  (a,b,c,d -> a,c,d,b)
	var updated columnDTO
	resp := doJSON(t, "POST", ts.Server.URL+"/api/columns/col-todo/tasks/reorder",
		map[string]int{"oldIndex": 1, "newIndex": 3}, &updated)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status=%d, want 200", resp.StatusCode)
	}
	want := []string{"a", "c", "d", "b"}
	if len(updated.TaskIDs) != len(want) {
		t.Fatalf("len=%d want %d", len(updated.TaskIDs), len(want))
	}
	for i, id := range want {
		if updated.TaskIDs[i] != id {
			t.Errorf("[%d]=%s want %s", i, updated.TaskIDs[i], id)
		}
	}
}

func TestColumns_ReorderOutOfBounds(t *testing.T) {
	ts := testutil.NewTestServer(t)
	seedTask(t, ts, "a", "todo")
	seedTask(t, ts, "b", "todo")
	doJSON(t, "POST", ts.Server.URL+"/api/columns/sync", nil, nil)

	cases := []map[string]int{
		{"oldIndex": -1, "newIndex": 0},
		{"oldIndex": 0, "newIndex": 99},
		{"oldIndex": 5, "newIndex": 0},
	}
	for _, body := range cases {
		resp := doJSON(t, "POST", ts.Server.URL+"/api/columns/col-todo/tasks/reorder", body, nil)
		if resp.StatusCode != http.StatusBadRequest {
			t.Errorf("body=%v status=%d want 400", body, resp.StatusCode)
		}
	}
}

func TestColumns_SyncRemovesStaleAndAppendsUnassigned(t *testing.T) {
	ts := testutil.NewTestServer(t)
	seedTask(t, ts, "a", "todo")
	seedTask(t, ts, "b", "in-progress")

	// First sync: a -> col-todo, b -> col-in-progress
	var cols []columnDTO
	resp := doJSON(t, "POST", ts.Server.URL+"/api/columns/sync", nil, &cols)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status=%d want 200", resp.StatusCode)
	}

	// Move a's status to "done" directly; column still has stale ref.
	if _, err := ts.DB.Exec("UPDATE tasks SET status_id = 'done' WHERE id = 'a'"); err != nil {
		t.Fatalf("update: %v", err)
	}

	// Sync again: a should disappear from col-todo, appear in col-done.
	doJSON(t, "POST", ts.Server.URL+"/api/columns/sync", nil, &cols)
	byID := map[string]columnDTO{}
	for _, c := range cols {
		byID[c.ID] = c
	}
	if contains(byID["col-todo"].TaskIDs, "a") {
		t.Errorf("col-todo still has 'a'")
	}
	if !contains(byID["col-done"].TaskIDs, "a") {
		t.Errorf("col-done missing 'a'")
	}

	// Idempotent: running sync again produces the same result.
	var cols2 []columnDTO
	doJSON(t, "POST", ts.Server.URL+"/api/columns/sync", nil, &cols2)
	if len(cols2) != len(cols) {
		t.Fatalf("len diff after idempotent sync")
	}
	for i := range cols {
		if cols[i].ID != cols2[i].ID {
			t.Errorf("col order diff at %d", i)
		}
		if !equalStrings(cols[i].TaskIDs, cols2[i].TaskIDs) {
			t.Errorf("taskIds diff in %s", cols[i].ID)
		}
	}
}

func TestColumns_SyncRemovesDeletedTasks(t *testing.T) {
	ts := testutil.NewTestServer(t)
	seedTask(t, ts, "a", "todo")
	doJSON(t, "POST", ts.Server.URL+"/api/columns/sync", nil, nil)

	// Hard delete the task row
	if _, err := ts.DB.Exec("DELETE FROM tasks WHERE id = 'a'"); err != nil {
		t.Fatalf("delete: %v", err)
	}

	var cols []columnDTO
	doJSON(t, "POST", ts.Server.URL+"/api/columns/sync", nil, &cols)
	for _, c := range cols {
		if contains(c.TaskIDs, "a") {
			t.Errorf("col %s still has deleted task 'a'", c.ID)
		}
	}
}

func contains(xs []string, x string) bool {
	for _, v := range xs {
		if v == x {
			return true
		}
	}
	return false
}

func equalStrings(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}
