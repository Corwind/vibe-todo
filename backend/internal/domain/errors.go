package domain

import "errors"

// Domain-level sentinel errors. Adapters translate these to HTTP status codes
// and the uniform error shape defined in the API contract.
var (
	ErrNotFound   = errors.New("not found")
	ErrValidation = errors.New("validation error")
	ErrConflict   = errors.New("conflict")
)
