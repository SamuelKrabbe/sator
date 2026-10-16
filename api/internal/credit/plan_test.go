package credit

import (
	"errors"
	"fmt"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
)

func ptr[T any](v T) *T { return &v }

func TestPlanCreate_PartnerCredit(t *testing.T) {
	id := uuid.New()
	plan, err := planCreate(CreditCreateRequest{PartnerID: &id}, false)
	if err != nil {
		t.Fatalf("a bare partner_id must be accepted: %v", err)
	}
	if plan.partnerID == nil || *plan.partnerID != id {
		t.Fatalf("partner id lost: %+v", plan)
	}
}

func TestPlanCreate_PartnerCreditRefusesOwnFields(t *testing.T) {
	id := uuid.New()
	cases := map[string]struct {
		req     CreditCreateRequest
		hasLogo bool
	}{
		"name":    {CreditCreateRequest{PartnerID: &id, Name: "MHM"}, false},
		"plate":   {CreditCreateRequest{PartnerID: &id, LogoPlate: ptr("dark")}, false},
		"website": {CreditCreateRequest{PartnerID: &id, WebsiteURL: ptr("https://mhm.com.br")}, false},
		"logo":    {CreditCreateRequest{PartnerID: &id}, true},
	}
	for what, c := range cases {
		if _, err := planCreate(c.req, c.hasLogo); !errors.Is(err, myerrors.ErrCreditShapeInvalid) {
			t.Errorf("%s alongside partner_id: got %v, want ErrCreditShapeInvalid", what, err)
		}
	}
}

func TestPlanCreate_OwnCredit(t *testing.T) {
	site := "https://mhm.com.br"
	plan, err := planCreate(CreditCreateRequest{Name: "  MHM  ", WebsiteURL: &site}, true)
	if err != nil {
		t.Fatalf("planCreate: %v", err)
	}
	if plan.partnerID != nil || plan.name != "MHM" || plan.logoPlate != "light" || plan.websiteURL == nil || *plan.websiteURL != site {
		t.Fatalf("unexpected plan: %+v", plan)
	}

	plan, err = planCreate(CreditCreateRequest{Name: "MHM", LogoPlate: ptr("dark")}, true)
	if err != nil || plan.logoPlate != "dark" {
		t.Fatalf("an explicit plate must win: %+v, %v", plan, err)
	}
}

func TestPlanCreate_OwnCreditRefusals(t *testing.T) {
	cases := []struct {
		what    string
		req     CreditCreateRequest
		hasLogo bool
		want    error
	}{
		{"no name", CreditCreateRequest{}, true, myerrors.ErrCreditNameRequired},
		{"a name of spaces", CreditCreateRequest{Name: "   "}, true, myerrors.ErrCreditNameRequired},
		{"no logo", CreditCreateRequest{Name: "MHM"}, false, myerrors.ErrCreditLogoRequired},
		{"a bad plate", CreditCreateRequest{Name: "MHM", LogoPlate: ptr("blue")}, true, myerrors.ErrInvalidLogoPlate},
		{"an empty plate", CreditCreateRequest{Name: "MHM", LogoPlate: ptr("")}, true, myerrors.ErrInvalidLogoPlate},
	}
	for _, c := range cases {
		if _, err := planCreate(c.req, c.hasLogo); !errors.Is(err, c.want) {
			t.Errorf("%s: got %v, want %v", c.what, err, c.want)
		}
	}
}

func TestPlanUpdate(t *testing.T) {
	got, err := planUpdate(CreditUpdateRequest{Name: ptr("  Basso  "), LogoPlate: ptr("dark")})
	if err != nil {
		t.Fatalf("planUpdate: %v", err)
	}
	if got.Name == nil || *got.Name != "Basso" {
		t.Fatalf("name not trimmed: %v", got.Name)
	}

	untouched, err := planUpdate(CreditUpdateRequest{})
	if err != nil || untouched.Name != nil || untouched.LogoPlate != nil || untouched.WebsiteURL != nil {
		t.Fatalf("omitted fields must stay omitted: %+v, %v", untouched, err)
	}

	if _, err := planUpdate(CreditUpdateRequest{Name: ptr("  ")}); !errors.Is(err, myerrors.ErrCreditNameRequired) {
		t.Errorf("a name of spaces: got %v", err)
	}
	if _, err := planUpdate(CreditUpdateRequest{LogoPlate: ptr("blue")}); !errors.Is(err, myerrors.ErrInvalidLogoPlate) {
		t.Errorf("a bad plate: got %v", err)
	}
}

func TestCheckOrder(t *testing.T) {
	a, b, c := uuid.New(), uuid.New(), uuid.New()
	cases := []struct {
		what      string
		current   []uuid.UUID
		requested []uuid.UUID
		ok        bool
	}{
		{"same order", []uuid.UUID{a, b}, []uuid.UUID{a, b}, true},
		{"swapped", []uuid.UUID{a, b, c}, []uuid.UUID{c, a, b}, true},
		{"nothing to order", nil, []uuid.UUID{}, true},
		{"one missing", []uuid.UUID{a, b, c}, []uuid.UUID{a, b}, false},
		{"one extra", []uuid.UUID{a, b}, []uuid.UUID{a, b, c}, false},
		{"unknown id", []uuid.UUID{a, b}, []uuid.UUID{a, c}, false},
		{"a repeat standing in for an id", []uuid.UUID{a, b}, []uuid.UUID{a, a}, false},
		{"empty against a list", []uuid.UUID{a}, []uuid.UUID{}, false},
	}
	for _, tc := range cases {
		err := checkOrder(tc.current, tc.requested)
		if tc.ok && err != nil {
			t.Errorf("%s: unexpected %v", tc.what, err)
		}
		if !tc.ok && !errors.Is(err, myerrors.ErrCreditsOrderMismatch) {
			t.Errorf("%s: got %v, want ErrCreditsOrderMismatch", tc.what, err)
		}
	}
}

func TestClassifyInsertError(t *testing.T) {
	cases := []struct {
		what string
		err  error
		want error
	}{
		{"a second credit for one partner", &pgconn.PgError{Code: "23505", ConstraintName: partnerUniqueConstraint}, myerrors.ErrPartnerAlreadyCredited},
		{"an unknown partner", fmt.Errorf("insert: %w", &pgconn.PgError{Code: "23503", ConstraintName: PartnerFKConstraint}), myerrors.ErrPartnerNotFound},
		{"another unique key", &pgconn.PgError{Code: "23505", ConstraintName: "credits_position_key"}, nil},
		{"another foreign key", &pgconn.PgError{Code: "23503", ConstraintName: "credits_logo_image_id_fkey"}, nil},
		{"a plain error", errors.New("boom"), nil},
	}
	for _, c := range cases {
		got := classifyInsertError(c.err)
		if c.want == nil && got != nil {
			t.Errorf("%s: got %v, want nil", c.what, got)
		}
		if c.want != nil && !errors.Is(got, c.want) {
			t.Errorf("%s: got %v, want %v", c.what, got, c.want)
		}
	}
}

func TestIsPartnerCreditedViolation(t *testing.T) {
	if !IsPartnerCreditedViolation(fmt.Errorf("delete: %w", &pgconn.PgError{Code: "23503", ConstraintName: PartnerFKConstraint})) {
		t.Fatal("the credits FK was not recognised")
	}
	if IsPartnerCreditedViolation(&pgconn.PgError{Code: "23503", ConstraintName: "partner_brands_brand_id_fkey"}) {
		t.Fatal("another partner's code was taken for a credit")
	}
	if IsPartnerCreditedViolation(&pgconn.PgError{Code: "23505", ConstraintName: PartnerFKConstraint}) {
		t.Fatal("a non-FK violation was taken for the credits FK")
	}
}
