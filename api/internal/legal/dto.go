package legal

type AcceptanceRequest struct {
	DocumentVersion string `json:"document_version" validate:"required"`
}

type AcceptanceResponse struct {
	DocumentVersion string `json:"document_version"`
	AcceptedAt      string `json:"accepted_at"`
}
