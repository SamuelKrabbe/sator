package usage

import (
	"net/url"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/reportquery"
)

var (
	dimensions = map[string]bool{
		"city": true, "state": true, "brand": true, "partner": true,
		"code": true, "device_type": true, "os": true,
	}
	sortKeys = map[string]bool{"active_codes": true, "devices": true, "days_of_use": true}
)

type BreakdownQuery struct {
	reportquery.Query
	Dimension string
	Sort      string
	Page      int
}

// Usage rows carry no client, so the shared parser's client filter is dropped rather than
// passed on to the negotiation count.
func parseQuery(v url.Values) (reportquery.Query, error) {
	q, err := reportquery.Parse(v)
	q.Client = ""
	return q, err
}

// Device type and OS are on raw rows only; the rollups keep no device attributes.
func rawOnlyDimension(d string) bool { return d == "device_type" || d == "os" }

func parseBreakdownQuery(v url.Values) (BreakdownQuery, error) {
	rq, err := parseQuery(v)
	if err != nil {
		return BreakdownQuery{}, err
	}
	q := BreakdownQuery{Query: rq, Dimension: v.Get("dimension"), Sort: v.Get("sort")}
	if !dimensions[q.Dimension] {
		return q, reportquery.Invalid("unknown dimension")
	}
	if q.Sort == "" {
		q.Sort = "days_of_use"
	}
	if !sortKeys[q.Sort] {
		return q, reportquery.Invalid("unknown sort")
	}
	if q.Page, err = reportquery.ParsePage(v); err != nil {
		return q, err
	}
	return q, nil
}
