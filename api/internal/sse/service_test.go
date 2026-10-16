package sse

import (
	"testing"

	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
)

func TestIsVisibleTo_StaffSeesEverything(t *testing.T) {
	for _, entity := range []string{"cultivars", "partners", "brand_standards", "users", "partner_brands", "anything"} {
		if !isVisibleTo("staff", entity) {
			t.Errorf("staff session should see entity %q", entity)
		}
	}
}

func TestIsVisibleTo_BrandSessionAllowlist(t *testing.T) {
	tests := []struct {
		entity  string
		visible bool
	}{
		{"cultivars", true},
		{"cultivar_details", true},
		{"partners", true},
		{"brand_standards", true},
		{"footer_entries", true},
		{"users", false},
		{"partner_brands", false},
	}

	for _, tt := range tests {
		got := isVisibleTo(partnerauth.SubjectType, tt.entity)
		if got != tt.visible {
			t.Errorf("isVisibleTo(brand, %q) = %v, want %v", tt.entity, got, tt.visible)
		}
	}
}
