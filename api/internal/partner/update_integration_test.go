//go:build integration

package partner

import (
	"context"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
)

func TestUpdatePartner_EmptyStringClearsAndNilKeeps(t *testing.T) {
	ctx := context.Background()
	q := sqlc.New(testutil.Setup(t))

	logo, err := q.CreateImage(ctx, sqlc.CreateImageParams{
		StorageKey: "logo.png", MimeType: "image/png", Width: 1, Height: 1, Hash: "hash",
	})
	if err != nil {
		t.Fatalf("creating logo image: %v", err)
	}
	site, about := "https://vetmais.com.br", "Loja"
	p, err := q.CreatePartner(ctx, sqlc.CreatePartnerParams{
		Name: "Vetmais", Slug: "vetmais", LogoImageID: logo.ID, LogoPlate: "light", IsActive: true,
		WebsiteUrl: &site, Description: &about,
	})
	if err != nil {
		t.Fatalf("creating partner: %v", err)
	}

	params := sqlc.UpdatePartnerParams{
		ID: p.ID, Name: p.Name, Slug: p.Slug, LogoImageID: p.LogoImageID, IsActive: p.IsActive, LogoPlate: p.LogoPlate,
	}
	kept, err := q.UpdatePartner(ctx, params)
	if err != nil {
		t.Fatalf("updating with nil fields: %v", err)
	}
	if kept.WebsiteUrl == nil || *kept.WebsiteUrl != site || kept.Description == nil || *kept.Description != about {
		t.Fatalf("nil must leave the columns alone, got %v / %v", kept.WebsiteUrl, kept.Description)
	}

	empty := ""
	params.WebsiteUrl, params.Description = &empty, &empty
	cleared, err := q.UpdatePartner(ctx, params)
	if err != nil {
		t.Fatalf("updating with empty fields: %v", err)
	}
	if cleared.WebsiteUrl != nil || cleared.Description != nil {
		t.Fatalf("an empty string must clear to NULL, got %v / %v", cleared.WebsiteUrl, cleared.Description)
	}
}
