package user

import (
	"context"
	"errors"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

// Nil embed: any unstubbed method panics loudly. Only the read paths are stubbed.
type fakeQuerier struct {
	sqlc.Querier
	byID    map[uuid.UUID]sqlc.GetUserByIDRow
	byEmail map[string]sqlc.GetUserByEmailRow
	list    []sqlc.ListUsersRow
}

func (f *fakeQuerier) GetUserByID(_ context.Context, id uuid.UUID) (sqlc.GetUserByIDRow, error) {
	row, ok := f.byID[id]
	if !ok {
		return sqlc.GetUserByIDRow{}, pgx.ErrNoRows
	}
	return row, nil
}

func (f *fakeQuerier) GetUserByEmail(_ context.Context, email string) (sqlc.GetUserByEmailRow, error) {
	row, ok := f.byEmail[email]
	if !ok {
		return sqlc.GetUserByEmailRow{}, pgx.ErrNoRows
	}
	return row, nil
}

func (f *fakeQuerier) ListUsers(_ context.Context) ([]sqlc.ListUsersRow, error) {
	return f.list, nil
}

func newTestUserService(q *fakeQuerier) *UserService {
	return NewUserService(nil, q, nil, nil, nil, nil)
}

func TestGetUserByID_NotFound(t *testing.T) {
	s := newTestUserService(&fakeQuerier{byID: map[uuid.UUID]sqlc.GetUserByIDRow{}})

	_, err := s.GetUserByID(context.Background(), uuid.New())
	if err != myerrors.ErrUserNotFound {
		t.Fatalf("expected ErrUserNotFound, got %v", err)
	}
}

func TestGetUserByID_Found_NoAvatar(t *testing.T) {
	id := uuid.New()
	q := &fakeQuerier{byID: map[uuid.UUID]sqlc.GetUserByIDRow{
		id: {ID: id, Email: "a@example.com"},
	}}
	s := newTestUserService(q)

	u, err := s.GetUserByID(context.Background(), id)
	if err != nil {
		t.Fatalf("GetUserByID: %v", err)
	}
	if u.Email != "a@example.com" {
		t.Fatalf("got email %q", u.Email)
	}
	if u.AvatarImage != nil {
		t.Fatalf("expected nil AvatarImage when no avatar storage key is set, got %+v", u.AvatarImage)
	}
}

func TestGetUserByID_Found_WithAvatar(t *testing.T) {
	id := uuid.New()
	key, mime := "avatars/x.png", "image/png"
	var w, h int32 = 100, 200
	hash := "deadbeef"
	q := &fakeQuerier{byID: map[uuid.UUID]sqlc.GetUserByIDRow{
		id: {
			ID: id, Email: "b@example.com",
			AvatarStorageKey: &key, AvatarMimeType: &mime,
			AvatarWidth: &w, AvatarHeight: &h, AvatarHash: &hash,
		},
	}}
	s := newTestUserService(q)

	u, err := s.GetUserByID(context.Background(), id)
	if err != nil {
		t.Fatalf("GetUserByID: %v", err)
	}
	if u.AvatarImage == nil {
		t.Fatal("expected a populated AvatarImage")
	}
	if u.AvatarImage.StorageKey != key || u.AvatarImage.MimeType != mime {
		t.Fatalf("avatar summary mismatch: %+v", u.AvatarImage)
	}
}

func TestGetUserByEmail_NotFound(t *testing.T) {
	s := newTestUserService(&fakeQuerier{byEmail: map[string]sqlc.GetUserByEmailRow{}})

	_, err := s.GetUserByEmail(context.Background(), "missing@example.com")
	if err != myerrors.ErrUserNotFound {
		t.Fatalf("expected ErrUserNotFound, got %v", err)
	}
}

func TestGetUserByEmail_Found(t *testing.T) {
	q := &fakeQuerier{byEmail: map[string]sqlc.GetUserByEmailRow{
		"c@example.com": {ID: uuid.New(), Email: "c@example.com"},
	}}
	s := newTestUserService(q)

	u, err := s.GetUserByEmail(context.Background(), "c@example.com")
	if err != nil {
		t.Fatalf("GetUserByEmail: %v", err)
	}
	if u.Email != "c@example.com" {
		t.Fatalf("got %q", u.Email)
	}
}

func TestListUsers(t *testing.T) {
	q := &fakeQuerier{list: []sqlc.ListUsersRow{
		{ID: uuid.New(), Email: "one@example.com"},
		{ID: uuid.New(), Email: "two@example.com"},
	}}
	s := newTestUserService(q)

	users, err := s.ListUsers(context.Background())
	if err != nil {
		t.Fatalf("ListUsers: %v", err)
	}
	if len(users) != 2 {
		t.Fatalf("expected 2 users, got %d", len(users))
	}
}

func TestListUsers_Empty(t *testing.T) {
	s := newTestUserService(&fakeQuerier{})

	users, err := s.ListUsers(context.Background())
	if err != nil {
		t.Fatalf("ListUsers: %v", err)
	}
	if len(users) != 0 {
		t.Fatalf("expected 0 users, got %d", len(users))
	}
}

func TestVerifyCurrentPassword(t *testing.T) {
	hash, err := bcrypt.GenerateFromPassword([]byte("oldPassword1"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	right, wrong, empty := "oldPassword1", "nope-nope", ""

	cases := []struct {
		name    string
		current *string
		wantErr error
	}{
		{"correct", &right, nil},
		{"wrong", &wrong, myerrors.ErrInvalidCurrentPassword},
		{"empty", &empty, myerrors.ErrInvalidCurrentPassword},
		{"missing", nil, myerrors.ErrInvalidCurrentPassword},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := verifyCurrentPassword(string(hash), c.current); !errors.Is(got, c.wantErr) {
				t.Fatalf("got %v, want %v", got, c.wantErr)
			}
		})
	}
}

// An email change is a takeover path too: forgot-password then mails the new address.
func TestNeedsCurrentPassword(t *testing.T) {
	same, other, pw, empty := "a@x.com", "b@x.com", "newPassword1", ""
	cases := []struct {
		name string
		req  UserUpdateRequest
		want bool
	}{
		{"name only", UserUpdateRequest{}, false},
		{"same email resent", UserUpdateRequest{Email: &same}, false},
		{"email changed", UserUpdateRequest{Email: &other}, true},
		{"password changed", UserUpdateRequest{Password: &pw}, true},
		{"empty password ignored", UserUpdateRequest{Password: &empty}, false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := needsCurrentPassword(same, c.req); got != c.want {
				t.Fatalf("got %v, want %v", got, c.want)
			}
		})
	}
}

// Both frontends list "users" in features/events/types/entities.ts and sse's own
// tests pin it too; a typo here would silently broadcast to nobody.
func TestUserUpdatedEvent(t *testing.T) {
	actor := uuid.New()

	ev := userUpdatedEvent(actor)

	if ev.Entity != "users" || ev.Type != "user_updated" || ev.CreatedBy != actor {
		t.Fatalf("unexpected event %+v", ev)
	}
}

// Legacy rows may already collide case-insensitively, so an edit that keeps the
// stored address must not be refused for a clash it did not cause.
func TestEmailChanged(t *testing.T) {
	cases := []struct {
		name, current, next string
		want                bool
	}{
		{"same", "a@example.com", "a@example.com", false},
		{"different", "a@example.com", "b@example.com", true},
		{"case only", "a@example.com", "A@example.com", true},
	}
	for _, c := range cases {
		if got := emailChanged(c.current, c.next); got != c.want {
			t.Errorf("%s: got %v, want %v", c.name, got, c.want)
		}
	}
}
