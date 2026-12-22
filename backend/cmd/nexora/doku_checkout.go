package main

import (
	"os"

	"nexora/internal/billing/doku"
)

func dokuSandboxFromEnv() (*doku.Client, error) {
	return doku.NewSandbox(os.Getenv("DOKU_SANDBOX_CLIENT_ID"), os.Getenv("DOKU_SANDBOX_SECRET"), os.Getenv("PUBLIC_ORIGIN"))
}
