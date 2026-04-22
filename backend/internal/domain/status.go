package domain

// Status mirrors the frontend StatusDefinition.
// IsDefault is a pointer to preserve the "optional / omitempty" semantics used on
// the frontend: only true for seeded statuses; nil/false otherwise.
type Status struct {
	ID        string `json:"id"`
	Label     string `json:"label"`
	Color     string `json:"color"`
	IsDefault bool   `json:"isDefault,omitempty"`
}
