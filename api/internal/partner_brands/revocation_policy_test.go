package partnerbrands

import (
	"testing"

	"github.com/google/uuid"
)

func boolPtr(v bool) *bool { return &v }

func TestShouldRevokeOnCodeChange(t *testing.T) {
	someID := uuid.New()
	cases := []struct {
		name     string
		existing string
		req      PartnerBrandUpdateRequest
		want     bool
	}{
		{
			name:     "a request that never mentions the code leaves sessions alone",
			existing: "1234",
			req:      PartnerBrandUpdateRequest{BrandID: &someID},
			want:     false,
		},
		{
			name:     "resending the same code is not a rotation",
			existing: "1234",
			req:      PartnerBrandUpdateRequest{Code: ptr("1234")},
			want:     false,
		},
		{
			name:     "a silent request revokes, because a leaked code must not survive it",
			existing: "1234",
			req:      PartnerBrandUpdateRequest{Code: ptr("5678")},
			want:     true,
		},
		{
			name:     "an admin fixing a typo can opt out",
			existing: "1234",
			req:      PartnerBrandUpdateRequest{Code: ptr("5678"), RevokeSessions: boolPtr(false)},
			want:     false,
		},
		{
			name:     "opting in without changing the code still does nothing here",
			existing: "1234",
			req:      PartnerBrandUpdateRequest{Code: ptr("1234"), RevokeSessions: boolPtr(true)},
			want:     false,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := shouldRevokeOnCodeChange(tc.existing, tc.req); got != tc.want {
				t.Fatalf("shouldRevokeOnCodeChange = %v, want %v", got, tc.want)
			}
		})
	}
}
