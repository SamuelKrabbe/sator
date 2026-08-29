package helpers

import "net/http"

// Caps upload bodies so an oversized logo cannot exhaust server memory.
const MaxMultipartBodyBytes = 10 << 20 // 10MB

// Caps and parses the body; every logo/avatar endpoint needs the same pattern.
func ParseMultipartForm(w http.ResponseWriter, r *http.Request) error {
	r.Body = http.MaxBytesReader(w, r.Body, MaxMultipartBodyBytes)
	return r.ParseMultipartForm(MaxMultipartBodyBytes)
}
