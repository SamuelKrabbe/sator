package usage

import (
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/reportquery"
)

func day(s string) time.Time {
	d, err := time.Parse(reportquery.DateLayout, s)
	if err != nil {
		panic(err)
	}
	return d
}

func rng(from, to string) reportquery.DateRange {
	return reportquery.DateRange{From: day(from), To: day(to)}
}

func show(r *reportquery.DateRange) string {
	if r == nil {
		return "-"
	}
	return r.From.Format(reportquery.DateLayout) + ".." + r.To.Format(reportquery.DateLayout)
}

// Today 2026-10-19 puts the cutoff at 2026-04-19: April starts before it, May is the first
// month that starts after it, so May 1 is where the raw rows are trusted.
func TestSplitBySource(t *testing.T) {
	cutoff := day("2026-04-19")
	cases := map[string]struct {
		in          reportquery.DateRange
		rollup, raw string
	}{
		"inside the raw window":              {rng("2026-10-01", "2026-10-19"), "-", "2026-10-01..2026-10-19"},
		"all rollup":                         {rng("2026-01-01", "2026-03-31"), "2026-01-01..2026-03-31", "-"},
		"year to date straddles":             {rng("2026-01-01", "2026-10-19"), "2026-01-01..2026-04-30", "2026-05-01..2026-10-19"},
		"the straddling month is rollup":     {rng("2026-04-25", "2026-04-30"), "2026-04-25..2026-04-30", "-"},
		"raw starts on the first of a month": {rng("2026-05-01", "2026-05-31"), "-", "2026-05-01..2026-05-31"},
		"last rollup day alone":              {rng("2026-04-30", "2026-04-30"), "2026-04-30..2026-04-30", "-"},
		"first raw day alone":                {rng("2026-05-01", "2026-05-01"), "-", "2026-05-01..2026-05-01"},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			rollup, raw := splitBySource(tc.in, cutoff)
			if show(rollup) != tc.rollup || show(raw) != tc.raw {
				t.Fatalf("rollup %s raw %s, want rollup %s raw %s", show(rollup), show(raw), tc.rollup, tc.raw)
			}
		})
	}
}

func TestSplitBySource_CutoffOnTheFirstOfAMonthKeepsThatMonthRaw(t *testing.T) {
	rollup, raw := splitBySource(rng("2026-03-01", "2026-10-19"), day("2026-04-01"))
	if show(rollup) != "2026-03-01..2026-03-31" || show(raw) != "2026-04-01..2026-10-19" {
		t.Fatalf("rollup %s raw %s", show(rollup), show(raw))
	}
}
