package negotiation

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

const (
	maxNameRunes     = 200
	maxCalculation   = 16 * 1024
	maxAreaHa        = 1_000_000
	maxVolumeKg      = 1e9
	maxValue         = 1e12
	maxQueueAge      = 30 * 24 * time.Hour
	kindCalculation  = "calculation"
	kindComparison   = "comparison"
	deliveryShared   = "shared"
	deliveryDownload = "downloaded"
)

func invalid(format string, args ...any) error {
	return fmt.Errorf("%w: %s", myerrors.ErrInvalidNegotiation, fmt.Sprintf(format, args...))
}

// Returns the request cleaned: names trimmed, items in position order, no-area items
// zeroed and delivered_at clamped, since a wrong device clock must not lose the record.
func validateCreate(req CreateNegotiationRequest, now time.Time) (CreateNegotiationRequest, error) {
	if req.ID == uuid.Nil {
		return req, invalid("id is required")
	}
	if req.Kind != kindCalculation && req.Kind != kindComparison {
		return req, invalid("kind must be calculation or comparison")
	}
	if req.Delivery != deliveryShared && req.Delivery != deliveryDownload {
		return req, invalid("delivery must be shared or downloaded")
	}
	if req.Currency != "BRL" && req.Currency != "USD" {
		return req, invalid("currency must be BRL or USD")
	}
	if req.DeliveredAt.IsZero() {
		return req, invalid("delivered_at is required")
	}

	var err error
	if req.ClientName, err = cleanName("client_name", req.ClientName); err != nil {
		return req, err
	}
	if req.FarmName, err = cleanName("farm_name", req.FarmName); err != nil {
		return req, err
	}

	if req.DeliveredAt.After(now) {
		req.DeliveredAt = now
	}
	if oldest := now.Add(-maxQueueAge); req.DeliveredAt.Before(oldest) {
		req.DeliveredAt = oldest
	}

	items := slices.Clone(req.Items)
	slices.SortFunc(items, func(a, b CreateItemRequest) int { return int(a.Position) - int(b.Position) })
	want := 1
	if req.Kind == kindComparison {
		want = 2
	}
	if len(items) != want {
		return req, invalid("a %s carries %d item(s)", req.Kind, want)
	}
	for i := range items {
		if int(items[i].Position) != i {
			return req, invalid("item positions must be 0..%d", want-1)
		}
		if items[i], err = cleanItem(items[i]); err != nil {
			return req, err
		}
	}
	req.Items = items
	return req, nil
}

func cleanItem(it CreateItemRequest) (CreateItemRequest, error) {
	var err error
	if it.CultivarName, err = cleanName("cultivar_name", it.CultivarName); err != nil {
		return it, err
	}
	if it.CultivarName == "" {
		return it, invalid("cultivar_name is required")
	}
	for field, p := range map[string]*string{
		"standard_ref":      &it.StandardRef,
		"standard_name":     &it.StandardName,
		"plantation_method": &it.PlantationMethod,
		"quantity_mode":     &it.QuantityMode,
	} {
		if *p, err = cleanName(field, *p); err != nil {
			return it, err
		}
	}

	if it.AreaHa != nil {
		if err := checkBounded("area_ha", *it.AreaHa, maxAreaHa); err != nil {
			return it, err
		}
		if *it.AreaHa == 0 {
			it.AreaHa = nil
		}
	}
	if err := checkBounded("volume_kg", it.VolumeKg, maxVolumeKg); err != nil {
		return it, err
	}
	if err := checkBounded("value", it.Value, maxValue); err != nil {
		return it, err
	}
	// "Sem área" is defined as zero volume and zero value, whatever the device sent.
	if it.AreaHa == nil {
		it.VolumeKg, it.Value = 0, 0
	}

	raw := bytes.TrimSpace(it.Calculation)
	if len(raw) == 0 || raw[0] != '{' || !json.Valid(raw) {
		return it, invalid("calculation must be a JSON object")
	}
	if len(raw) > maxCalculation {
		return it, invalid("calculation exceeds %d bytes", maxCalculation)
	}
	it.Calculation = raw
	return it, nil
}

func cleanName(field, v string) (string, error) {
	v = strings.TrimSpace(v)
	if utf8.RuneCountInString(v) > maxNameRunes {
		return "", invalid("%s exceeds %d characters", field, maxNameRunes)
	}
	return v, nil
}

func checkBounded(field string, v, max float64) error {
	if math.IsNaN(v) || math.IsInf(v, 0) || v < 0 || v > max {
		return invalid("%s must be between 0 and %g", field, max)
	}
	return nil
}
