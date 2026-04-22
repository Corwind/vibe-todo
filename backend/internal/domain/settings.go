package domain

// Settings mirrors the frontend UI slice (viewMode + theme).
// Kept as strings to avoid duplicating enum validation in the domain; services
// are responsible for validating enum values at the boundary.
type Settings struct {
	ViewMode string `json:"viewMode"`
	Theme    string `json:"theme"`
}
