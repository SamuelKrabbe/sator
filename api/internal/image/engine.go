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

// maxSourceDim caps the SOURCE image's width/height, checked cheaply via
// image.DecodeConfig before the full image.Decode. Without this, a small but
// highly-compressed file claiming an enormous pixel count (a "decompression
// bomb") would force a huge in-memory allocation during decode, well before
// ProcessLogo gets a chance to resize it down.
const maxSourceDim = 8192

type ProcessedImage struct {
	Buffer   *bytes.Buffer
	Width    int32
	Height   int32
	Hash     string
	MimeType string
	Size     int64
}

// ProcessLogo standardizes any uploaded logo into a clean, PDF-ready transparent PNG
func ProcessLogo(raw io.Reader, maxDim int) (*ProcessedImage, error) {
	data, err := io.ReadAll(raw)
	if err != nil {
		return nil, fmt.Errorf("reading image data: %w", err)
	}

	// Calculate SHA-256 Hash for deduplication
	hashBytes := sha256.Sum256(data)
	hashStr := hex.EncodeToString(hashBytes[:])

	// Cheaply peek at the source dimensions before the full decode below, so a
	// small file claiming an enormous pixel count can't force a huge allocation.
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("invalid or unsupported image format: %w", err)
	}
	if cfg.Width > maxSourceDim || cfg.Height > maxSourceDim {
		return nil, myerrors.ErrImageDimensionsTooLarge
	}

	// Decode image (automatically detects PNG/JPEG/WebP/GIF thanks to blank imports above)
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("invalid or unsupported image format: %w", err)
	}

	// Transform: Fit within a square bounding box (e.g., 1024x1024) while keeping aspect ratio
	bounds := img.Bounds()
	width := bounds.Dx()
	height := bounds.Dy()

	if width > maxDim || height > maxDim {
		// Lanczos filter keeps crisp edges and text sharp, which is critical for logos
		img = imaging.Fit(img, maxDim, maxDim, imaging.Lanczos)
		bounds = img.Bounds()
		width = bounds.Dx()
		height = bounds.Dy()
	}

	// Encode strictly to PNG to preserve alpha transparency for PDF watermarks and web banners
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
