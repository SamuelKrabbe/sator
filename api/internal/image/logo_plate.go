package image

import myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"

// A arte é tinta fixa, então a placa é escolhida por entidade, não por tema: um logotipo
// claro mede 1.7:1 numa placa branca e 10.3:1 na escura.
const (
	LogoPlateLight = "light"
	LogoPlateDark  = "dark"
)

func IsValidLogoPlate(v string) bool {
	return v == LogoPlateLight || v == LogoPlateDark
}

// ResolveLogoPlate segue a regra dos updates de manter o valor existente: só um ponteiro
// nil significa campo omitido.
func ResolveLogoPlate(existing string, requested *string) (string, error) {
	if requested == nil {
		return existing, nil
	}
	if !IsValidLogoPlate(*requested) {
		return "", myerrors.ErrInvalidLogoPlate
	}
	return *requested, nil
}
