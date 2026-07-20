package helpers

import "net/http"

// MaxMultipartBodyBytes caps request bodies for endpoints that accept a
// multipart/form-data upload (logo/avatar plus other fields), protecting
// server memory against oversized uploads.
const MaxMultipartBodyBytes = 10 << 20 // 10MB

// ParseMultipartForm caps the request body and parses it as
// multipart/form-data, following the same pattern every logo/avatar upload
// endpoint needs.
func ParseMultipartForm(w http.ResponseWriter, r *http.Request) error {
	r.Body = http.MaxBytesReader(w, r.Body, MaxMultipartBodyBytes)
	return r.ParseMultipartForm(MaxMultipartBodyBytes)
}
