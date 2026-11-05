package legal

type AcceptanceRequest struct {
	DocumentVersion string `json:"document_version" validate:"required"`
	// sha256 dos documentos que o cliente mostrou, calculado no build.
	DocumentHash string `json:"document_hash" validate:"required,sha256hex"`
}

type AcceptanceResponse struct {
	DocumentVersion string `json:"document_version"`
	// Null para um aceite gravado antes de existirem hashes.
	DocumentHash *string `json:"document_hash"`
	AcceptedAt   string  `json:"accepted_at"`
}
