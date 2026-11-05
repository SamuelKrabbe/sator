package footer

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToResponse(m FooterEntryModel) FooterEntryResponse {
	return FooterEntryResponse(m)
}

// ToResponses nunca devolve nil: o cliente itera a lista, e null não seria uma lista vazia.
func ToResponses(models []FooterEntryModel) []FooterEntryResponse {
	responses := make([]FooterEntryResponse, len(models))
	for i, m := range models {
		responses[i] = ToResponse(m)
	}
	return responses
}

func FromListRow(row sqlc.ListFooterEntriesRow) FooterEntryModel {
	return FooterEntryModel{
		ID:          row.ID,
		Position:    row.Position,
		PartnerID:   row.PartnerID,
		Name:        row.Name,
		LogoImageID: row.LogoImageID,
		LogoPlate:   row.LogoPlate,
		WebsiteURL:  row.WebsiteUrl,
	}
}

func FromResolvedRow(row sqlc.GetResolvedFooterEntryByIDRow) FooterEntryModel {
	return FromListRow(sqlc.ListFooterEntriesRow(row))
}

func FromListRows(rows []sqlc.ListFooterEntriesRow) []FooterEntryModel {
	models := make([]FooterEntryModel, len(rows))
	for i, row := range rows {
		models[i] = FromListRow(row)
	}
	return models
}
