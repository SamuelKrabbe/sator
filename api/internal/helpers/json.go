package helpers

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"regexp"

	"github.com/go-playground/validator/v10"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type Response struct {
	Status int    `json:"status"`
	Data   any    `json:"data,omitempty"`
	Error  string `json:"error,omitempty"`
	// Stable identifier a client can branch on. The Error string is prose and
	// may be reworded; this may not.
	Code string `json:"code,omitempty"`
}

func WriteJSON(w http.ResponseWriter, status int, data any) error {
	w.Header().Add("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	body := Response{
		Data:   data,
		Status: status,
	}
	return json.NewEncoder(w).Encode(body)
}

func WriteError(w http.ResponseWriter, status int, err error) {
	WriteErrorCode(w, status, err, myerrors.Code(err))
}

func WriteErrorCode(w http.ResponseWriter, status int, err error, code string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)

	msg := "unknown error"
	if err != nil {
		msg = err.Error()
	}

	if status >= http.StatusInternalServerError {
		if err != nil {
			log.Printf("internal error handling request: %v", err)
		}
		// The message can carry upstream detail; a code is a fixed identifier, so it stays.
		msg = "internal server error"
	}

	resp := Response{Status: status, Error: msg, Code: code}
	_ = json.NewEncoder(w).Encode(resp)
}

// The largest legitimate body is a 200-id batch presign (~8KB); the cap stops an
// unbounded one being read into memory before validation can reject it.
const MaxJSONBodyBytes = 1 << 20 // 1MB

func ParseJSON(r *http.Request, v any) error {
	if r.Body == nil {
		return fmt.Errorf("missing request body")
	}
	dec := json.NewDecoder(http.MaxBytesReader(nil, r.Body, MaxJSONBodyBytes))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		return err
	}
	return validate.Struct(v)
}

// Same struct-tag rules as ParseJSON, for DTOs hand-built from multipart values.
func ValidateStruct(v any) error {
	return validate.Struct(v)
}

var validate = validator.New()

func init() {
	validate.RegisterValidation("slug", validateSlug)
	validate.RegisterValidation("httpurl", validateHTTPURL)
	validate.RegisterValidation("sha256hex", validateSHA256Hex)
}

func validateSlug(fl validator.FieldLevel) bool {
	matched, _ := regexp.MatchString(`^[a-z0-9]+(?:-[a-z0-9]+)*$`, fl.Field().String())
	return matched
}

var sha256HexPattern = regexp.MustCompile(`^[0-9a-f]{64}$`)

// Lowercase only, unlike the built-in hexadecimal tag, which also takes "0x" and capitals.
func validateSHA256Hex(fl validator.FieldLevel) bool {
	return sha256HexPattern.MatchString(fl.Field().String())
}

func validateHTTPURL(fl validator.FieldLevel) bool {
	raw := fl.Field().String()
	if raw == "" {
		return true
	}
	u, err := url.ParseRequestURI(raw)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != ""
}
