package monitoring

import (
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	"net/mail"
	"net/smtp"
	"net/textproto"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type emailOutcome int

const (
	emailSent emailOutcome = iota
	emailTemporary
	emailRejected
	emailUnknown
	emailSuppressed
)

type emailSender interface {
	Send(context.Context, string, []byte, func(context.Context) (bool, error)) emailOutcome
}

type SMTPConfig struct {
	Address, From, Username, Password, PublicOrigin string
}

type SMTP struct {
	config   SMTPConfig
	host     string
	loopback bool
	origin   *url.URL
}

func NewSMTP(config SMTPConfig) (*SMTP, error) {
	if config.Address == "" {
		return nil, nil
	}
	host, port, err := net.SplitHostPort(config.Address)
	number, portErr := strconv.Atoi(port)
	origin, originErr := url.Parse(config.PublicOrigin)
	originOK := originErr == nil && origin.Hostname() != "" && origin.User == nil && origin.Path == "" && origin.RawQuery == "" &&
		origin.Fragment == "" && (origin.Scheme == "https" || (origin.Scheme == "http" && isLoopback(origin.Hostname())))
	if err != nil || host == "" || portErr != nil || number < 1 || number > 65535 || !originOK || !validEmail(config.From) ||
		(config.Username == "") != (config.Password == "") {
		return nil, errors.New("invalid SMTP address, sender, credentials, or PUBLIC_ORIGIN")
	}
	return &SMTP{config: config, host: host, loopback: isLoopback(host), origin: origin}, nil
}

func isLoopback(host string) bool {
	return host == "localhost" || net.ParseIP(host).IsLoopback()
}

func validEmail(value string) bool {
	address, err := mail.ParseAddress(value)
	if err != nil || address.Name != "" || address.Address != value || len(value) > 254 {
		return false
	}
	for _, r := range value {
		if r < 33 || r > 126 {
			return false
		}
	}
	return true
}

func smtpFailure(err error, afterBody bool) emailOutcome {
	var response *textproto.Error
	if errors.As(err, &response) {
		if response.Code >= 500 {
			return emailRejected
		}
		if response.Code >= 400 {
			return emailTemporary
		}
	}
	if afterBody {
		return emailUnknown
	}
	return emailTemporary
}

func (s *SMTP) Send(ctx context.Context, recipient string, message []byte, authorized func(context.Context) (bool, error)) emailOutcome {
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	conn, err := (&net.Dialer{}).DialContext(ctx, "tcp", s.config.Address)
	if err != nil {
		return emailTemporary
	}
	defer conn.Close()
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()
	deadline, _ := ctx.Deadline()
	if err := conn.SetDeadline(deadline); err != nil {
		return emailTemporary
	}
	client, err := smtp.NewClient(conn, s.host)
	if err != nil {
		return smtpFailure(err, false)
	}
	if enabled, _ := client.Extension("STARTTLS"); enabled {
		if err := client.StartTLS(&tls.Config{ServerName: s.host, MinVersion: tls.VersionTLS12}); err != nil {
			return smtpFailure(err, false)
		}
	} else if !s.loopback || s.config.Username != "" || !conn.RemoteAddr().(*net.TCPAddr).IP.IsLoopback() {
		return emailRejected
	}
	if s.config.Username != "" {
		if err := client.Auth(smtp.PlainAuth("", s.config.Username, s.config.Password, s.host)); err != nil {
			return smtpFailure(err, false)
		}
	}

	ok, err := authorized(ctx)
	if err != nil {
		return emailTemporary
	}
	if !ok {
		return emailSuppressed
	}
	if err := client.Mail(s.config.From); err != nil {
		return smtpFailure(err, false)
	}
	if err := client.Rcpt(recipient); err != nil {
		return smtpFailure(err, false)
	}
	ok, err = authorized(ctx)
	if err != nil {
		return emailTemporary
	}
	if !ok {
		return emailSuppressed
	}
	writer, err := client.Data()
	if err != nil {
		return smtpFailure(err, false)
	}
	if _, err := writer.Write(message); err != nil {
		return smtpFailure(err, true)
	}
	if err := writer.Close(); err != nil {
		return smtpFailure(err, true)
	}
	_ = client.Quit()
	return emailSent
}

func emailMessage(origin *url.URL, from, to string, args EmailArgs, status, reason string) []byte {
	details := "Ambang pemantauan tercapai. Buka Nexora untuk meninjau hasil dan bukti."
	if status == "sync_status" {
		switch reason {
		case "quota_exceeded":
			details = "Pemeriksaan belum selesai karena kuota analisis workspace sudah habis."
		case "snapshot_range_too_large":
			details = "Pemeriksaan belum selesai karena sampel melampaui batas snapshot."
		default:
			details = "Pemeriksaan belum selesai. Buka Nexora untuk melihat status snapshot atau sinkronisasi sumber."
		}
	}
	link := *origin
	link.Path = "/reports"
	link.RawQuery = url.Values{"workspace": {args.WorkspaceID.String()}, "tab": {"notifications"},
		"notification": {args.CheckID.String()}}.Encode()
	messageID := fmt.Sprintf("<%s.%s@%s>", args.CheckID.String(), args.RecipientID.String(), strings.SplitN(from, "@", 2)[1])
	return []byte(fmt.Sprintf("From: %s\r\nTo: %s\r\nDate: %s\r\nMessage-ID: %s\r\nSubject: Notifikasi pemantauan Nexora\r\n"+
		"MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n%s\r\n\r\n%s\r\n",
		from, to, time.Now().UTC().Format(time.RFC1123Z), messageID, details, link.String()))
}
