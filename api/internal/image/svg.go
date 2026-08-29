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

// SVG has no magic number, so sniffing means looking for the root tag. The
// prologue (BOM, declaration, DOCTYPE, comments) can precede it, hence a window
// rather than a prefix check.
const svgSniffWindow = 1024

var svgRoot = []byte("<svg")

func isSVG(data []byte) bool {
	window := data
	if len(window) > svgSniffWindow {
		window = window[:svgSniffWindow]
	}
	return bytes.Contains(window, svgRoot) || bytes.Contains(window, []byte("<SVG"))
}

// Rasterizes at maxDim rather than the nominal viewBox: the source is vector, so
// a 24x24 icon should still upload as a full-size logo.
//
// oksvg covers paths, shapes and gradients but not <text>, which it silently
// drops — logos with live text must be uploaded with their text converted to
// outlines, or as a raster format.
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
