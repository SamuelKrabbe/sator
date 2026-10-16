package partner

import (
	"testing"

	"github.com/google/uuid"
)

func TestBrsFallbackNeedsRefresh(t *testing.T) {
	oldLogo, newLogo := uuid.New(), uuid.New()
	cases := []struct {
		name        string
		ownsDefault bool
		before      uuid.UUID
		after       uuid.UUID
		want        bool
	}{
		{"a new logo on the default brand's owner reaches every fallback session", true, oldLogo, newLogo, true},
		{"an edit that keeps the logo changes nothing the BRS payload carries", true, oldLogo, oldLogo, false},
		{"a new logo on any other partner is not in a fallback payload", false, oldLogo, newLogo, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := brsFallbackNeedsRefresh(tc.ownsDefault, tc.before, tc.after); got != tc.want {
				t.Fatalf("brsFallbackNeedsRefresh = %v, want %v", got, tc.want)
			}
		})
	}
}
