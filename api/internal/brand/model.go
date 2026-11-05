package brand

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type BrandModel struct {
	ID                uuid.UUID
	PartnerID         uuid.UUID
	Name              string
	LogoImageID       uuid.UUID
	LogoImage         *image.ImageSummaryModel
	LogoPlate         string
	CanSellBrs        bool
	IsDefaultBrsBrand bool
	// Códigos que vendem esta marca, incluindo o do dono. Só nas consultas de leitura.
	CodesCount int
	CreatedAt  time.Time
	UpdatedAt  time.Time
}

type DefaultBrsBrandInfoModel struct {
	ID   uuid.UUID
	Name string
}

// BrsBrandModel é a marca cujos logos marcam um relatório BRS: a da sessão quando
// licenciada, senão a única padrão designada.
type BrsBrandModel struct {
	ID                 uuid.UUID
	Name               string
	PartnerLogoImageID uuid.UUID
	BrandLogoImageID   uuid.UUID
}
