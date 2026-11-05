package user

import (
	"context"
	"errors"
	"io"
	"strings"
	"testing"
	"time"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

// Embed nil: qualquer método sem stub dá panic explícito. Só os caminhos de leitura têm stub.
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

// Troca de email também é caminho de tomada de conta: o esqueci-a-senha então manda para o endereço novo.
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

// Linhas convidadas antes da normalização guardam endereço com espaços ou nome de exibição,
// e a página de perfil o reenvia normalizado a cada save.
func TestNeedsCurrentPassword_LegacyStoredEmail(t *testing.T) {
	normalised, other := "a@x.com", "b@x.com"
	for _, stored := range []string{"  a@x.com ", "Ana <a@x.com>", "A <a@x.com>  "} {
		if needsCurrentPassword(stored, UserUpdateRequest{Email: &normalised}) {
			t.Errorf("stored %q resent as %q must not demand the password", stored, normalised)
		}
		if !needsCurrentPassword(stored, UserUpdateRequest{Email: &other}) {
			t.Errorf("stored %q changed to %q must demand the password", stored, other)
		}
	}
}

func TestVerifyWithBudget(t *testing.T) {
	hash, err := bcrypt.GenerateFromPassword([]byte("oldPassword1"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	right, wrong, empty := "oldPassword1", "nope-nope", ""

	t.Run("locks after the budget of failures, even for the right password", func(t *testing.T) {
		rl := genericauth.NewRateLimiter(2, time.Minute)
		for i := 0; i < 2; i++ {
			if got := verifyWithBudget(rl, "u", string(hash), &wrong); !errors.Is(got, myerrors.ErrInvalidCurrentPassword) {
				t.Fatalf("guess %d: got %v", i, got)
			}
		}
		if got := verifyWithBudget(rl, "u", string(hash), &right); !errors.Is(got, myerrors.ErrCurrentPasswordRateLimited) {
			t.Fatalf("got %v, want rate limited", got)
		}
	})

	t.Run("success resets the budget", func(t *testing.T) {
		rl := genericauth.NewRateLimiter(2, time.Minute)
		_ = verifyWithBudget(rl, "u", string(hash), &wrong)
		if got := verifyWithBudget(rl, "u", string(hash), &right); got != nil {
			t.Fatalf("got %v", got)
		}
		_ = verifyWithBudget(rl, "u", string(hash), &wrong)
		if got := verifyWithBudget(rl, "u", string(hash), &right); got != nil {
			t.Fatalf("budget was not reset: %v", got)
		}
	})

	t.Run("budgets are per key", func(t *testing.T) {
		rl := genericauth.NewRateLimiter(1, time.Minute)
		_ = verifyWithBudget(rl, "u1", string(hash), &wrong)
		if got := verifyWithBudget(rl, "u2", string(hash), &right); got != nil {
			t.Fatalf("got %v", got)
		}
	})

	t.Run("a missing or empty password is not a guess", func(t *testing.T) {
		rl := genericauth.NewRateLimiter(1, time.Minute)
		for _, cur := range []*string{nil, &empty, nil} {
			if got := verifyWithBudget(rl, "u", string(hash), cur); !errors.Is(got, myerrors.ErrInvalidCurrentPassword) {
				t.Fatalf("got %v", got)
			}
		}
		if got := verifyWithBudget(rl, "u", string(hash), &right); got != nil {
			t.Fatalf("got %v", got)
		}
	})
}

// Um serviço de imagem nil dá panic se alcançado: a checagem precisa recusar antes de qualquer upload.
func TestUpdateUser_RefusesBeforeProcessingTheAvatar(t *testing.T) {
	hash, err := bcrypt.GenerateFromPassword([]byte("oldPassword1"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	id, other, ghost := uuid.New(), uuid.New(), uuid.New()
	q := &fakeQuerier{byID: map[uuid.UUID]sqlc.GetUserByIDRow{
		id:    {ID: id, Email: "a@example.com", PasswordHash: string(hash)},
		other: {ID: other, Email: "o@example.com"},
	}}
	s := newTestUserService(q)
	wrong, newPw, empty := "nope-nope", "newPassword1", ""
	avatar := func() io.Reader { return strings.NewReader("not an image") }

	cases := []struct {
		name    string
		actor   uuid.UUID
		target  uuid.UUID
		req     UserUpdateRequest
		wantErr error
	}{
		{"wrong current password", id, id, UserUpdateRequest{Password: &newPw, CurrentPassword: &wrong}, myerrors.ErrInvalidCurrentPassword},
		{"someone else's account", id, other, UserUpdateRequest{}, myerrors.ErrForbidden},
		{"another account, even an unknown one", id, ghost, UserUpdateRequest{}, myerrors.ErrForbidden},
		{"own account gone", ghost, ghost, UserUpdateRequest{}, myerrors.ErrUserNotFound},
		{"blank email", id, id, UserUpdateRequest{Email: &empty}, myerrors.ErrEmailRequired},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			_, got := s.UpdateUser(context.Background(), c.actor, c.target, c.req, avatar())
			if !errors.Is(got, c.wantErr) {
				t.Fatalf("got %v, want %v", got, c.wantErr)
			}
		})
	}
}

func TestUpdateUser_LimitsCurrentPasswordGuesses(t *testing.T) {
	hash, err := bcrypt.GenerateFromPassword([]byte("oldPassword1"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	id := uuid.New()
	q := &fakeQuerier{byID: map[uuid.UUID]sqlc.GetUserByIDRow{
		id: {ID: id, Email: "a@example.com", PasswordHash: string(hash)},
	}}
	s := newTestUserService(q)
	wrong, newPw := "nope-nope", "newPassword1"
	req := UserUpdateRequest{Password: &newPw, CurrentPassword: &wrong}

	for i := 0; i < currentPasswordTries; i++ {
		if _, got := s.UpdateUser(context.Background(), id, id, req, nil); !errors.Is(got, myerrors.ErrInvalidCurrentPassword) {
			t.Fatalf("guess %d: got %v", i, got)
		}
	}
	if _, got := s.UpdateUser(context.Background(), id, id, req, nil); !errors.Is(got, myerrors.ErrCurrentPasswordRateLimited) {
		t.Fatalf("got %v, want rate limited", got)
	}
}

// Os dois frontends listam "users" em features/events/types/entities.ts e os testes do sse
// também o fixam; um erro de digitação aqui faria broadcast para ninguém, em silêncio.
func TestUserUpdatedEvent(t *testing.T) {
	actor := uuid.New()

	ev := userUpdatedEvent(actor)

	if ev.Entity != "users" || ev.Type != "user_updated" || ev.CreatedBy != actor {
		t.Fatalf("unexpected event %+v", ev)
	}
}

// Linhas legadas podem já colidir ignorando caixa, então uma edição que mantém o endereço
// gravado não pode ser recusada por um conflito que não causou.
func TestEmailChanged(t *testing.T) {
	cases := []struct {
		name, current, next string
		want                bool
	}{
		{"same", "a@example.com", "a@example.com", false},
		{"different", "a@example.com", "b@example.com", true},
		{"case only", "a@example.com", "A@example.com", true},
		{"padded row, same address", "  a@example.com ", "a@example.com", false},
		{"display-name row, same address", "Ana <a@example.com>", "a@example.com", false},
		{"display-name row, other address", "Ana <a@example.com>", "b@example.com", true},
		{"unparseable row falls back to trimmed compare", " not an email ", "not an email", false},
	}
	for _, c := range cases {
		if got := emailChanged(c.current, c.next); got != c.want {
			t.Errorf("%s: got %v, want %v", c.name, got, c.want)
		}
	}
}
