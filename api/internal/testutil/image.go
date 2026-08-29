package testutil

import (
	"bytes"
	stdimage "image"
	"image/color"
	"image/png"
)

// PNGBytes generates a tiny solid-color PNG, so tests exercising an
// upload/logo/avatar flow don't need a checked-in fixture file.
func PNGBytes(width, height int) []byte {
	img := stdimage.NewRGBA(stdimage.Rect(0, 0, width, height))
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			img.Set(x, y, color.RGBA{R: 100, G: 150, B: 200, A: 255})
		}
	}

	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		panic("testutil: encoding fixture PNG: " + err.Error())
	}
	return buf.Bytes()
}
