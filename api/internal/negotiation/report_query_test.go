package negotiation

import (
	"errors"
	"net/url"
	"testing"
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

func query(pairs ...string) url.Values {
	v := url.Values{}
	for i := 0; i < len(pairs); i += 2 {
		v.Set(pairs[i], pairs[i+1])
	}
	return v
}

func requireInvalidQuery(t *testing.T, v url.Values) {
	t.Helper()
	_, err := parseReportQuery(v)
	if !errors.Is(err, myerrors.ErrInvalidReportQuery) {
		t.Fatalf("expected ErrInvalidReportQuery for %v, got %v", v, err)
	}
}

func day(s string) time.Time {
	d, err := time.Parse("2006-01-02", s)
	if err != nil {
		panic(err)
	}
	return d
}

func TestParseReportQuery_ReadsBothRanges(t *testing.T) {
	q, err := parseReportQuery(query(
		"from", "2026-10-01", "to", "2026-10-18",
		"compare_from", "2026-09-01", "compare_to", "2026-09-18",
	))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !q.Range.From.Equal(day("2026-10-01")) || !q.Range.To.Equal(day("2026-10-18")) {
		t.Fatalf("primary range wrong: %+v", q.Range)
	}
	if !q.HasCompare || !q.Compare.From.Equal(day("2026-09-01")) || !q.Compare.To.Equal(day("2026-09-18")) {
		t.Fatalf("compare range wrong: %+v", q.Compare)
	}
	if q.Granularity != "day" {
		t.Fatalf("expected day granularity, got %q", q.Granularity)
	}
}

func TestParseReportQuery_CompareIsOptionalButAllOrNothing(t *testing.T) {
	q, err := parseReportQuery(query("from", "2026-10-01", "to", "2026-10-18"))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if q.HasCompare {
		t.Fatal("no compare params must mean no comparison")
	}
	requireInvalidQuery(t, query("from", "2026-10-01", "to", "2026-10-18", "compare_from", "2026-09-01"))
	requireInvalidQuery(t, query("from", "2026-10-01", "to", "2026-10-18", "compare_to", "2026-09-18"))
}

func TestParseReportQuery_GranularityFollowsThePrimarySpan(t *testing.T) {
	cases := map[string]struct{ from, to, want string }{
		"one day":              {"2026-10-01", "2026-10-01", "day"},
		"62 days":              {"2026-08-01", "2026-10-01", "day"},
		"63 days":              {"2026-08-01", "2026-10-02", "month"},
		"a full year":          {"2026-01-01", "2026-12-31", "month"},
		"a long compare stays": {"2026-10-01", "2026-10-18", "day"},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			q, err := parseReportQuery(query("from", tc.from, "to", tc.to))
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if q.Granularity != tc.want {
				t.Fatalf("expected %q, got %q", tc.want, q.Granularity)
			}
		})
	}
}

func TestParseReportQuery_RejectsBadDates(t *testing.T) {
	for name, v := range map[string]url.Values{
		"missing from":     query("to", "2026-10-18"),
		"missing to":       query("from", "2026-10-18"),
		"wrong format":     query("from", "01/10/2026", "to", "2026-10-18"),
		"impossible date":  query("from", "2026-02-30", "to", "2026-03-01"),
		"inverted":         query("from", "2026-10-18", "to", "2026-10-01"),
		"inverted compare": query("from", "2026-10-01", "to", "2026-10-18", "compare_from", "2026-09-18", "compare_to", "2026-09-01"),
		"datetime":         query("from", "2026-10-01T00:00:00Z", "to", "2026-10-18"),
	} {
		t.Run(name, func(t *testing.T) { requireInvalidQuery(t, v) })
	}
}

func TestParseReportQuery_SpanIsCappedAtThreeYearsPerRange(t *testing.T) {
	if _, err := parseReportQuery(query("from", "2024-01-01", "to", "2026-12-31")); err != nil {
		t.Fatalf("three calendar years must be accepted: %v", err)
	}
	requireInvalidQuery(t, query("from", "2024-01-01", "to", "2027-01-01"))
	requireInvalidQuery(t, query(
		"from", "2026-01-01", "to", "2026-12-31",
		"compare_from", "2020-01-01", "compare_to", "2026-01-01",
	))
}

func TestParseReportQuery_RangesMayDifferInLength(t *testing.T) {
	// Last month against the one before it: 30 days against 31.
	if _, err := parseReportQuery(query(
		"from", "2026-09-01", "to", "2026-09-30",
		"compare_from", "2026-08-01", "compare_to", "2026-08-31",
	)); err != nil {
		t.Fatalf("30 against 31 days must be accepted: %v", err)
	}
	// Leap-year February against January.
	if _, err := parseReportQuery(query(
		"from", "2024-02-01", "to", "2024-02-29",
		"compare_from", "2024-01-01", "compare_to", "2024-01-31",
	)); err != nil {
		t.Fatalf("a leap-year range must be accepted: %v", err)
	}
	// Year-to-date against the same days of a leap year.
	if _, err := parseReportQuery(query(
		"from", "2025-01-01", "to", "2025-03-01",
		"compare_from", "2024-01-01", "compare_to", "2024-03-01",
	)); err != nil {
		t.Fatalf("a range spanning a leap day must be accepted: %v", err)
	}
}

func TestParseReportQuery_ParsesFilters(t *testing.T) {
	q, err := parseReportQuery(query(
		"from", "2026-10-01", "to", "2026-10-18",
		"brand_id", "7a0c1c1e-0f3b-4a52-8d57-2f3f4c0f9a11",
		"partner_id", "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
		"state", "  Sao Paulo ",
		"client", "  Fulano  ",
	))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if q.BrandID == nil || q.BrandID.String() != "7a0c1c1e-0f3b-4a52-8d57-2f3f4c0f9a11" {
		t.Fatalf("brand filter wrong: %v", q.BrandID)
	}
	if q.PartnerID == nil || q.State != "Sao Paulo" || q.Client != "Fulano" {
		t.Fatalf("filters wrong: %+v", q)
	}

	bare, err := parseReportQuery(query("from", "2026-10-01", "to", "2026-10-18"))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if bare.BrandID != nil || bare.PartnerID != nil || bare.State != "" || bare.Client != "" {
		t.Fatalf("absent filters must stay empty: %+v", bare)
	}
}

func TestParseReportQuery_RejectsBadFilterIDs(t *testing.T) {
	requireInvalidQuery(t, query("from", "2026-10-01", "to", "2026-10-18", "brand_id", "not-a-uuid"))
	requireInvalidQuery(t, query("from", "2026-10-01", "to", "2026-10-18", "partner_id", "123"))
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

func TestParsePage(t *testing.T) {
	if p, err := parsePage(query()); err != nil || p != 1 {
		t.Fatalf("default page must be 1, got %d, %v", p, err)
	}
	if p, err := parsePage(query("page", "4")); err != nil || p != 4 {
		t.Fatalf("expected page 4, got %d, %v", p, err)
	}
	if _, err := parsePage(query("page", "-1")); !errors.Is(err, myerrors.ErrInvalidReportQuery) {
		t.Fatalf("expected ErrInvalidReportQuery, got %v", err)
	}
}

func TestFillBuckets_DaysAreDenseAndZeroFilled(t *testing.T) {
	got := fillBuckets(DateRange{day("2026-10-01"), day("2026-10-04")}, "day", map[string]Bucket{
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
	got := fillBuckets(DateRange{day("2026-08-15"), day("2026-10-02")}, "month", map[string]Bucket{
		"2026-09-01": {Date: "2026-09-01", Count: 7},
	})
	if len(got) != 3 || got[0].Date != "2026-08-01" || got[1].Count != 7 || got[2].Date != "2026-10-01" {
		t.Fatalf("expected Aug, Sep, Oct buckets, got %+v", got)
	}
}
