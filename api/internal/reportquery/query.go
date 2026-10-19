// Package reportquery parses the date-range and filter query string that every staff
// report endpoint (negotiations, usage) shares.
package reportquery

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
	DateLayout     = "2006-01-02"
	PageSize       = 25
	GranularityDay = "day"
	GranularityMon = "month"

	dayBucketMaxLen = 62
	maxPage         = 10_000
	maxRangeYears   = 3
)

// Both ends are inclusive calendar dates in America/Sao_Paulo, held as UTC midnights.
type DateRange struct{ From, To time.Time }

type Query struct {
	Range       DateRange
	Compare     DateRange
	HasCompare  bool
	Granularity string
	BrandID     *uuid.UUID
	PartnerID   *uuid.UUID
	State       string
	Client      string
}

func Invalid(format string, args ...any) error {
	return fmt.Errorf("%w: %s", myerrors.ErrInvalidReportQuery, fmt.Sprintf(format, args...))
}

func parseRange(v url.Values, fromKey, toKey string) (DateRange, error) {
	from, err := time.Parse(DateLayout, v.Get(fromKey))
	if err != nil {
		return DateRange{}, Invalid("%s must be YYYY-MM-DD", fromKey)
	}
	to, err := time.Parse(DateLayout, v.Get(toKey))
	if err != nil {
		return DateRange{}, Invalid("%s must be YYYY-MM-DD", toKey)
	}
	if to.Before(from) {
		return DateRange{}, Invalid("%s must not precede %s", toKey, fromKey)
	}
	if !to.Before(from.AddDate(maxRangeYears, 0, 0)) {
		return DateRange{}, Invalid("a range spans at most %d years", maxRangeYears)
	}
	return DateRange{From: from, To: to}, nil
}

func Parse(v url.Values) (Query, error) {
	var q Query
	var err error
	if q.Range, err = parseRange(v, "from", "to"); err != nil {
		return q, err
	}

	hasFrom, hasTo := v.Get("compare_from") != "", v.Get("compare_to") != ""
	if hasFrom != hasTo {
		return q, Invalid("compare_from and compare_to come together")
	}
	if hasFrom {
		if q.Compare, err = parseRange(v, "compare_from", "compare_to"); err != nil {
			return q, err
		}
		q.HasCompare = true
	}

	q.Granularity = GranularityMon
	if days := int(q.Range.To.Sub(q.Range.From)/(24*time.Hour)) + 1; days <= dayBucketMaxLen {
		q.Granularity = GranularityDay
	}

	if raw := v.Get("brand_id"); raw != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			return q, Invalid("brand_id is not a UUID")
		}
		q.BrandID = &id
	}
	if raw := v.Get("partner_id"); raw != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			return q, Invalid("partner_id is not a UUID")
		}
		q.PartnerID = &id
	}
	q.State = strings.TrimSpace(v.Get("state"))
	q.Client = strings.TrimSpace(v.Get("client"))
	return q, nil
}

func ParsePage(v url.Values) (int, error) {
	raw := v.Get("page")
	if raw == "" {
		return 1, nil
	}
	page, err := strconv.Atoi(raw)
	if err != nil || page < 1 || page > maxPage {
		return 0, Invalid("page must be between 1 and %d", maxPage)
	}
	return page, nil
}

// The dates a dense series runs over: every day, or every month keyed by its first day.
func BucketDates(r DateRange, granularity string) []string {
	var out []string
	if granularity == GranularityMon {
		cur := time.Date(r.From.Year(), r.From.Month(), 1, 0, 0, 0, 0, time.UTC)
		for !cur.After(r.To) {
			out = append(out, cur.Format(DateLayout))
			cur = cur.AddDate(0, 1, 0)
		}
		return out
	}
	for cur := r.From; !cur.After(r.To); cur = cur.AddDate(0, 0, 1) {
		out = append(out, cur.Format(DateLayout))
	}
	return out
}
