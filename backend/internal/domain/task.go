package domain

// Task mirrors the frontend Task shape exactly.
// Timestamps are ISO-8601 strings to match the frontend without format conversion.
// dueDate / startDate are nullable; represented as *string so JSON encodes as null when absent.
type Task struct {
	ID          string   `json:"id"`
	Title       string   `json:"title"`
	Description string   `json:"description"`
	Status      string   `json:"status"`
	Priority    int      `json:"priority"` // 0..4
	DueDate     *string  `json:"dueDate"`
	StartDate   *string  `json:"startDate"`
	DependsOn   []string `json:"dependsOn"`
	SortOrder   int      `json:"sortOrder"`
	CreatedAt   string   `json:"createdAt"`
	UpdatedAt   string   `json:"updatedAt"`
}
