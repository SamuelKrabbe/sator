package partnerbrands

import "testing"

func TestDefaultBrsHolderMoved(t *testing.T) {
	cases := []struct {
		name string
		req  PartnerBrandUpdateRequest
		want bool
	}{
		{
			name: "a request that never mentions the default flag moved nothing",
			req:  PartnerBrandUpdateRequest{Name: ptr("Renamed")},
			want: false,
		},
		{
			name: "clearing the flag does not hand it to anyone, so no fan-out",
			req:  PartnerBrandUpdateRequest{IsDefaultBrsBrand: boolPtr(false)},
			want: false,
		},
		{
			name: "claiming the flag strips the previous holder, which every brand must hear",
			req:  PartnerBrandUpdateRequest{IsDefaultBrsBrand: boolPtr(true)},
			want: true,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := defaultBrsHolderMoved(tc.req); got != tc.want {
				t.Fatalf("defaultBrsHolderMoved = %v, want %v", got, tc.want)
			}
		})
	}
}
