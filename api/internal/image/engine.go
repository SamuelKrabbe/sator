package image

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/disintegration/imaging"
	_ "golang.org/x/image/webp"
)

// Protege contra bombas de descompressão: um arquivo pequeno que declara uma contagem
// enorme de pixels alocaria muito no decode, antes de qualquer resize ajudar.
const maxSourceDim = 8192

type ProcessedImage struct {
	Buffer   *bytes.Buffer
	Width    int32
	Height   int32
	Hash     string
	MimeType string
	Size     int64
}

// ProcessLogo padroniza qualquer logo enviado num PNG transparente pronto para PDF.
func ProcessLogo(raw io.Reader, maxDim int) (*ProcessedImage, error) {
	data, err := io.ReadAll(raw)
	if err != nil {
		return nil, fmt.Errorf("reading image data: %w", err)
	}

	// O hash identifica o arquivo para deduplicação.
	hashBytes := sha256.Sum256(data)
	hashStr := hex.EncodeToString(hashBytes[:])

	var img image.Image
	if isSVG(data) {
		img, err = rasterizeSVG(data, maxDim)
		if err != nil {
			return nil, err
		}
	} else {
		// Lê o tamanho declarado antes de decodificar; ver maxSourceDim.
		cfg, _, cfgErr := image.DecodeConfig(bytes.NewReader(data))
		if cfgErr != nil {
			return nil, fmt.Errorf("invalid or unsupported image format: %w", cfgErr)
		}
		if cfg.Width > maxSourceDim || cfg.Height > maxSourceDim {
			return nil, myerrors.ErrImageDimensionsTooLarge
		}

		img, _, err = image.Decode(bytes.NewReader(data))
		if err != nil {
			return nil, fmt.Errorf("invalid or unsupported image format: %w", err)
		}
	}

	bounds := img.Bounds()
	width := bounds.Dx()
	height := bounds.Dy()

	if width > maxDim || height > maxDim {
		// Lanczos mantém bordas e texto nítidos, o que logos exigem.
		img = imaging.Fit(img, maxDim, maxDim, imaging.Lanczos)
		bounds = img.Bounds()
		width = bounds.Dx()
		height = bounds.Dy()
	}

	// Só PNG: marcas d'água em PDF e banners web precisam do canal alfa.
	var outBuf bytes.Buffer
	if err := imaging.Encode(&outBuf, img, imaging.PNG); err != nil {
		return nil, fmt.Errorf("encoding optimized logo: %w", err)
	}

	return &ProcessedImage{
		Buffer:   &outBuf,
		Width:    int32(width),
		Height:   int32(height),
		Hash:     hashStr,
		MimeType: "image/png",
		Size:     int64(outBuf.Len()),
	}, nil
}
