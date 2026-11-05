package negotiation

import (
	"net/url"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/reportquery"
)

var (
	dimensions = map[string]bool{
		"brand": true, "partner": true, "code": true, "city": true,
		"state": true, "cultivar": true, "client": true,
	}
	sortKeys = map[string]bool{"count": true, "volume_kg": true, "value_brl": true, "value_usd": true}
)

type BreakdownQuery struct {
	reportquery.Query
	Dimension string
	Sort      string
	Page      int
}

func parseBreakdownQuery(v url.Values) (BreakdownQuery, error) {
	rq, err := reportquery.Parse(v)
	if err != nil {
		return BreakdownQuery{}, err
	}
	q := BreakdownQuery{Query: rq, Dimension: v.Get("dimension"), Sort: v.Get("sort")}
	if !dimensions[q.Dimension] {
		return q, reportquery.Invalid("unknown dimension")
	}
	if q.Sort == "" {
		q.Sort = "count"
	}
	if !sortKeys[q.Sort] {
		return q, reportquery.Invalid("unknown sort")
	}
	if q.Page, err = reportquery.ParsePage(v); err != nil {
		return q, err
	}
	return q, nil
}

// Denso de propósito: um dia parado é uma coluna zero, e a linha de comparação alinha por índice.
func fillBuckets(r reportquery.DateRange, granularity string, found map[string]Bucket) []Bucket {
	dates := reportquery.BucketDates(r, granularity)
	out := make([]Bucket, len(dates))
	for i, d := range dates {
		if b, ok := found[d]; ok {
			out[i] = b
		} else {
			out[i] = Bucket{Date: d}
		}
	}
	return out
}
