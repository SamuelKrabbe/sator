package partner

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type PartnerModel struct {
	ID          uuid.UUID       `db:"id"          json:"id"`
	Name        string          `db:"name"        json:"name"`
	Slug        string          `db:"slug"        json:"slug"`
	LogoURL     string          `db:"logo_url"    json:"logo_url"`
	WebsiteURL  *string         `db:"website_url" json:"website_url,omitempty"`
	Description *string         `db:"description" json:"description,omitempty"`
	IsActive    bool            `db:"is_active"   json:"is_active"`
	CreatedAt   time.Time       `db:"created_at"  json:"created_at"`
	UpdatedAt   time.Time       `db:"updated_at"  json:"updated_at"`
	DeletedAt   *time.Time      `db:"deleted_at"  json:"deleted_at,omitempty"`
	Metadata    json.RawMessage `db:"metadata"    json:"metadata,omitempty"`
}
