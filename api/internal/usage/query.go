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

// Linhas de uso não têm cliente, então o filtro de cliente do parser compartilhado é
// descartado em vez de repassado à contagem de negociações.
func parseQuery(v url.Values) (reportquery.Query, error) {
	q, err := reportquery.Parse(v)
	q.Client = ""
	return q, err
}

// Tipo de aparelho e SO só existem nas linhas brutas; as consolidações não guardam atributos de aparelho.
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
