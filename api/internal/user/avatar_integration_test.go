//go:build integration

package user

import (
	"bytes"
	"testing"

	"github.com/google/uuid"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
)

func TestUpdateUser_RemovingOrReplacingAnAvatarLeavesNoRowAndNoFile(t *testing.T) {
	pool := testutil.Setup(t)
	q := sqlc.New(pool)
	store := testutil.NewMemoryStorage()
	svc := NewUserService(pool, q, sse.NewEventService(q, t.Context()), nil, image.NewImageService(q, store), &config.Config{})

	var id uuid.UUID
	if err := pool.QueryRow(t.Context(), `INSERT INTO users (name, email, password_hash) VALUES ('A', 'a@test.local', 'x') RETURNING id`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	upload := func(side int) string {
		t.Helper()
		u, err := svc.UpdateUser(t.Context(), id, id, UserUpdateRequest{}, bytes.NewReader(testutil.PNGBytes(side, side)))
		if err != nil {
			t.Fatal(err)
		}
		return u.AvatarImage.StorageKey
	}
	gone := func(key string) {
		t.Helper()
		var rows int
		if err := pool.QueryRow(t.Context(), `SELECT count(*) FROM images WHERE storage_key = $1`, key).Scan(&rows); err != nil {
			t.Fatal(err)
		}
		if _, stored := store.Get(key); rows != 0 || stored {
			t.Errorf("%s: rows=%d stored=%v, want neither", key, rows, stored)
		}
	}

	first := upload(8)
	second := upload(9)
	gone(first)

	if _, err := svc.UpdateUser(t.Context(), id, id, UserUpdateRequest{RemoveAvatar: true}, nil); err != nil {
		t.Fatal(err)
	}
	gone(second)
}
