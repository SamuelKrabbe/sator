package image

import (
	"bytes"
	"fmt"
	"image"
	"math"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/srwiley/oksvg"
	"github.com/srwiley/rasterx"
)

// SVG não tem número mágico e um prólogo (BOM, declaração, DOCTYPE, comentários) pode
// vir antes da tag raiz, então a detecção busca numa janela, não num prefixo.
const svgSniffWindow = 1024

var svgRoot = []byte("<svg")

func isSVG(data []byte) bool {
	window := data
	if len(window) > svgSniffWindow {
		window = window[:svgSniffWindow]
	}
	return bytes.Contains(window, svgRoot) || bytes.Contains(window, []byte("<SVG"))
}

// Em maxDim, não no viewBox, para um ícone vetorial 24x24 subir em tamanho cheio. O oksvg
// descarta <text> em silêncio: logo com texto vivo vai em contornos ou raster.
func rasterizeSVG(data []byte, maxDim int) (image.Image, error) {
	icon, err := oksvg.ReadIconStream(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("invalid or unsupported image format: %w", err)
	}

	srcW, srcH := icon.ViewBox.W, icon.ViewBox.H
	if srcW <= 0 || srcH <= 0 {
		return nil, fmt.Errorf("invalid or unsupported image format: svg has no usable width or height")
	}
	if srcW > maxSourceDim || srcH > maxSourceDim {
		return nil, myerrors.ErrImageDimensionsTooLarge
	}

	scale := float64(maxDim) / math.Max(srcW, srcH)
	outW := max(int(math.Round(srcW*scale)), 1)
	outH := max(int(math.Round(srcH*scale)), 1)

	icon.SetTarget(0, 0, float64(outW), float64(outH))

	rgba := image.NewRGBA(image.Rect(0, 0, outW, outH))
	scanner := rasterx.NewScannerGV(outW, outH, rgba, rgba.Bounds())
	icon.Draw(rasterx.NewDasher(outW, outH, scanner), 1.0)

	return rgba, nil
}
