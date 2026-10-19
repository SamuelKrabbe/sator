package negotiation

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type Totals struct {
	Count    int64   `json:"count"`
	VolumeKg float64 `json:"volume_kg"`
	ValueBRL float64 `json:"value_brl"`
	ValueUSD float64 `json:"value_usd"`
	NoArea   int64   `json:"no_area"`
	// Null for anyone but a superuser: it counts client names.
	Clients *int64 `json:"clients"`
}

type Bucket struct {
	Date     string  `json:"date"`
	Count    int64   `json:"count"`
	VolumeKg float64 `json:"volume_kg"`
	ValueBRL float64 `json:"value_brl"`
	ValueUSD float64 `json:"value_usd"`
	NoArea   int64   `json:"no_area"`
}

type SummaryResponse struct {
	Totals        Totals   `json:"totals"`
	CompareTotals Totals   `json:"compare_totals"`
	Series        []Bucket `json:"series"`
	CompareSeries []Bucket `json:"compare_series"`
	Granularity   string   `json:"granularity"`
}

type CompareValues struct {
	Count    int64   `json:"count"`
	VolumeKg float64 `json:"volume_kg"`
	ValueBRL float64 `json:"value_brl"`
	ValueUSD float64 `json:"value_usd"`
}

type BreakdownRow struct {
	Key      string        `json:"key"`
	Label    string        `json:"label"`
	State    string        `json:"state"`
	Count    int64         `json:"count"`
	VolumeKg float64       `json:"volume_kg"`
	ValueBRL float64       `json:"value_brl"`
	ValueUSD float64       `json:"value_usd"`
	NoArea   int64         `json:"no_area"`
	LastAt   time.Time     `json:"last_at"`
	Compare  CompareValues `json:"compare"`
}

type BreakdownResponse struct {
	Rows      []BreakdownRow `json:"rows"`
	TotalRows int64          `json:"total_rows"`
}

type ListRow struct {
	ID            uuid.UUID `json:"id"`
	DeliveredAt   time.Time `json:"delivered_at"`
	ClientName    string    `json:"client_name"`
	FarmName      string    `json:"farm_name"`
	Kind          string    `json:"kind"`
	Delivery      string    `json:"delivery"`
	Format        string    `json:"format"`
	CultivarNames []string  `json:"cultivar_names"`
	// delivered_at is the quote's first send; sends counts every PDF or summary of it.
	Sends           int64     `json:"sends"`
	LastDeliveredAt time.Time `json:"last_delivered_at"`
	PartnerName     string    `json:"partner_name"`
	BrandName       string    `json:"brand_name"`
	Code            string    `json:"code"`
	City            string    `json:"city"`
	State           string    `json:"state"`
	VolumeKg        float64   `json:"volume_kg"`
	Value           float64   `json:"value"`
	Currency        string    `json:"currency"`
}

type ListResponse struct {
	Rows      []ListRow `json:"rows"`
	TotalRows int64     `json:"total_rows"`
}

type DetailItem struct {
	Position         int16           `json:"position"`
	CultivarName     string          `json:"cultivar_name"`
	StandardRef      string          `json:"standard_ref"`
	StandardName     string          `json:"standard_name"`
	PlantationMethod string          `json:"plantation_method"`
	QuantityMode     string          `json:"quantity_mode"`
	AreaHa           *float64        `json:"area_ha"`
	VolumeKg         float64         `json:"volume_kg"`
	Value            float64         `json:"value"`
	Calculation      json.RawMessage `json:"calculation"`
}

type DetailResponse struct {
	ID             uuid.UUID    `json:"id"`
	PartnerBrandID *uuid.UUID   `json:"partner_brand_id"`
	PartnerID      *uuid.UUID   `json:"partner_id"`
	BrandID        *uuid.UUID   `json:"brand_id"`
	Code           string       `json:"code"`
	PartnerName    string       `json:"partner_name"`
	BrandName      string       `json:"brand_name"`
	Kind           string       `json:"kind"`
	Delivery       string       `json:"delivery"`
	Format         string       `json:"format"`
	Currency       string       `json:"currency"`
	ClientName     string       `json:"client_name"`
	FarmName       string       `json:"farm_name"`
	City           string       `json:"city"`
	State          string       `json:"state"`
	Country        string       `json:"country"`
	DeliveredAt    time.Time    `json:"delivered_at"`
	ReceivedAt     time.Time    `json:"received_at"`
	AnonymizedAt   *time.Time   `json:"anonymized_at"`
	Sends          int64        `json:"sends"`
	Items          []DetailItem `json:"items"`
	Deliveries     []Delivery   `json:"deliveries"`
}

type Delivery struct {
	ID          uuid.UUID `json:"id"`
	Format      string    `json:"format"`
	Delivery    string    `json:"delivery"`
	DeliveredAt time.Time `json:"delivered_at"`
}

type AnonymizeResponse struct {
	Count int64 `json:"count"`
}
