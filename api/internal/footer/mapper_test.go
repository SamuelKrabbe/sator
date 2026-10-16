package footer

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"
)

func TestToResponses_EmptyIsAnEmptyList(t *testing.T) {
	raw, err := json.Marshal(ToResponses(nil))
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	if string(raw) != "[]" {
		t.Fatalf("an empty table must serialise as [], got %s", raw)
	}
}

func TestToResponse_Shape(t *testing.T) {
	id, logo, partner := uuid.New(), uuid.New(), uuid.New()
	raw, err := json.Marshal(ToResponse(FooterEntryModel{
		ID: id, Position: 1, PartnerID: &partner, Name: "Basso", LogoImageID: logo, LogoPlate: "light",
	}))
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var got map[string]any
	if err := json.Unmarshal(raw, &got); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	for _, key := range []string{"id", "position", "partner_id", "name", "logo_image_id", "logo_plate", "website_url"} {
		if _, ok := got[key]; !ok {
			t.Errorf("key %q missing from %s", key, raw)
		}
	}
	if got["website_url"] != nil {
		t.Errorf("an absent site must be null, got %v", got["website_url"])
	}
	if len(got) != 7 {
		t.Errorf("unexpected keys in %s", raw)
	}
}
