package usage

import (
	"time"

	"github.com/google/uuid"
)

type PingRequest struct {
	DeviceID uuid.UUID `json:"device_id"`
}

// ActiveDevices is null when the range reaches past the raw window: devices are counted
// only from raw rows, and the rollups keep no device.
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

// Rollup and CompareRollup say that a range's early part was read in whole months, so a
// range that starts mid-month is overstated and the UI should say so.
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

// Compare is null for the device_type and os dimensions when the comparison range reaches
// past the raw window: those exist nowhere but in raw rows, so there is nothing to compare.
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
