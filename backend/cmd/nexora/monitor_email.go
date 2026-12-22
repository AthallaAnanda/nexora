package main

import (
	"os"

	"nexora/internal/monitoring"
)

func monitorSMTPFromEnv() (*monitoring.SMTP, error) {
	return monitoring.NewSMTP(monitoring.SMTPConfig{
		Address: os.Getenv("NEXORA_SMTP_ADDR"), From: os.Getenv("NEXORA_SMTP_FROM"),
		Username: os.Getenv("NEXORA_SMTP_USER"), Password: os.Getenv("NEXORA_SMTP_PASSWORD"),
		PublicOrigin: os.Getenv("PUBLIC_ORIGIN"),
	})
}
