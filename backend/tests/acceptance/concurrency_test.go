package acceptance

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sync"
	"testing"

	"github.com/guillaumedore/vibe-todo/backend/tests/testutil"
)

// TestConcurrentTaskCreates_NoSQLITE_BUSY reproduces the QA flake: firing a
// large batch of parallel POST /api/tasks must succeed for every request,
// yield distinct ids, and leave GET /api/tasks in agreement with the count.
// Previously 1-2 requests per 50 would surface 500 "database is locked
// (SQLITE_BUSY)". With busy_timeout set + writes serialised at the pool
// level we expect zero 5xx and a full task count.
func TestConcurrentTaskCreates_NoSQLITE_BUSY(t *testing.T) {
	ts := testutil.NewTestServer(t)

	const n = 100

	var wg sync.WaitGroup
	wg.Add(n)

	statuses := make([]int, n)
	bodies := make([]string, n)
	ids := make([]string, n)

	for i := 0; i < n; i++ {
		go func(i int) {
			defer wg.Done()
			body, _ := json.Marshal(map[string]any{
				"title": fmt.Sprintf("t%03d", i),
			})
			req, err := http.NewRequest(http.MethodPost, ts.Server.URL+"/api/tasks", bytes.NewReader(body))
			if err != nil {
				statuses[i] = -1
				bodies[i] = err.Error()
				return
			}
			req.Header.Set("Content-Type", "application/json")
			resp, err := http.DefaultClient.Do(req)
			if err != nil {
				statuses[i] = -1
				bodies[i] = err.Error()
				return
			}
			defer resp.Body.Close()
			statuses[i] = resp.StatusCode
			raw, _ := io.ReadAll(resp.Body)
			bodies[i] = string(raw)
			if resp.StatusCode == http.StatusCreated {
				var tk struct {
					ID string `json:"id"`
				}
				if err := json.Unmarshal(raw, &tk); err == nil {
					ids[i] = tk.ID
				}
			}
		}(i)
	}
	wg.Wait()

	seen := map[string]struct{}{}
	for i := 0; i < n; i++ {
		if statuses[i] != http.StatusCreated {
			t.Errorf("request %d: status=%d body=%s", i, statuses[i], bodies[i])
			continue
		}
		if ids[i] == "" {
			t.Errorf("request %d: empty id", i)
			continue
		}
		if _, dup := seen[ids[i]]; dup {
			t.Errorf("request %d: duplicate id %q", i, ids[i])
		}
		seen[ids[i]] = struct{}{}
	}

	// GET /api/tasks returns all n tasks.
	resp, err := http.Get(ts.Server.URL + "/api/tasks")
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	defer resp.Body.Close()
	var list []map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list) != n {
		t.Errorf("list len = %d, want %d", len(list), n)
	}
}
