package usage

import (
	"errors"
	"net/url"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

func query(pairs ...string) url.Values {
	v := url.Values{}
	for i := 0; i < len(pairs); i += 2 {
		v.Set(pairs[i], pairs[i+1])
	}
	return v
}

func TestParseBreakdownQuery(t *testing.T) {
	base := []string{"from", "2026-10-01", "to", "2026-10-18"}
	with := func(extra ...string) url.Values { return query(append(append([]string{}, base...), extra...)...) }

	q, err := parseBreakdownQuery(with("dimension", "city"))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if q.Dimension != "city" || q.Sort != "days_of_use" || q.Page != 1 {
		t.Fatalf("defaults wrong: %+v", q)
	}

	q, err = parseBreakdownQuery(with("dimension", "os", "sort", "devices", "page", "2"))
	if err != nil || q.Dimension != "os" || q.Sort != "devices" || q.Page != 2 {
		t.Fatalf("parsed values wrong: %+v, %v", q, err)
	}

	for _, d := range []string{"city", "state", "brand", "partner", "code", "device_type", "os"} {
		if _, err := parseBreakdownQuery(with("dimension", d)); err != nil {
			t.Fatalf("dimension %q must be accepted: %v", d, err)
		}
	}
	for name, v := range map[string]url.Values{
		"no dimension":       with(),
		"negotiation's own":  with("dimension", "cultivar"),
		"unknown sort":       with("dimension", "brand", "sort", "count"),
		"page zero":          with("dimension", "brand", "page", "0"),
		"inverted range":     query("from", "2026-10-18", "to", "2026-10-01", "dimension", "brand"),
		"compare half given": with("dimension", "brand", "compare_from", "2026-09-01"),
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := parseBreakdownQuery(v); !errors.Is(err, myerrors.ErrInvalidReportQuery) {
				t.Fatalf("expected ErrInvalidReportQuery, got %v", err)
			}
		})
	}
}

func TestParseQuery_DropsTheClientFilter(t *testing.T) {
	q, err := parseQuery(query("from", "2026-10-01", "to", "2026-10-18", "client", "Maria"))
	if err != nil || q.Client != "" {
		t.Fatalf("usage has no client dimension, got %q, %v", q.Client, err)
	}
}

func TestRawOnlyDimension(t *testing.T) {
	for d, want := range map[string]bool{"device_type": true, "os": true, "city": false, "code": false} {
		if rawOnlyDimension(d) != want {
			t.Fatalf("rawOnlyDimension(%q) should be %v", d, want)
		}
	}
}
