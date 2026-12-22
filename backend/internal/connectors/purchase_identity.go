package connectors

import (
	"encoding/json"
	"fmt"
	"regexp"
)

var purchaseCustomerReference = regexp.MustCompile(`^cust_[A-Za-z0-9_-]{16,120}$`)

func normalizePurchaseIdentity(record *Record, platform string) error {
	var row struct {
		Platform    string `json:"platform"`
		Hidden      *bool  `json:"hidden"`
		CustomerRef string `json:"customer_ref,omitempty"`
	}
	if err := json.Unmarshal(record.Payload, &row); err != nil {
		return err
	}
	if record.Stream != "purchase_identity" || row.Platform != platform || row.Hidden == nil ||
		!validSourceIdentifier(record.SourceID) {
		return fmt.Errorf("invalid purchase identity or visibility")
	}
	if *row.Hidden {
		row.CustomerRef = ""
	} else if !purchaseCustomerReference.MatchString(row.CustomerRef) {
		return fmt.Errorf("purchase identity requires a pseudonymous customer reference")
	}
	payload, err := json.Marshal(row)
	if err == nil {
		record.Payload = payload
	}
	return err
}
