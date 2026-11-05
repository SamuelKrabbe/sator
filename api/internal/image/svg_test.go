package image

import (
	"bytes"
	"image/png"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

const squareSVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20" width="40" height="20">
  <rect x="0" y="0" width="40" height="20" fill="#146430"/>
</svg>`

func TestIsSVG(t *testing.T) {
	cases := []struct {
		name string
		data string
		want bool
	}{
		{"declaration then root", squareSVG, true},
		{"bare root", `<svg viewBox="0 0 1 1"></svg>`, true},
		{"uppercase root", `<SVG viewBox="0 0 1 1"></SVG>`, true},
		{"not xml at all", "not an image, just noise", false},
		{"mentions svg past the window", string(bytes.Repeat([]byte("x"), svgSniffWindow)) + "<svg", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := isSVG([]byte(tc.data)); got != tc.want {
				t.Fatalf("isSVG = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestProcessLogo_ValidSVG(t *testing.T) {
	processed, err := ProcessLogo(bytes.NewReader([]byte(squareSVG)), 1024)
	if err != nil {
		t.Fatalf("ProcessLogo: %v", err)
	}
	if processed.MimeType != "image/png" {
		t.Fatalf("MimeType = %q, want image/png", processed.MimeType)
	}
	// Rasterizado em maxDim, não no viewBox 40x20: a origem é vetorial.
	if processed.Width != 1024 || processed.Height != 512 {
		t.Fatalf("dimensions = %dx%d, want 1024x512", processed.Width, processed.Height)
	}

	img, err := png.Decode(bytes.NewReader(processed.Buffer.Bytes()))
	if err != nil {
		t.Fatalf("decoding output PNG: %v", err)
	}
	r, g, b, a := img.At(512, 256).RGBA()
	if a == 0 {
		t.Fatal("centre pixel is transparent: the rect was not rasterized")
	}
	if r>>8 != 0x14 || g>>8 != 0x64 || b>>8 != 0x30 {
		t.Fatalf("centre pixel = #%02x%02x%02x, want #146430", r>>8, g>>8, b>>8)
	}
}

func TestProcessLogo_SVGKeepsTransparency(t *testing.T) {
	svg := `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
	  <circle cx="50" cy="50" r="10" fill="#000000"/>
	</svg>`
	processed, err := ProcessLogo(bytes.NewReader([]byte(svg)), 100)
	if err != nil {
		t.Fatalf("ProcessLogo: %v", err)
	}
	img, err := png.Decode(bytes.NewReader(processed.Buffer.Bytes()))
	if err != nil {
		t.Fatalf("decoding output PNG: %v", err)
	}
	if _, _, _, a := img.At(2, 2).RGBA(); a != 0 {
		t.Fatalf("corner alpha = %d, want 0", a)
	}
}

func TestProcessLogo_SVGWithoutViewBoxRejected(t *testing.T) {
	svg := `<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>`
	if _, err := ProcessLogo(bytes.NewReader([]byte(svg)), 1024); err == nil {
		t.Fatal("expected an error for an SVG with no usable dimensions")
	}
}

func TestProcessLogo_OversizedSVGRejected(t *testing.T) {
	svg := `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 99999 10"><rect width="10" height="10"/></svg>`
	_, err := ProcessLogo(bytes.NewReader([]byte(svg)), 1024)
	if err != myerrors.ErrImageDimensionsTooLarge {
		t.Fatalf("err = %v, want ErrImageDimensionsTooLarge", err)
	}
}

func TestProcessLogo_MalformedSVGRejected(t *testing.T) {
	svg := `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect`
	if _, err := ProcessLogo(bytes.NewReader([]byte(svg)), 1024); err == nil {
		t.Fatal("expected an error for a truncated SVG")
	}
}

// Protege a detecção: um upload raster nunca pode seguir o caminho vetorial.
func TestProcessLogo_PNGStillTakesRasterPath(t *testing.T) {
	raw := solidPNG(t, 40, 20)
	processed, err := ProcessLogo(bytes.NewReader(raw), 1024)
	if err != nil {
		t.Fatalf("ProcessLogo: %v", err)
	}
	if processed.Width != 40 || processed.Height != 20 {
		t.Fatalf("dimensions = %dx%d, want 40x20 (rasters are not upscaled)", processed.Width, processed.Height)
	}
}
