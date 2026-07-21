package image

import (
	"bytes"
	stdimage "image"
	"image/color"
	"image/jpeg"
	"image/png"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

func solidPNG(t *testing.T, width, height int) []byte {
	t.Helper()
	img := stdimage.NewRGBA(stdimage.Rect(0, 0, width, height))
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			img.Set(x, y, color.RGBA{R: 10, G: 20, B: 30, A: 255})
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("encoding fixture PNG: %v", err)
	}
	return buf.Bytes()
}

func solidJPEG(t *testing.T, width, height int) []byte {
	t.Helper()
	img := stdimage.NewRGBA(stdimage.Rect(0, 0, width, height))
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			img.Set(x, y, color.RGBA{R: 200, G: 50, B: 90, A: 255})
		}
	}
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, img, nil); err != nil {
		t.Fatalf("encoding fixture JPEG: %v", err)
	}
	return buf.Bytes()
}

// fakeDimReader reports huge dimensions via image.DecodeConfig (by writing a
// PNG header with an inflated IHDR) without actually allocating the pixels,
// so the maxSourceDim guard can be tested without a multi-gigabyte fixture.
// Building this by hand is error-prone; instead we rely on a real image
// whose real dimensions exceed maxSourceDim, at a small-enough byte count to
// keep the test fast (a solid color still compresses to a few KB).
func hugePNG(t *testing.T, dim int) []byte {
	t.Helper()
	return solidPNG(t, dim, 8)
}

func TestProcessLogo_ValidPNG(t *testing.T) {
	raw := solidPNG(t, 200, 100)
	processed, err := ProcessLogo(bytes.NewReader(raw), 1024)
	if err != nil {
		t.Fatalf("ProcessLogo: %v", err)
	}
	if processed.MimeType != "image/png" {
		t.Fatalf("expected image/png, got %s", processed.MimeType)
	}
	if processed.Width != 200 || processed.Height != 100 {
		t.Fatalf("expected 200x100 unchanged, got %dx%d", processed.Width, processed.Height)
	}
	if processed.Hash == "" || len(processed.Hash) != 64 {
		t.Fatalf("expected a 64-char sha256 hex hash, got %q", processed.Hash)
	}
}

func TestProcessLogo_ValidJPEG(t *testing.T) {
	raw := solidJPEG(t, 150, 150)
	processed, err := ProcessLogo(bytes.NewReader(raw), 1024)
	if err != nil {
		t.Fatalf("ProcessLogo: %v", err)
	}
	if processed.MimeType != "image/png" {
		t.Fatalf("expected JPEG input re-encoded to image/png, got %s", processed.MimeType)
	}
}

func TestProcessLogo_DownscalesPreservingAspectRatio(t *testing.T) {
	raw := solidPNG(t, 2000, 1000) // 2:1 aspect ratio
	processed, err := ProcessLogo(bytes.NewReader(raw), 500)
	if err != nil {
		t.Fatalf("ProcessLogo: %v", err)
	}
	if processed.Width > 500 || processed.Height > 500 {
		t.Fatalf("expected both dimensions <= 500, got %dx%d", processed.Width, processed.Height)
	}
	gotRatio := float64(processed.Width) / float64(processed.Height)
	wantRatio := 2000.0 / 1000.0
	if diff := gotRatio - wantRatio; diff > 0.05 || diff < -0.05 {
		t.Fatalf("aspect ratio not preserved: got %.3f, want %.3f", gotRatio, wantRatio)
	}
}

func TestProcessLogo_OversizedSourceRejected(t *testing.T) {
	raw := hugePNG(t, maxSourceDim+1)
	_, err := ProcessLogo(bytes.NewReader(raw), 1024)
	if err != myerrors.ErrImageDimensionsTooLarge {
		t.Fatalf("expected ErrImageDimensionsTooLarge, got %v", err)
	}
}

func TestProcessLogo_GarbageBytesRejected(t *testing.T) {
	_, err := ProcessLogo(bytes.NewReader([]byte("not an image, just noise")), 1024)
	if err == nil {
		t.Fatal("expected an error for non-image input, got nil")
	}
}

func TestProcessLogo_HashStableForIdenticalInput(t *testing.T) {
	raw := solidPNG(t, 64, 64)
	p1, err := ProcessLogo(bytes.NewReader(raw), 1024)
	if err != nil {
		t.Fatalf("ProcessLogo (1st): %v", err)
	}
	p2, err := ProcessLogo(bytes.NewReader(raw), 1024)
	if err != nil {
		t.Fatalf("ProcessLogo (2nd): %v", err)
	}
	if p1.Hash != p2.Hash {
		t.Fatalf("expected identical input to hash identically, got %q vs %q", p1.Hash, p2.Hash)
	}
}
