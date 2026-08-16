package geoip

import "testing"

func TestLookup_KnownTestFixtureIP(t *testing.T) {
	u, err := newUpdaterFromFile("testdata/test-city.mmdb")
	if err != nil {
		t.Fatalf("newUpdaterFromFile: %v", err)
	}
	defer u.Close()

	// 81.2.69.142 is one of MaxMind's own documented test-fixture IPs,
	// consistently mapped to London in their published test databases.
	city, _, country, err := u.Lookup("81.2.69.142")
	if err != nil {
		t.Fatalf("Lookup: %v", err)
	}
	if country == "" {
		t.Errorf("expected a non-empty country for a known test IP, got city=%q country=%q", city, country)
	}
}

func TestLookup_PrivateIPReturnsEmptyNotError(t *testing.T) {
	u, err := newUpdaterFromFile("testdata/test-city.mmdb")
	if err != nil {
		t.Fatalf("newUpdaterFromFile: %v", err)
	}
	defer u.Close()

	city, state, country, err := u.Lookup("127.0.0.1")
	if err != nil {
		t.Fatalf("expected no error for a private IP, got: %v", err)
	}
	if city != "" || state != "" || country != "" {
		t.Errorf("expected empty geo fields for a private IP, got city=%q state=%q country=%q", city, state, country)
	}
}

// Carrier-grade NAT is the shape real mobile traffic arrives in; looking it
// up returns the carrier's hub, not the user, so it must short-circuit like
// a private address rather than produce a confident wrong answer.
func TestLookup_CGNATAddressReturnsEmpty(t *testing.T) {
	u, err := newUpdaterFromFile("testdata/test-city.mmdb")
	if err != nil {
		t.Fatalf("newUpdaterFromFile: %v", err)
	}
	defer u.Close()

	city, state, country, err := u.Lookup("100.64.12.7")
	if err != nil {
		t.Fatalf("expected no error for a CGNAT IP, got: %v", err)
	}
	if city != "" || state != "" || country != "" {
		t.Errorf("expected empty geo fields for a CGNAT IP, got city=%q state=%q country=%q", city, state, country)
	}
}

func TestLookup_UnparseableIPReturnsEmpty(t *testing.T) {
	u, err := newUpdaterFromFile("testdata/test-city.mmdb")
	if err != nil {
		t.Fatalf("newUpdaterFromFile: %v", err)
	}
	defer u.Close()

	city, state, country, err := u.Lookup("not-an-ip")
	if err != nil {
		t.Fatalf("expected no error for an unparseable IP, got: %v", err)
	}
	if city != "" || state != "" || country != "" {
		t.Errorf("expected empty geo fields, got city=%q state=%q country=%q", city, state, country)
	}
}
