package testutil

import (
	"bytes"
	stdimage "image"
	"image/color"
	"image/png"
)

// PNGBytes gera um PNG minúsculo de cor sólida, para testes de upload/logo/avatar não
// precisarem de fixture versionada.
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
