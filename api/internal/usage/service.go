package usage

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/loginanalytics"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/reportquery"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

type Service struct {
	q      sqlc.Querier
	geo    loginanalytics.GeoLookuper
	logger *slog.Logger
}

func NewService(q sqlc.Querier, geo loginanalytics.GeoLookuper, logger *slog.Logger) *Service {
	return &Service{q: q, geo: geo, logger: logger}
}

// Ping é uma instrução só, sem transação: o ping não muda entidade, então não há evento para commitar
// nem broadcast. As consultas vêm antes para a escrita ser a mais curta possível.
func (s *Service) Ping(ctx context.Context, partnerBrandID, deviceID uuid.UUID, ip, userAgent string) error {
	if deviceID == uuid.Nil {
		return fmt.Errorf("%w: device_id is required", myerrors.ErrInvalidUsagePing)
	}

	city, state, country, err := s.geo.Lookup(ip)
	if err != nil {
		s.logger.Error("usage: geo lookup failed, storing empty location", "error", err)
		city, state, country = "", "", ""
	}
	browser, os, deviceType := loginanalytics.ParseUserAgent(userAgent)

	n, err := s.q.UpsertUsageDay(ctx, sqlc.UpsertUsageDayParams{
		PartnerBrandID: partnerBrandID, DeviceID: deviceID,
		GeoCity: city, GeoState: state, GeoCountry: country,
		Browser: browser, Os: os, DeviceType: deviceType,
	})
	if err != nil {
		return fmt.Errorf("recording usage: %w", err)
	}
	if n == 0 {
		return myerrors.ErrPartnerBrandNotFound
	}
	return nil
}

func dateOf(r *reportquery.DateRange, end bool) pgtype.Date {
	if r == nil {
		return pgtype.Date{}
	}
	if end {
		return pgtype.Date{Time: r.To, Valid: true}
	}
	return pgtype.Date{Time: r.From, Valid: true}
}

func optString(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// Os dois stores que um intervalo lê; qualquer um é nil quando o intervalo não tem dia nele.
type plan struct{ roll, raw *reportquery.DateRange }

func (p plan) hasRollup() bool { return p.roll != nil }

func (s *Service) planFor(ctx context.Context, r reportquery.DateRange) (plan, error) {
	cutoff, err := s.q.GetUsageRawCutoff(ctx)
	if err != nil {
		return plan{}, fmt.Errorf("reading the raw window cutoff: %w", err)
	}
	roll, raw := splitBySource(r, cutoff.Time)
	return plan{roll: roll, raw: raw}, nil
}

type aggregateArgs struct {
	dimension, granularity, sort string
	keys                         []string
	limit, offset                int
}

func (s *Service) aggregate(
	ctx context.Context, p plan, q reportquery.Query, a aggregateArgs,
) ([]sqlc.ListUsageAggregatesRow, error) {
	rows, err := s.q.ListUsageAggregates(ctx, sqlc.ListUsageAggregatesParams{
		Dimension: a.dimension, Granularity: a.granularity, Sort: a.sort, Keys: a.keys,
		PageLimit: int32(a.limit), PageOffset: int32(a.offset),
		RawFrom: dateOf(p.raw, false), RawTo: dateOf(p.raw, true),
		RollFrom: dateOf(p.roll, false), RollTo: dateOf(p.roll, true),
		BrandID: q.BrandID, PartnerID: q.PartnerID, State: optString(q.State),
	})
	if err != nil {
		return nil, fmt.Errorf("reading usage: %w", err)
	}
	return rows, nil
}

// Os mesmos filtros do relatório de uso, para o scorecard linkar uma lista de negociações equivalente.
func (s *Service) deliveriesSent(
	ctx context.Context, r reportquery.DateRange, q reportquery.Query,
) (pdfs, summaries int64, err error) {
	row, err := s.q.GetNegotiationDeliveryCounts(ctx, sqlc.GetNegotiationDeliveryCountsParams{
		FromDate: pgtype.Date{Time: r.From, Valid: true}, ToDate: pgtype.Date{Time: r.To, Valid: true},
		BrandID: q.BrandID, PartnerID: q.PartnerID, State: optString(q.State),
	})
	if err != nil {
		return 0, 0, fmt.Errorf("counting negotiations: %w", err)
	}
	return row.Pdfs, row.Summaries, nil
}

func deviceCount(p plan, n int64) *int64 {
	if p.hasRollup() {
		return nil
	}
	return &n
}

func (s *Service) totals(ctx context.Context, r reportquery.DateRange, q reportquery.Query) (Totals, bool, error) {
	p, err := s.planFor(ctx, r)
	if err != nil {
		return Totals{}, false, err
	}
	rows, err := s.aggregate(ctx, p, q, aggregateArgs{dimension: "none", granularity: "none", sort: "days_of_use", limit: 1})
	if err != nil {
		return Totals{}, false, err
	}
	var t Totals
	var devices int64
	if len(rows) > 0 {
		t.ActiveCodes, t.DaysOfUse, devices = rows[0].ActiveCodes, rows[0].DaysOfUse, rows[0].Devices
	}
	t.ActiveDevices = deviceCount(p, devices)
	if t.PDFsSent, t.SummariesSent, err = s.deliveriesSent(ctx, r, q); err != nil {
		return Totals{}, false, err
	}
	return t, p.hasRollup(), nil
}

func (s *Service) series(
	ctx context.Context, r reportquery.DateRange, q reportquery.Query, granularity string,
) ([]Bucket, error) {
	p, err := s.planFor(ctx, r)
	if err != nil {
		return nil, err
	}
	rows, err := s.aggregate(ctx, p, q, aggregateArgs{
		dimension: "none", granularity: granularity, sort: "days_of_use", limit: 1000,
	})
	if err != nil {
		return nil, err
	}
	found := make(map[string]Bucket, len(rows))
	for _, r := range rows {
		date := r.Bucket.Time.Format(reportquery.DateLayout)
		found[date] = Bucket{
			Date: date, ActiveCodes: r.ActiveCodes, DaysOfUse: r.DaysOfUse,
			ActiveDevices: deviceCount(p, r.Devices),
		}
	}

	dates := reportquery.BucketDates(r, granularity)
	out := make([]Bucket, len(dates))
	for i, d := range dates {
		if b, ok := found[d]; ok {
			out[i] = b
		} else {
			out[i] = Bucket{Date: d, ActiveDevices: deviceCount(p, 0)}
		}
	}
	return out, nil
}

func (s *Service) Summary(ctx context.Context, q reportquery.Query) (SummaryResponse, error) {
	primary, err := s.planFor(ctx, q.Range)
	if err != nil {
		return SummaryResponse{}, err
	}
	// Linhas consolidadas são mensais, então um intervalo que as alcança não pode ser desenhado por dia.
	granularity := q.Granularity
	if primary.hasRollup() {
		granularity = reportquery.GranularityMon
	}

	resp := SummaryResponse{Granularity: granularity, Rollup: primary.hasRollup(), CompareSeries: []Bucket{}}
	if resp.Totals, _, err = s.totals(ctx, q.Range, q); err != nil {
		return SummaryResponse{}, err
	}
	if resp.Series, err = s.series(ctx, q.Range, q, granularity); err != nil {
		return SummaryResponse{}, err
	}
	if !q.HasCompare {
		return resp, nil
	}

	if resp.CompareTotals, resp.CompareRollup, err = s.totals(ctx, q.Compare, q); err != nil {
		return SummaryResponse{}, err
	}
	// Uma linha diária não se desenha com consolidações mensais; os totais acima ainda comparam.
	if granularity == reportquery.GranularityDay && resp.CompareRollup {
		return resp, nil
	}
	if resp.CompareSeries, err = s.series(ctx, q.Compare, q, granularity); err != nil {
		return SummaryResponse{}, err
	}
	return resp, nil
}

func (s *Service) Breakdown(ctx context.Context, q BreakdownQuery) (BreakdownResponse, error) {
	primary, err := s.planFor(ctx, q.Range)
	if err != nil {
		return BreakdownResponse{}, err
	}
	if rawOnlyDimension(q.Dimension) && primary.hasRollup() {
		return BreakdownResponse{}, reportquery.Invalid("%s is available only for the last 6 months", q.Dimension)
	}

	rows, err := s.aggregate(ctx, primary, q.Query, aggregateArgs{
		dimension: q.Dimension, granularity: "none", sort: q.Sort,
		limit: reportquery.PageSize, offset: (q.Page - 1) * reportquery.PageSize,
	})
	if err != nil {
		return BreakdownResponse{}, err
	}

	resp := BreakdownResponse{Rows: make([]BreakdownRow, len(rows))}
	keys := make([]string, len(rows))
	for i, r := range rows {
		keys[i] = r.Key
		resp.TotalRows = r.TotalRows
		resp.Rows[i] = BreakdownRow{
			Key: r.Key, Label: r.Label, State: r.State, ActiveCodes: r.ActiveCodes,
			Devices: deviceCount(primary, r.Devices), DaysOfUse: r.DaysOfUse, LastSeen: r.LastSeen,
		}
	}
	if !q.HasCompare || len(keys) == 0 {
		return resp, nil
	}

	prior, err := s.planFor(ctx, q.Compare)
	if err != nil {
		return BreakdownResponse{}, err
	}
	if rawOnlyDimension(q.Dimension) && prior.hasRollup() {
		return resp, nil
	}
	prev, err := s.aggregate(ctx, prior, q.Query, aggregateArgs{
		dimension: q.Dimension, granularity: "none", sort: q.Sort, keys: keys, limit: len(keys),
	})
	if err != nil {
		return BreakdownResponse{}, err
	}
	byKey := make(map[string]CompareValues, len(prev))
	for _, r := range prev {
		byKey[r.Key] = CompareValues{ActiveCodes: r.ActiveCodes, Devices: deviceCount(prior, r.Devices), DaysOfUse: r.DaysOfUse}
	}
	for i := range resp.Rows {
		cv, ok := byKey[resp.Rows[i].Key]
		if !ok {
			cv = CompareValues{Devices: deviceCount(prior, 0)}
		}
		resp.Rows[i].Compare = &cv
	}
	return resp, nil
}

func (s *Service) Inactive(ctx context.Context, q reportquery.Query) (InactiveResponse, error) {
	p, err := s.planFor(ctx, q.Range)
	if err != nil {
		return InactiveResponse{}, err
	}
	codes, err := s.q.ListInactiveUsageCodes(ctx, sqlc.ListInactiveUsageCodesParams{
		ToDate:  pgtype.Date{Time: q.Range.To, Valid: true},
		BrandID: q.BrandID, PartnerID: q.PartnerID,
		RawFrom: dateOf(p.raw, false), RawTo: dateOf(p.raw, true),
		RollFrom: dateOf(p.roll, false), RollTo: dateOf(p.roll, true),
	})
	if err != nil {
		return InactiveResponse{}, fmt.Errorf("listing inactive codes: %w", err)
	}
	seen, err := s.q.ListUsageLastSeenByCode(ctx)
	if err != nil {
		return InactiveResponse{}, fmt.Errorf("reading last seen: %w", err)
	}
	lastSeen := make(map[uuid.UUID]*sqlc.ListUsageLastSeenByCodeRow, len(seen))
	for i := range seen {
		lastSeen[seen[i].PartnerBrandID] = &seen[i]
	}

	resp := InactiveResponse{Rows: make([]InactiveCode, len(codes))}
	for i, c := range codes {
		resp.Rows[i] = InactiveCode{ID: c.ID, PartnerName: c.PartnerName, BrandName: c.BrandName, Code: c.Code}
		if ls, ok := lastSeen[c.ID]; ok {
			t := ls.LastSeen
			resp.Rows[i].LastSeen = &t
		}
	}
	return resp, nil
}
