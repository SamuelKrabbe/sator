package usage

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/reportquery"
)

// A month that starts before the raw-window cutoff reads the rollups, since its early rows
// may already be purged; a month that starts on or after it reads the raw rows. Either
// part is nil when the range has no day in that store. Dates are UTC midnights standing
// for Brasília calendar days, as everywhere in the report parser.
func splitBySource(r reportquery.DateRange, rawCutoff time.Time) (rollup, raw *reportquery.DateRange) {
	boundary := time.Date(rawCutoff.Year(), rawCutoff.Month(), 1, 0, 0, 0, 0, time.UTC)
	if boundary.Before(rawCutoff) {
		boundary = boundary.AddDate(0, 1, 0)
	}

	if r.From.Before(boundary) {
		to := r.To
		if last := boundary.AddDate(0, 0, -1); to.After(last) {
			to = last
		}
		rollup = &reportquery.DateRange{From: r.From, To: to}
	}
	if !r.To.Before(boundary) {
		from := r.From
		if from.Before(boundary) {
			from = boundary
		}
		raw = &reportquery.DateRange{From: from, To: r.To}
	}
	return rollup, raw
}
