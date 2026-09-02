package image

import myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"

// Uploaded artwork is fixed ink that cannot be recoloured, so the plate behind it
// is chosen per entity rather than per theme: a light wordmark measures 1.7:1 on
// the white plate every surface used before, and 10.3:1 on the dark one.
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
