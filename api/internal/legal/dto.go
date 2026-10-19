package legal

type AcceptanceRequest struct {
	DocumentVersion string `json:"document_version" validate:"required"`
	// sha256 of the documents the client showed, taken at build time.
	DocumentHash string `json:"document_hash" validate:"required,sha256hex"`
}

type AcceptanceResponse struct {
	DocumentVersion string `json:"document_version"`
	// Null for an acceptance recorded before hashes were.
	DocumentHash *string `json:"document_hash"`
	AcceptedAt   string  `json:"accepted_at"`
}
