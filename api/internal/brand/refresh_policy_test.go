package brand

import "testing"

func TestDefaultBrsHolderMoved(t *testing.T) {
	cases := []struct {
		name string
		req  BrandUpdateRequest
		want bool
	}{
		{
			name: "a request that never mentions the default flag moved nothing",
			req:  BrandUpdateRequest{Name: ptr("Renamed")},
			want: false,
		},
		{
			name: "clearing the flag does not hand it to anyone, so no fan-out",
			req:  BrandUpdateRequest{IsDefaultBrsBrand: boolPtr(false)},
			want: false,
		},
		{
			name: "claiming the flag strips the previous holder, which every brand must hear",
			req:  BrandUpdateRequest{IsDefaultBrsBrand: boolPtr(true)},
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

func TestDefaultBrsFallbackChanged(t *testing.T) {
	cases := []struct {
		name       string
		wasDefault bool
		req        BrandUpdateRequest
		want       bool
	}{
		{"renaming an ordinary brand leaves the fallback alone", false, BrandUpdateRequest{Name: ptr("Renamed")}, false},
		{"clearing the flag on an ordinary brand leaves the fallback alone", false, BrandUpdateRequest{IsDefaultBrsBrand: boolPtr(false)}, false},
		{"claiming the flag moves the fallback", false, BrandUpdateRequest{IsDefaultBrsBrand: boolPtr(true)}, true},
		{"editing the holder changes what every unlicensed brand reads", true, BrandUpdateRequest{Name: ptr("Renamed")}, true},
		{"unflagging the holder removes the fallback", true, BrandUpdateRequest{IsDefaultBrsBrand: boolPtr(false)}, true},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := defaultBrsFallbackChanged(tc.wasDefault, tc.req); got != tc.want {
				t.Fatalf("defaultBrsFallbackChanged = %v, want %v", got, tc.want)
			}
		})
	}
}

func ptr(s string) *string { return &s }

func boolPtr(v bool) *bool { return &v }
