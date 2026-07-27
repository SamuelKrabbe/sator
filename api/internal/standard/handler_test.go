package standard

import "testing"

// Regression test for the bug where an omitted "source" field (which
// decodes CreateStandardRequest.Source to "", not SourceEmpty's "empty")
// made every plain-create request fail with ErrInvalidStandardSource.
func TestDefaultSourceMode(t *testing.T) {
	tests := []struct {
		name string
		raw  string
		want SourceMode
	}{
		{"omitted/empty source defaults to SourceEmpty", "", SourceEmpty},
		{"copy passes through unchanged", "copy", SourceCopy},
		{"share passes through unchanged", "share", SourceShare},
		{"an already-invalid value passes through unchanged (validateCreateSource is what rejects it)", "clone", SourceMode("clone")},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := defaultSourceMode(tt.raw); got != tt.want {
				t.Fatalf("defaultSourceMode(%q) = %q, want %q", tt.raw, got, tt.want)
			}
		})
	}
}
