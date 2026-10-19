package negotiation

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/reportquery"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// Read from the database on every call, never from the JWT claim: a demotion must end
// access to client names at once, not when the token expires.
func (s *Service) isSuperuser(ctx context.Context, actorID uuid.UUID) (bool, error) {
	u, err := s.q.GetUserByID(ctx, actorID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, fmt.Errorf("reading user for superuser check: %w", err)
	}
	return u.IsSuperuser, nil
}

func (s *Service) requireSuperuser(ctx context.Context, actorID uuid.UUID) error {
	ok, err := s.isSuperuser(ctx, actorID)
	if err != nil {
		return err
	}
	if !ok {
		return myerrors.ErrForbidden
	}
	return nil
}

func pgDate(t time.Time) pgtype.Date { return pgtype.Date{Time: t, Valid: true} }

func optString(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func totalsFrom(r sqlc.GetNegotiationTotalsRow, superuser bool) Totals {
	t := Totals{
		Count: r.Count, VolumeKg: r.VolumeKg, ValueBRL: r.ValueBrl,
		ValueUSD: r.ValueUsd, NoArea: r.NoArea,
	}
	if superuser {
		t.Clients = &r.Clients
	}
	return t
}

func (s *Service) totals(ctx context.Context, rng reportquery.DateRange, q reportquery.Query, superuser bool) (Totals, error) {
	row, err := s.q.GetNegotiationTotals(ctx, sqlc.GetNegotiationTotalsParams{
		FromDate: pgDate(rng.From), ToDate: pgDate(rng.To),
		BrandID: q.BrandID, PartnerID: q.PartnerID,
		State: optString(q.State), Client: optString(q.Client),
	})
	if err != nil {
		return Totals{}, fmt.Errorf("reading negotiation totals: %w", err)
	}
	return totalsFrom(row, superuser), nil
}

func (s *Service) series(ctx context.Context, rng reportquery.DateRange, q reportquery.Query) ([]Bucket, error) {
	rows, err := s.q.ListNegotiationSeries(ctx, sqlc.ListNegotiationSeriesParams{
		Granularity: q.Granularity,
		FromDate:    pgDate(rng.From), ToDate: pgDate(rng.To),
		BrandID: q.BrandID, PartnerID: q.PartnerID,
		State: optString(q.State), Client: optString(q.Client),
	})
	if err != nil {
		return nil, fmt.Errorf("reading negotiation series: %w", err)
	}
	found := make(map[string]Bucket, len(rows))
	for _, r := range rows {
		date := r.Bucket.Time.Format(reportquery.DateLayout)
		found[date] = Bucket{
			Date: date, Count: r.Count, VolumeKg: r.VolumeKg,
			ValueBRL: r.ValueBrl, ValueUSD: r.ValueUsd, NoArea: r.NoArea,
		}
	}
	return fillBuckets(rng, q.Granularity, found), nil
}

func (s *Service) Summary(ctx context.Context, actorID uuid.UUID, q reportquery.Query) (SummaryResponse, error) {
	superuser, err := s.isSuperuser(ctx, actorID)
	if err != nil {
		return SummaryResponse{}, err
	}
	if q.Client != "" && !superuser {
		return SummaryResponse{}, myerrors.ErrForbidden
	}

	resp := SummaryResponse{Granularity: q.Granularity, CompareSeries: []Bucket{}}
	if resp.Totals, err = s.totals(ctx, q.Range, q, superuser); err != nil {
		return SummaryResponse{}, err
	}
	if resp.Series, err = s.series(ctx, q.Range, q); err != nil {
		return SummaryResponse{}, err
	}
	resp.CompareTotals = totalsFrom(sqlc.GetNegotiationTotalsRow{}, superuser)
	if q.HasCompare {
		if resp.CompareTotals, err = s.totals(ctx, q.Compare, q, superuser); err != nil {
			return SummaryResponse{}, err
		}
		if resp.CompareSeries, err = s.series(ctx, q.Compare, q); err != nil {
			return SummaryResponse{}, err
		}
	}
	return resp, nil
}

func (s *Service) breakdown(
	ctx context.Context, rng reportquery.DateRange, q BreakdownQuery, keys []string, limit, offset int,
) ([]sqlc.ListNegotiationBreakdownRow, error) {
	rows, err := s.q.ListNegotiationBreakdown(ctx, sqlc.ListNegotiationBreakdownParams{
		Dimension: q.Dimension, Sort: q.Sort, Keys: keys,
		FromDate: pgDate(rng.From), ToDate: pgDate(rng.To),
		BrandID: q.BrandID, PartnerID: q.PartnerID,
		State: optString(q.State), Client: optString(q.Client),
		PageLimit: int32(limit), PageOffset: int32(offset),
	})
	if err != nil {
		return nil, fmt.Errorf("reading negotiation breakdown: %w", err)
	}
	return rows, nil
}

func (s *Service) Breakdown(ctx context.Context, actorID uuid.UUID, q BreakdownQuery) (BreakdownResponse, error) {
	if q.Dimension == "client" || q.Client != "" {
		if err := s.requireSuperuser(ctx, actorID); err != nil {
			return BreakdownResponse{}, err
		}
	}

	rows, err := s.breakdown(ctx, q.Range, q, nil, reportquery.PageSize, (q.Page-1)*reportquery.PageSize)
	if err != nil {
		return BreakdownResponse{}, err
	}

	resp := BreakdownResponse{Rows: make([]BreakdownRow, len(rows))}
	keys := make([]string, len(rows))
	for i, r := range rows {
		keys[i] = r.Key
		resp.TotalRows = r.TotalRows
		resp.Rows[i] = BreakdownRow{
			Key: r.Key, Label: r.Label, State: r.State, Count: r.Count,
			VolumeKg: r.VolumeKg, ValueBRL: r.ValueBrl, ValueUSD: r.ValueUsd,
			NoArea: r.NoArea, LastAt: r.LastAt,
		}
	}

	if q.HasCompare && len(keys) > 0 {
		prev, err := s.breakdown(ctx, q.Compare, q, keys, len(keys), 0)
		if err != nil {
			return BreakdownResponse{}, err
		}
		byKey := make(map[string]CompareValues, len(prev))
		for _, r := range prev {
			byKey[r.Key] = CompareValues{Count: r.Count, VolumeKg: r.VolumeKg, ValueBRL: r.ValueBrl, ValueUSD: r.ValueUsd}
		}
		for i := range resp.Rows {
			resp.Rows[i].Compare = byKey[resp.Rows[i].Key]
		}
	}
	return resp, nil
}

func (s *Service) List(ctx context.Context, actorID uuid.UUID, q reportquery.Query, page int) (ListResponse, error) {
	if err := s.requireSuperuser(ctx, actorID); err != nil {
		return ListResponse{}, err
	}
	rows, err := s.q.ListNegotiations(ctx, sqlc.ListNegotiationsParams{
		FromDate: pgDate(q.Range.From), ToDate: pgDate(q.Range.To),
		BrandID: q.BrandID, PartnerID: q.PartnerID,
		State: optString(q.State), Client: optString(q.Client),
		PageLimit: reportquery.PageSize, PageOffset: int32((page - 1) * reportquery.PageSize),
	})
	if err != nil {
		return ListResponse{}, fmt.Errorf("listing negotiations: %w", err)
	}
	resp := ListResponse{Rows: make([]ListRow, len(rows))}
	for i, r := range rows {
		resp.TotalRows = r.TotalRows
		resp.Rows[i] = ListRow{
			ID: r.ID, DeliveredAt: r.DeliveredAt, ClientName: r.ClientName, FarmName: r.FarmName,
			Kind: r.Kind, Delivery: r.Delivery, Format: r.Format, CultivarNames: r.CultivarNames,
			Sends: r.Sends, LastDeliveredAt: r.LastDeliveredAt,
			PartnerName: r.PartnerName, BrandName: r.BrandName, Code: r.Code,
			City: r.SellerCity, State: r.SellerState,
			VolumeKg: r.VolumeKg, Value: r.Value, Currency: r.Currency,
		}
	}
	return resp, nil
}

func (s *Service) Export(ctx context.Context, actorID uuid.UUID, q reportquery.Query) ([]sqlc.ListNegotiationExportRowsRow, error) {
	if err := s.requireSuperuser(ctx, actorID); err != nil {
		return nil, err
	}
	rows, err := s.q.ListNegotiationExportRows(ctx, sqlc.ListNegotiationExportRowsParams{
		FromDate: pgDate(q.Range.From), ToDate: pgDate(q.Range.To),
		BrandID: q.BrandID, PartnerID: q.PartnerID,
		State: optString(q.State), Client: optString(q.Client),
	})
	if err != nil {
		return nil, fmt.Errorf("exporting negotiations: %w", err)
	}
	return rows, nil
}

func (s *Service) Detail(ctx context.Context, actorID, id uuid.UUID) (DetailResponse, error) {
	if err := s.requireSuperuser(ctx, actorID); err != nil {
		return DetailResponse{}, err
	}
	n, err := s.q.GetNegotiationQuote(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return DetailResponse{}, myerrors.ErrNegotiationNotFound
		}
		return DetailResponse{}, fmt.Errorf("reading negotiation: %w", err)
	}
	items, err := s.q.ListNegotiationItems(ctx, n.ID)
	if err != nil {
		return DetailResponse{}, fmt.Errorf("reading negotiation items: %w", err)
	}
	sends, err := s.q.ListQuoteSends(ctx, n.ID)
	if err != nil {
		return DetailResponse{}, fmt.Errorf("reading negotiation sends: %w", err)
	}

	resp := DetailResponse{
		ID: n.ID, PartnerBrandID: n.PartnerBrandID, PartnerID: n.PartnerID, BrandID: n.BrandID,
		Code: n.Code, PartnerName: n.PartnerName, BrandName: n.BrandName,
		Kind: n.Kind, Delivery: n.Delivery, Format: n.Format, Currency: n.Currency,
		ClientName: n.ClientName, FarmName: n.FarmName,
		City: n.SellerCity, State: n.SellerState, Country: n.SellerCountry,
		DeliveredAt: n.DeliveredAt, ReceivedAt: n.ReceivedAt, AnonymizedAt: n.AnonymizedAt,
		Sends: n.Sends, Items: make([]DetailItem, len(items)), Deliveries: make([]Delivery, len(sends)),
	}
	for i, d := range sends {
		resp.Deliveries[i] = Delivery{ID: d.ID, Format: d.Format, Delivery: d.Delivery, DeliveredAt: d.DeliveredAt}
	}
	for i, it := range items {
		var area *float64
		if it.HasArea {
			a := it.AreaHa
			area = &a
		}
		resp.Items[i] = DetailItem{
			Position: it.Position, CultivarName: it.CultivarName, StandardRef: it.StandardRef,
			StandardName: it.StandardName, PlantationMethod: it.PlantationMethod,
			QuantityMode: it.QuantityMode, AreaHa: area, VolumeKg: it.VolumeKg,
			Value: it.Value, Calculation: it.Calculation,
		}
	}
	return resp, nil
}

func (s *Service) Anonymize(ctx context.Context, actorID, id uuid.UUID) error {
	if err := s.requireSuperuser(ctx, actorID); err != nil {
		return err
	}
	_, err := s.anonymize(ctx, actorID, "negotiation_anonymized", func(qtx *sqlc.Queries) (int64, error) {
		n, err := qtx.AnonymizeNegotiation(ctx, id)
		if err == nil && n == 0 {
			return 0, myerrors.ErrNegotiationNotFound
		}
		return n, err
	})
	return err
}

func (s *Service) AnonymizeClient(ctx context.Context, actorID uuid.UUID, client string) (int64, error) {
	if err := s.requireSuperuser(ctx, actorID); err != nil {
		return 0, err
	}
	if client == "" {
		return 0, reportquery.Invalid("client is required")
	}
	return s.anonymize(ctx, actorID, "negotiations_anonymized", func(qtx *sqlc.Queries) (int64, error) {
		return qtx.AnonymizeNegotiationsByClient(ctx, client)
	})
}

// The write and its event share one transaction; nothing is announced when no row changed.
func (s *Service) anonymize(
	ctx context.Context, actorID uuid.UUID, eventType string, write func(*sqlc.Queries) (int64, error),
) (int64, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return 0, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	qtx := sqlc.New(tx)

	count, err := write(qtx)
	if err != nil {
		if errors.Is(err, myerrors.ErrNegotiationNotFound) {
			return 0, err
		}
		return 0, fmt.Errorf("anonymising negotiations: %w", err)
	}
	if count == 0 {
		return 0, nil
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: eventType, Entity: eventEntity, CreatedBy: actorID,
	})
	if err != nil {
		return 0, fmt.Errorf("creating event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, fmt.Errorf("committing transaction: %w", err)
	}
	s.e.Broadcast(event)
	return count, nil
}

func actorOf(w http.ResponseWriter, r *http.Request) (uuid.UUID, bool) {
	id, err := auth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return uuid.Nil, false
	}
	return id, true
}

func fail(w http.ResponseWriter, err error) {
	helpers.WriteError(w, myerrors.HTTPStatus(err), err)
}

func (h *Handler) Summary(w http.ResponseWriter, r *http.Request) {
	actor, ok := actorOf(w, r)
	if !ok {
		return
	}
	q, err := reportquery.Parse(r.URL.Query())
	if err != nil {
		fail(w, err)
		return
	}
	resp, err := h.s.Summary(r.Context(), actor, q)
	if err != nil {
		fail(w, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, resp)
}

func (h *Handler) Breakdown(w http.ResponseWriter, r *http.Request) {
	actor, ok := actorOf(w, r)
	if !ok {
		return
	}
	q, err := parseBreakdownQuery(r.URL.Query())
	if err != nil {
		fail(w, err)
		return
	}
	resp, err := h.s.Breakdown(r.Context(), actor, q)
	if err != nil {
		fail(w, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, resp)
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	actor, ok := actorOf(w, r)
	if !ok {
		return
	}
	q, err := reportquery.Parse(r.URL.Query())
	if err != nil {
		fail(w, err)
		return
	}
	page, err := reportquery.ParsePage(r.URL.Query())
	if err != nil {
		fail(w, err)
		return
	}
	resp, err := h.s.List(r.Context(), actor, q, page)
	if err != nil {
		fail(w, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, resp)
}

func (h *Handler) Export(w http.ResponseWriter, r *http.Request) {
	actor, ok := actorOf(w, r)
	if !ok {
		return
	}
	q, err := reportquery.Parse(r.URL.Query())
	if err != nil {
		fail(w, err)
		return
	}
	rows, err := h.s.Export(r.Context(), actor, q)
	if err != nil {
		fail(w, err)
		return
	}

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(
		`attachment; filename="negociacoes-%s-%s.csv"`, q.Range.From.Format(reportquery.DateLayout), q.Range.To.Format(reportquery.DateLayout),
	))
	if err := writeCSV(w, exportHeader, exportRecords(rows)); err != nil {
		// Headers are already out; the truncated body is all the caller can be left with.
		h.s.logger.Error("negotiation: writing csv export failed", "error", err)
	}
}

func (h *Handler) Detail(w http.ResponseWriter, r *http.Request) {
	actor, ok := actorOf(w, r)
	if !ok {
		return
	}
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		fail(w, myerrors.ErrInvalidID)
		return
	}
	resp, err := h.s.Detail(r.Context(), actor, id)
	if err != nil {
		fail(w, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, resp)
}

func (h *Handler) Anonymize(w http.ResponseWriter, r *http.Request) {
	actor, ok := actorOf(w, r)
	if !ok {
		return
	}
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		fail(w, myerrors.ErrInvalidID)
		return
	}
	if err := h.s.Anonymize(r.Context(), actor, id); err != nil {
		fail(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) AnonymizeClient(w http.ResponseWriter, r *http.Request) {
	actor, ok := actorOf(w, r)
	if !ok {
		return
	}
	count, err := h.s.AnonymizeClient(r.Context(), actor, r.URL.Query().Get("client"))
	if err != nil {
		fail(w, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, AnonymizeResponse{Count: count})
}
