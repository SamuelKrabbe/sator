package credit

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToResponse(m CreditModel) CreditResponse {
	return CreditResponse(m)
}

// Never nil: the client iterates the list, and null would not be an empty one.
func ToResponses(models []CreditModel) []CreditResponse {
	responses := make([]CreditResponse, len(models))
	for i, m := range models {
		responses[i] = ToResponse(m)
	}
	return responses
}

func FromListRow(row sqlc.ListCreditsRow) CreditModel {
	return CreditModel{
		ID:          row.ID,
		Position:    row.Position,
		PartnerID:   row.PartnerID,
		Name:        row.Name,
		LogoImageID: row.LogoImageID,
		LogoPlate:   row.LogoPlate,
		WebsiteURL:  row.WebsiteUrl,
	}
}

func FromResolvedRow(row sqlc.GetResolvedCreditByIDRow) CreditModel {
	return FromListRow(sqlc.ListCreditsRow(row))
}

func FromListRows(rows []sqlc.ListCreditsRow) []CreditModel {
	models := make([]CreditModel, len(rows))
	for i, row := range rows {
		models[i] = FromListRow(row)
	}
	return models
}
