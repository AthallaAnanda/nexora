package monitoring

import (
	"bufio"
	"context"
	"fmt"
	"net"
	"net/textproto"
	"strings"
	"testing"
	"time"
)

func TestSMTPLoopbackAcceptanceAndAmbiguity(t *testing.T) {
	for _, scenario := range []struct {
		name   string
		reply  string
		result emailOutcome
	}{
		{"accepted", "250 accepted", emailSent},
		{"ambiguous", "", emailUnknown},
		{"deferred", "451 try again", emailTemporary},
	} {
		t.Run(scenario.name, func(t *testing.T) {
			listener, err := net.Listen("tcp", "127.0.0.1:0")
			if err != nil {
				t.Fatal(err)
			}
			defer listener.Close()
			result := make(chan error, 1)
			go func() { result <- serveTestMail(listener, scenario.reply) }()
			mailer, err := NewSMTP(SMTPConfig{Address: listener.Addr().String(), From: "sender@example.test", PublicOrigin: "http://localhost:5173"})
			if err != nil {
				t.Fatal(err)
			}
			authorizations := 0
			actual := mailer.Send(t.Context(), "recipient@example.test", []byte("Subject: Fixture\r\n\r\nDevelopment mail.\r\n"),
				func(context.Context) (bool, error) {
					authorizations++
					return true, nil
				})
			if err := <-result; err != nil {
				t.Fatal(err)
			}
			if actual != scenario.result || authorizations != 2 {
				t.Fatalf("outcome: %d, authorization count: %d", actual, authorizations)
			}
		})
	}
}

func serveTestMail(listener net.Listener, finalReply string) error {
	conn, err := listener.Accept()
	if err != nil {
		return err
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
	reader := textproto.NewReader(bufio.NewReader(conn))
	respond := func(line string) error { _, err := fmt.Fprint(conn, line+"\r\n"); return err }
	if err := respond("220 localhost"); err != nil {
		return err
	}
	for _, step := range []struct{ command, reply string }{
		{"EHLO ", "250 localhost"}, {"MAIL FROM:", "250 Sender OK"}, {"RCPT TO:", "250 Recipient OK"}, {"DATA", "354 Enter data"},
	} {
		line, err := reader.ReadLine()
		if err != nil || !strings.HasPrefix(line, step.command) {
			return fmt.Errorf("expected %s, got %q (%v)", step.command, line, err)
		}
		if err := respond(step.reply); err != nil {
			return err
		}
	}
	message, err := reader.ReadDotBytes()
	if err != nil || !strings.Contains(string(message), "Development mail.") {
		return fmt.Errorf("missing message (%v)", err)
	}
	if finalReply == "" {
		return nil
	}
	if err := respond(finalReply); err != nil {
		return err
	}
	if strings.HasPrefix(finalReply, "250") {
		if line, err := reader.ReadLine(); err != nil || line != "QUIT" {
			return fmt.Errorf("expected QUIT, got %q (%v)", line, err)
		}
		return respond("221 Bye")
	}
	return nil
}
