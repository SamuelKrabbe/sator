package usage

import (
	"time"

	"github.com/google/uuid"
)

type PingRequest struct {
	DeviceID uuid.UUID `json:"device_id"`
}

// Totals tem ActiveDevices nulo quando o intervalo passa da janela bruta: aparelhos só são
// contados nas linhas brutas, e as consolidações não guardam aparelho.
type Totals struct {
	ActiveCodes   int64  `json:"active_codes"`
	ActiveDevices *int64 `json:"active_devices"`
	DaysOfUse     int64  `json:"days_of_use"`
	PDFsSent      int64  `json:"pdfs_sent"`
	SummariesSent int64  `json:"summaries_sent"`
}

type Bucket struct {
	Date          string `json:"date"`
	ActiveCodes   int64  `json:"active_codes"`
	ActiveDevices *int64 `json:"active_devices"`
	DaysOfUse     int64  `json:"days_of_use"`
}

// SummaryResponse usa Rollup e CompareRollup para dizer que o início do intervalo foi lido em meses
// inteiros, então um intervalo que começa no meio do mês sai superestimado e a UI deve avisar.
type SummaryResponse struct {
	Totals        Totals   `json:"totals"`
	CompareTotals Totals   `json:"compare_totals"`
	Series        []Bucket `json:"series"`
	CompareSeries []Bucket `json:"compare_series"`
	Granularity   string   `json:"granularity"`
	Rollup        bool     `json:"rollup"`
	CompareRollup bool     `json:"compare_rollup"`
}

type CompareValues struct {
	ActiveCodes int64  `json:"active_codes"`
	Devices     *int64 `json:"devices"`
	DaysOfUse   int64  `json:"days_of_use"`
}

// BreakdownRow tem Compare nulo para device_type e os quando a comparação passa da janela bruta:
// essas dimensões só existem nas linhas brutas, então não há o que comparar.
type BreakdownRow struct {
	Key         string         `json:"key"`
	Label       string         `json:"label"`
	State       string         `json:"state"`
	ActiveCodes int64          `json:"active_codes"`
	Devices     *int64         `json:"devices"`
	DaysOfUse   int64          `json:"days_of_use"`
	LastSeen    time.Time      `json:"last_seen"`
	Compare     *CompareValues `json:"compare"`
}

type BreakdownResponse struct {
	Rows      []BreakdownRow `json:"rows"`
	TotalRows int64          `json:"total_rows"`
}

type InactiveCode struct {
	ID          uuid.UUID  `json:"id"`
	PartnerName string     `json:"partner_name"`
	BrandName   string     `json:"brand_name"`
	Code        string     `json:"code"`
	LastSeen    *time.Time `json:"last_seen"`
}

type InactiveResponse struct {
	Rows []InactiveCode `json:"rows"`
}
