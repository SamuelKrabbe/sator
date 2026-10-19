package negotiation

import (
	"errors"
	"net/url"
	"testing"
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/reportquery"
)

func query(pairs ...string) url.Values {
	v := url.Values{}
	for i := 0; i < len(pairs); i += 2 {
		v.Set(pairs[i], pairs[i+1])
	}
	return v
}

func day(s string) time.Time {
	d, err := time.Parse("2006-01-02", s)
	if err != nil {
		panic(err)
	}
	return d
}

func TestParseBreakdownQuery(t *testing.T) {
	base := []string{"from", "2026-10-01", "to", "2026-10-18"}
	with := func(extra ...string) url.Values { return query(append(append([]string{}, base...), extra...)...) }

	q, err := parseBreakdownQuery(with("dimension", "city"))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if q.Dimension != "city" || q.Sort != "count" || q.Page != 1 {
		t.Fatalf("defaults wrong: %+v", q)
	}

	q, err = parseBreakdownQuery(with("dimension", "client", "sort", "value_usd", "page", "3"))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if q.Dimension != "client" || q.Sort != "value_usd" || q.Page != 3 {
		t.Fatalf("parsed values wrong: %+v", q)
	}

	for _, d := range []string{"brand", "partner", "code", "city", "state", "cultivar", "client"} {
		if _, err := parseBreakdownQuery(with("dimension", d)); err != nil {
			t.Fatalf("dimension %q must be accepted: %v", d, err)
		}
	}
	for name, v := range map[string]url.Values{
		"no dimension":      with(),
		"unknown dimension": with("dimension", "colour"),
		"unknown sort":      with("dimension", "brand", "sort", "name"),
		"page zero":         with("dimension", "brand", "page", "0"),
		"page not a number": with("dimension", "brand", "page", "two"),
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := parseBreakdownQuery(v); !errors.Is(err, myerrors.ErrInvalidReportQuery) {
				t.Fatalf("expected ErrInvalidReportQuery, got %v", err)
			}
		})
	}
}

func TestFillBuckets_DaysAreDenseAndZeroFilled(t *testing.T) {
	got := fillBuckets(reportquery.DateRange{From: day("2026-10-01"), To: day("2026-10-04")}, "day", map[string]Bucket{
		"2026-10-02": {Date: "2026-10-02", Count: 2, VolumeKg: 50},
	})
	if len(got) != 4 {
		t.Fatalf("expected 4 daily buckets, got %d", len(got))
	}
	if got[0].Date != "2026-10-01" || got[0].Count != 0 || got[1].Count != 2 || got[3].Date != "2026-10-04" {
		t.Fatalf("buckets wrong: %+v", got)
	}
}

func TestFillBuckets_MonthsAreKeyedByTheirFirstDay(t *testing.T) {
	got := fillBuckets(reportquery.DateRange{From: day("2026-08-15"), To: day("2026-10-02")}, "month", map[string]Bucket{
		"2026-09-01": {Date: "2026-09-01", Count: 7},
	})
	if len(got) != 3 || got[0].Date != "2026-08-01" || got[1].Count != 7 || got[2].Date != "2026-10-01" {
		t.Fatalf("expected Aug, Sep, Oct buckets, got %+v", got)
	}
}
