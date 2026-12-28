package main

import (
	"archive/tar"
	"bytes"
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"filippo.io/age"
)

type fakeSource struct {
	order []string
	files map[string]string
	err   error
}

func (f fakeSource) Keys(context.Context) ([]string, error) { return f.order, nil }

func (f fakeSource) Get(_ context.Context, key string) (object, error) {
	if f.err != nil {
		return object{}, f.err
	}
	body, ok := f.files[key]
	if !ok {
		return object{}, errObjectGone
	}
	return object{key: key, size: int64(len(body)), body: io.NopCloser(strings.NewReader(body))}, nil
}

func writeDump(t *testing.T, content string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "db.dump")
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

func newIdentity(t *testing.T) *age.X25519Identity {
	t.Helper()
	id, err := age.GenerateX25519Identity()
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func unpack(t *testing.T, archive []byte, id age.Identity) map[string]string {
	t.Helper()
	plain, err := age.Decrypt(bytes.NewReader(archive), id)
	if err != nil {
		t.Fatalf("decrypt: %v", err)
	}
	got := map[string]string{}
	tr := tar.NewReader(plain)
	for {
		h, err := tr.Next()
		if errors.Is(err, io.EOF) {
			return got
		}
		if err != nil {
			t.Fatalf("tar: %v", err)
		}
		body, err := io.ReadAll(tr)
		if err != nil {
			t.Fatalf("read %s: %v", h.Name, err)
		}
		got[h.Name] = string(body)
	}
}

func TestWriteArchive_EveryRecipientRecoversTheDatabaseAndTheLogos(t *testing.T) {
	owner, company := newIdentity(t), newIdentity(t)
	src := fakeSource{order: []string{"a.png", "dir/b.png"}, files: map[string]string{"a.png": "logo-a", "dir/b.png": "logo-b"}}

	var out bytes.Buffer
	n, err := writeArchive(t.Context(), &out, []age.Recipient{owner.Recipient(), company.Recipient()}, writeDump(t, "PGDMP-data"), src)
	if err != nil {
		t.Fatal(err)
	}
	if n != 2 {
		t.Errorf("images = %d, want 2", n)
	}
	if bytes.Contains(out.Bytes(), []byte("PGDMP")) || bytes.Contains(out.Bytes(), []byte("logo-a")) {
		t.Error("archive carries plaintext")
	}
	for name, id := range map[string]age.Identity{"owner": owner, "company": company} {
		got := unpack(t, out.Bytes(), id)
		if got["db.dump"] != "PGDMP-data" || got["images/a.png"] != "logo-a" || got["images/dir/b.png"] != "logo-b" || len(got) != 3 {
			t.Errorf("%s recovered %v", name, got)
		}
	}
}

func TestWriteArchive_SkipsALogoDeletedMidRun(t *testing.T) {
	id := newIdentity(t)
	src := fakeSource{order: []string{"gone.png", "kept.png"}, files: map[string]string{"kept.png": "x"}}

	var out bytes.Buffer
	n, err := writeArchive(t.Context(), &out, []age.Recipient{id.Recipient()}, writeDump(t, "d"), src)
	if err != nil {
		t.Fatal(err)
	}
	if got := unpack(t, out.Bytes(), id); n != 1 || got["images/kept.png"] != "x" || len(got) != 2 {
		t.Errorf("n=%d got=%v", n, got)
	}
}

func TestWriteArchive_FailsWhenALogoCannotBeRead(t *testing.T) {
	boom := errors.New("storage down")
	src := fakeSource{order: []string{"a.png"}, err: boom}

	_, err := writeArchive(t.Context(), io.Discard, []age.Recipient{newIdentity(t).Recipient()}, writeDump(t, "d"), src)
	if !errors.Is(err, boom) {
		t.Errorf("err = %v, want %v", err, boom)
	}
}

func TestWriteArchive_RefusesAnEmptyLogosBucket(t *testing.T) {
	if _, err := writeArchive(t.Context(), io.Discard, []age.Recipient{newIdentity(t).Recipient()}, writeDump(t, "d"), fakeSource{}); err == nil {
		t.Error("backup without logos accepted")
	}
}
