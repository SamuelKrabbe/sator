package usage

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/reportquery"
)

// Um mês que começa antes do corte bruto lê as consolidações, pois as primeiras linhas podem
// ter sido apagadas. Qualquer parte é nil quando o intervalo não tem dia naquele store.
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
