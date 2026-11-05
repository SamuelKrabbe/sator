package standard

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

// Protege contra o bug em que "source" omitido decodificava para "" e falhava todo create.
func TestDefaultSourceMode(t *testing.T) {
	tests := []struct {
		name string
		raw  string
		want SourceMode
	}{
		{"omitted/empty source defaults to SourceEmpty", "", SourceEmpty},
		{"copy passes through unchanged", "copy", SourceCopy},
		{"share passes through unchanged", "share", SourceShare},
		{"an already-invalid value passes through unchanged (validateCreateSource is what rejects it)", "clone", SourceMode("clone")},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := defaultSourceMode(tt.raw); got != tt.want {
				t.Fatalf("defaultSourceMode(%q) = %q, want %q", tt.raw, got, tt.want)
			}
		})
	}
}

type fakeBrsResolver struct {
	id  uuid.UUID
	err error
}

func (f fakeBrsResolver) ResolveBrsBrandIDForSession(ctx context.Context, partnerBrandID uuid.UUID) (uuid.UUID, error) {
	return f.id, f.err
}

func (f fakeBrsResolver) ResolveSessionBrandID(ctx context.Context, partnerBrandID uuid.UUID) (uuid.UUID, error) {
	return f.id, f.err
}

// Embed nil: qualquer método sem stub dá panic explícito. Indexado por id da marca, para o
// teste provar de qual marca o handler buscou os padrões.
type fakeBrsStandardsQuerier struct {
	sqlc.Querier
	byBrand map[uuid.UUID][]sqlc.ListStandardsWithPmsByBrandRow
}

func (f *fakeBrsStandardsQuerier) ListStandardsWithPmsByBrand(_ context.Context, partnerBrandID uuid.UUID) ([]sqlc.ListStandardsWithPmsByBrandRow, error) {
	return f.byBrand[partnerBrandID], nil
}

func TestListBrsForSession(t *testing.T) {
	sessionBrandID := uuid.New()
	otherBrandID := uuid.New()
	sessionStandardID := uuid.New()
	otherStandardID := uuid.New()

	q := &fakeBrsStandardsQuerier{byBrand: map[uuid.UUID][]sqlc.ListStandardsWithPmsByBrandRow{
		sessionBrandID: {{StandardID: sessionStandardID, StandardName: "Session Standard"}},
		otherBrandID:   {{StandardID: otherStandardID, StandardName: "Other Standard"}},
	}}
	service := NewStandardService(nil, q, nil)

	tests := []struct {
		name           string
		resolver       fakeBrsResolver
		wantStatus     int
		wantStandardID uuid.UUID
	}{
		{
			name:           "resolver returns the session's own brand",
			resolver:       fakeBrsResolver{id: sessionBrandID},
			wantStatus:     http.StatusOK,
			wantStandardID: sessionStandardID,
		},
		{
			// O id resolvido difere do id da sessão, provando que o handler lista para a marca
			// resolvida.
			name:           "resolver falls back to a different brand",
			resolver:       fakeBrsResolver{id: otherBrandID},
			wantStatus:     http.StatusOK,
			wantStandardID: otherStandardID,
		},
		{
			name:       "resolver reports no BRS brand configured",
			resolver:   fakeBrsResolver{err: myerrors.ErrNoBrsBrandConfigured},
			wantStatus: myerrors.HTTPStatus(myerrors.ErrNoBrsBrandConfigured),
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			handler := NewStandardHandler(service, tt.resolver)

			req := httptest.NewRequest(http.MethodGet, "/standards/brs", nil)
			claims := &genericauth.Claims{SubjectID: sessionBrandID.String(), SubjectType: "brand"}
			req = req.WithContext(context.WithValue(req.Context(), genericauth.ClaimsKey, claims))
			rec := httptest.NewRecorder()

			handler.ListBrsForSession(rec, req)

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tt.wantStatus)
			}
			if tt.wantStatus != http.StatusOK {
				return
			}

			var body struct {
				Data []StandardWithPmsResponse `json:"data"`
			}
			if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
				t.Fatalf("decoding response: %v", err)
			}
			if len(body.Data) != 1 || body.Data[0].ID != tt.wantStandardID {
				t.Fatalf("standards = %+v, want single standard %s", body.Data, tt.wantStandardID)
			}
		})
	}
}
