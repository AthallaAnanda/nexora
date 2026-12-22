package main

import (
	"bytes"
	"strings"
	"testing"
)

func TestAuditSeparatesUnjudgedAndMissedEvidence(t *testing.T) {
	const fixture = `{"dataset_version":"synthetic","queries":[{
	"id":"mini","judgments":{"1":true,"3":true,"4":false},
	"keyword":{"response":{"workspace_id":"workspace","page":1,"filters":{"terms":"mini","matching":"keyword"},"result":{"run":{"id":"run-1"},"records":[{"id":1},{"id":2}]}}},
	"hybrid":{"response":{"workspace_id":"workspace","page":1,"filters":{"terms":"mini","matching":"hybrid"},"semantic_status":"available","result":{"run":{"id":"run-1"},"records":[{"id":1},{"id":3},{"id":4}]}}}
	}]}`
	var output bytes.Buffer
	if err := run(strings.NewReader(fixture), &output); err != nil {
		t.Fatal(err)
	}
	for _, expected := range []string{`"precision_at_20": null`, `"judged_recall_at_20": 0.5`, `"precision_at_20": 0.1`, `"judged_recall_at_20": 1`} {
		if !strings.Contains(output.String(), expected) {
			t.Fatalf("missing %s in %s", expected, output.String())
		}
	}
	wrongRun := strings.Replace(fixture, `"semantic_status":"available","result":{"run":{"id":"run-1"}`, `"semantic_status":"available","result":{"run":{"id":"run-2"}`, 1)
	if err := run(strings.NewReader(wrongRun), &output); err == nil {
		t.Fatal("comparison should reject results from different snapshots")
	}
}
