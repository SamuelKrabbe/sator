package helpers

import (
	"net/http"
	"net/url"
)

// Caps upload bodies so an oversized logo cannot exhaust server memory.
const MaxMultipartBodyBytes = 10 << 20 // 10MB

// Caps and parses the body; every logo/avatar endpoint needs the same pattern.
func ParseMultipartForm(w http.ResponseWriter, r *http.Request) error {
	r.Body = http.MaxBytesReader(w, r.Body, MaxMultipartBodyBytes)
	return r.ParseMultipartForm(MaxMultipartBodyBytes)
}

// Sent empty clears the column; absent leaves it alone. Callers decide what an empty string means.
func ClearableFormValue(form url.Values, key string) *string {
	if _, ok := form[key]; !ok {
		return nil
	}
	val := form.Get(key)
	return &val
}
