package image

import myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"

// Artwork is fixed ink, so its plate is chosen per entity, not per theme: a light
// wordmark measures 1.7:1 on a white plate and 10.3:1 on the dark one.
const (
	LogoPlateLight = "light"
	LogoPlateDark  = "dark"
)

func IsValidLogoPlate(v string) bool {
	return v == LogoPlateLight || v == LogoPlateDark
}

// Mirrors the update services' carry-the-existing-value rule: only a nil pointer
// means the field was omitted.
func ResolveLogoPlate(existing string, requested *string) (string, error) {
	if requested == nil {
		return existing, nil
	}
	if !IsValidLogoPlate(*requested) {
		return "", myerrors.ErrInvalidLogoPlate
	}
	return *requested, nil
}
