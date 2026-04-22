package sqlite

import (
	"context"
	"database/sql"
	"fmt"
)

// txKey is the private context key used to thread an active *sql.Tx through
// to repository methods. Repositories use txFromContext to pick up the tx
// if one is active, falling back to the plain *sql.DB otherwise.
type txKey struct{}

// DBTX is the minimal subset of database/sql used by the SQLite
// repositories. Both *sql.DB and *sql.Tx satisfy it, which lets a repository
// run the same query inside or outside an explicit transaction.
type DBTX interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// TxRunner implements app.TxRunner over a *sql.DB. It starts a transaction,
// attaches it to the ctx, and commits or rolls back based on fn's return.
type TxRunner struct {
	DB *sql.DB
}

// NewTxRunner returns a TxRunner bound to db.
func NewTxRunner(db *sql.DB) *TxRunner { return &TxRunner{DB: db} }

// WithTx runs fn inside a single sql transaction. fn should execute queries
// via repositories that honour the context (using DBTXFromContext). If fn
// returns an error the tx is rolled back and the error bubbles up unchanged,
// which lets services return domain sentinels (ErrValidation, ErrConflict, ...)
// for transport by the HTTP layer.
func (r *TxRunner) WithTx(ctx context.Context, fn func(ctx context.Context) error) error {
	tx, err := r.DB.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("sqlite: begin tx: %w", err)
	}

	ctx = context.WithValue(ctx, txKey{}, tx)

	if err := fn(ctx); err != nil {
		_ = tx.Rollback()
		return err
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("sqlite: commit: %w", err)
	}
	return nil
}

// DBTXFromContext returns the *sql.Tx if one is active on ctx, else db.
// Repositories call this at the top of each method so they transparently
// participate in an outer transaction when one exists.
func DBTXFromContext(ctx context.Context, db *sql.DB) DBTX {
	if tx, ok := ctx.Value(txKey{}).(*sql.Tx); ok && tx != nil {
		return tx
	}
	return db
}
