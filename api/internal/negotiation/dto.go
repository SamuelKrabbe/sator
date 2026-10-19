package negotiation

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type CreateNegotiationRequest struct {
	ID          uuid.UUID           `json:"id"`
	Kind        string              `json:"kind"`
	Delivery    string              `json:"delivery"`
	Format      string              `json:"format"`
	Currency    string              `json:"currency"`
	ClientName  string              `json:"client_name"`
	FarmName    string              `json:"farm_name"`
	DeliveredAt time.Time           `json:"delivered_at"`
	Items       []CreateItemRequest `json:"items"`
}

type CreateItemRequest struct {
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

type CreateNegotiationResponse struct {
	ID uuid.UUID `json:"id"`
}
