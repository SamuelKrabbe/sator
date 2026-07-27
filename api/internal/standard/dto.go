package standard

import (
	"time"

	"github.com/google/uuid"
)

type CreateStandardRequest struct {
	Name           string     `json:"name"`
	Source         string     `json:"source"`
	FromStandardID *uuid.UUID `json:"from_standard_id"`
}

type UpdateStandardRequest struct {
	Name   *string `json:"name"`
	Detach *bool   `json:"detach"`
}

type SetPmsRequest struct {
	Pms float64 `json:"pms"`
}

type SharingBrandResponse struct {
	BrandID   uuid.UUID `json:"brand_id"`
	BrandName string    `json:"brand_name"`
}

type StandardResponse struct {
	ID             uuid.UUID              `json:"id"`
	PartnerBrandID uuid.UUID              `json:"partner_brand_id"`
	Name           string                 `json:"name"`
	SharedWith     []SharingBrandResponse `json:"shared_with"`
	CreatedAt      time.Time              `json:"created_at"`
	UpdatedAt      time.Time              `json:"updated_at"`
}

type PmsValueResponse struct {
	CultivarID   uuid.UUID `json:"cultivar_id"`
	CultivarName string    `json:"cultivar_name"`
	Pms          *float64  `json:"pms"`
}

type StandardWithPmsResponse struct {
	ID   uuid.UUID          `json:"id"`
	Name string             `json:"name"`
	Pms  map[string]float64 `json:"pms"`
}

type StandardWithBrandResponse struct {
	ID             uuid.UUID `json:"id"`
	PartnerBrandID uuid.UUID `json:"partner_brand_id"`
	Name           string    `json:"name"`
	BrandName      string    `json:"brand_name"`
}
