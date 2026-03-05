package partner

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type PartnerModel struct {
	ID          uuid.UUID       `json:"id"`
	Name        string          `json:"name"`
	Slug        string          `json:"slug"`
	LogoURL     string          `json:"logo_url"`
	WebsiteURL  *string         `json:"website_url,omitempty"`
	Description *string         `json:"description,omitempty"`
	IsActive    bool            `json:"is_active"`
	CreatedAt   time.Time       `json:"created_at"`
	UpdatedAt   time.Time       `json:"updated_at"`
	DeletedAt   *time.Time      `json:"deleted_at,omitempty"`
	Metadata    json.RawMessage `json:"metadata,omitempty"`
}
