package negotiation

import (
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

const (
	dateLayout      = "2006-01-02"
	dayBucketMaxLen = 62
	pageSize        = 25
	maxPage         = 10_000
	maxRangeYears   = 3
	granularityDay  = "day"
	granularityMon  = "month"
)

var (
	dimensions = map[string]bool{
		"brand": true, "partner": true, "code": true, "city": true,
		"state": true, "cultivar": true, "client": true,
	}
	sortKeys = map[string]bool{"count": true, "volume_kg": true, "value_brl": true, "value_usd": true}
)

// Both ends are inclusive calendar dates in America/Sao_Paulo, held as UTC midnights.
type DateRange struct{ From, To time.Time }

type ReportQuery struct {
	Range       DateRange
	Compare     DateRange
	HasCompare  bool
	Granularity string
	BrandID     *uuid.UUID
	PartnerID   *uuid.UUID
	State       string
	Client      string
}

type BreakdownQuery struct {
	ReportQuery
	Dimension string
	Sort      string
	Page      int
}

func invalidQuery(format string, args ...any) error {
	return fmt.Errorf("%w: %s", myerrors.ErrInvalidReportQuery, fmt.Sprintf(format, args...))
}

func parseRange(v url.Values, fromKey, toKey string) (DateRange, error) {
	from, err := time.Parse(dateLayout, v.Get(fromKey))
	if err != nil {
		return DateRange{}, invalidQuery("%s must be YYYY-MM-DD", fromKey)
	}
	to, err := time.Parse(dateLayout, v.Get(toKey))
	if err != nil {
		return DateRange{}, invalidQuery("%s must be YYYY-MM-DD", toKey)
	}
	if to.Before(from) {
		return DateRange{}, invalidQuery("%s must not precede %s", toKey, fromKey)
	}
	if !to.Before(from.AddDate(maxRangeYears, 0, 0)) {
		return DateRange{}, invalidQuery("a range spans at most %d years", maxRangeYears)
	}
	return DateRange{From: from, To: to}, nil
}

func parseReportQuery(v url.Values) (ReportQuery, error) {
	var q ReportQuery
	var err error
	if q.Range, err = parseRange(v, "from", "to"); err != nil {
		return q, err
	}

	hasFrom, hasTo := v.Get("compare_from") != "", v.Get("compare_to") != ""
	if hasFrom != hasTo {
		return q, invalidQuery("compare_from and compare_to come together")
	}
	if hasFrom {
		if q.Compare, err = parseRange(v, "compare_from", "compare_to"); err != nil {
			return q, err
		}
		q.HasCompare = true
	}

	q.Granularity = granularityMon
	if days := int(q.Range.To.Sub(q.Range.From)/(24*time.Hour)) + 1; days <= dayBucketMaxLen {
		q.Granularity = granularityDay
	}

	if raw := v.Get("brand_id"); raw != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			return q, invalidQuery("brand_id is not a UUID")
		}
		q.BrandID = &id
	}
	if raw := v.Get("partner_id"); raw != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			return q, invalidQuery("partner_id is not a UUID")
		}
		q.PartnerID = &id
	}
	q.State = strings.TrimSpace(v.Get("state"))
	q.Client = strings.TrimSpace(v.Get("client"))
	return q, nil
}

func parsePage(v url.Values) (int, error) {
	raw := v.Get("page")
	if raw == "" {
		return 1, nil
	}
	page, err := strconv.Atoi(raw)
	if err != nil || page < 1 || page > maxPage {
		return 0, invalidQuery("page must be between 1 and %d", maxPage)
	}
	return page, nil
}

func parseBreakdownQuery(v url.Values) (BreakdownQuery, error) {
	rq, err := parseReportQuery(v)
	if err != nil {
		return BreakdownQuery{}, err
	}
	q := BreakdownQuery{ReportQuery: rq, Dimension: v.Get("dimension"), Sort: v.Get("sort")}
	if !dimensions[q.Dimension] {
		return q, invalidQuery("unknown dimension")
	}
	if q.Sort == "" {
		q.Sort = "count"
	}
	if !sortKeys[q.Sort] {
		return q, invalidQuery("unknown sort")
	}
	if q.Page, err = parsePage(v); err != nil {
		return q, err
	}
	return q, nil
}

// Dense on purpose: a quiet day is a zero column, and the comparison line aligns by index.
// Months are keyed by their first day.
func fillBuckets(r DateRange, granularity string, found map[string]Bucket) []Bucket {
	var out []Bucket
	if granularity == granularityMon {
		cur := time.Date(r.From.Year(), r.From.Month(), 1, 0, 0, 0, 0, time.UTC)
		for !cur.After(r.To) {
			out = append(out, bucketFor(cur.Format(dateLayout), found))
			cur = cur.AddDate(0, 1, 0)
		}
		return out
	}
	for cur := r.From; !cur.After(r.To); cur = cur.AddDate(0, 0, 1) {
		out = append(out, bucketFor(cur.Format(dateLayout), found))
	}
	return out
}

func bucketFor(date string, found map[string]Bucket) Bucket {
	if b, ok := found[date]; ok {
		return b
	}
	return Bucket{Date: date}
}
