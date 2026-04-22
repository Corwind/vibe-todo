package domain

// Column mirrors the frontend BoardColumn shape exactly.
type Column struct {
	ID      string   `json:"id"`
	Title   string   `json:"title"`
	Status  string   `json:"status"`
	TaskIDs []string `json:"taskIds"`
}
