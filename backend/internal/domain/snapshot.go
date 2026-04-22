package domain

// Snapshot is the full server-side picture of user data, used by
// GET /api/state and PUT /api/state for export / import.
type Snapshot struct {
	Tasks    []Task   `json:"tasks"`
	Columns  []Column `json:"columns"`
	Statuses []Status `json:"statuses"`
	Settings Settings `json:"settings"`
}
