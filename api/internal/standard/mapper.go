package standard

import (
	"fmt"
	"math"
	"strconv"
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

func validateStandardName(name string) error {
	if strings.TrimSpace(name) == "" {
		return myerrors.ErrStandardNameRequired
	}
	return nil
}

func validateCreateSource(mode SourceMode, from *uuid.UUID) error {
	switch mode {
	case SourceEmpty:
		return nil
	case SourceCopy, SourceShare:
		if from == nil {
			return myerrors.ErrSourceStandardRequired
		}
		return nil
	default:
		return myerrors.ErrInvalidStandardSource
	}
}

// pms_set_values.pms is NUMERIC(10,3): seven integer digits, three decimals. Refusing
// rather than rounding keeps a stored value equal to what was typed, and keeps an
// overflow from surfacing as a 500.
func validatePms(v float64) error {
	if math.IsNaN(v) || v <= 0 {
		return myerrors.ErrPmsNotPositive
	}
	if v >= 1e7 {
		return myerrors.ErrPmsOutOfRange
	}
	// The shortest round-trip form is what the client sent, free of binary noise.
	if _, frac, ok := strings.Cut(strconv.FormatFloat(v, 'f', -1, 64), "."); ok && len(frac) > 3 {
		return myerrors.ErrPmsTooPrecise
	}
	return nil
}

// ToNumeric goes through the decimal string form rather than a float scan so
// the stored value matches what the admin typed at NUMERIC(10,3).
func ToNumeric(v float64) (pgtype.Numeric, error) {
	var n pgtype.Numeric
	if err := n.Scan(fmt.Sprintf("%.3f", v)); err != nil {
		return pgtype.Numeric{}, fmt.Errorf("converting %v to numeric: %w", v, err)
	}
	return n, nil
}

func NumericToFloat(n pgtype.Numeric) *float64 {
	if !n.Valid {
		return nil
	}
	f, err := n.Float64Value()
	if err != nil || !f.Valid {
		return nil
	}
	return &f.Float64
}

func FromDB(s sqlc.BrandStandard) StandardModel {
	return StandardModel{
		ID:        s.ID,
		BrandID:   s.BrandID,
		PmsSetID:  s.PmsSetID,
		Name:      s.Name,
		CreatedBy: s.CreatedBy,
		UpdatedBy: s.UpdatedBy,
		CreatedAt: s.CreatedAt,
		UpdatedAt: s.UpdatedAt,
	}
}

func ToStandardResponse(m StandardWithSharingModel) StandardResponse {
	shared := make([]SharingBrandResponse, 0, len(m.SharedWith))
	for _, b := range m.SharedWith {
		shared = append(shared, SharingBrandResponse{BrandID: b.BrandID, BrandName: b.BrandName})
	}
	return StandardResponse{
		ID:         m.ID,
		BrandID:    m.BrandID,
		Name:       m.Name,
		SharedWith: shared,
		CreatedAt:  m.CreatedAt,
		UpdatedAt:  m.UpdatedAt,
	}
}

func ToPmsValueResponses(values []PmsValueModel) []PmsValueResponse {
	out := make([]PmsValueResponse, 0, len(values))
	for _, v := range values {
		out = append(out, PmsValueResponse{
			CultivarID:   v.CultivarID,
			CultivarName: v.CultivarName,
			Pms:          v.Pms,
		})
	}
	return out
}

func ToStandardWithPmsResponses(models []StandardWithPmsModel) []StandardWithPmsResponse {
	out := make([]StandardWithPmsResponse, 0, len(models))
	for _, m := range models {
		pms := make(map[string]float64, len(m.Pms))
		for cultivarID, v := range m.Pms {
			pms[cultivarID.String()] = v
		}
		out = append(out, StandardWithPmsResponse{ID: m.ID, Name: m.Name, Pms: pms})
	}
	return out
}

func ToStandardWithBrandResponses(models []StandardWithBrandModel) []StandardWithBrandResponse {
	out := make([]StandardWithBrandResponse, 0, len(models))
	for _, m := range models {
		out = append(out, StandardWithBrandResponse{
			ID:        m.ID,
			BrandID:   m.BrandID,
			Name:      m.Name,
			BrandName: m.BrandName,
		})
	}
	return out
}
