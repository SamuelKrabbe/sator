package footer

import "github.com/google/uuid"

// FooterEntryModel é uma entrada de rodapé como lida: a de parceiro já traz os valores
// atuais do parceiro.
type FooterEntryModel struct {
	ID          uuid.UUID
	Position    int32
	PartnerID   *uuid.UUID
	Name        string
	LogoImageID uuid.UUID
	LogoPlate   string
	WebsiteURL  *string
}
