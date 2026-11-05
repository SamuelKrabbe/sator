package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/jackc/pgx/v5"
)

func (s *AuthService) GenerateRefreshToken(
	ctx context.Context,
	subjectID, subjectType string,
) (string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	token := hex.EncodeToString(raw)

	hash := sha256.Sum256([]byte(token))
	hashStr := hex.EncodeToString(hash[:])

	err := s.store.CreateRefreshToken(
		ctx,
		subjectID,
		subjectType,
		hashStr,
		time.Now().Add(s.cfg.RefreshTokenExpiration),
	)
	return token, err
}

func (s *AuthService) RefreshAccessToken(
	ctx context.Context,
	rawToken, audience string,
) (string, string, error) {
	hash := sha256.Sum256([]byte(rawToken))
	hashStr := hex.EncodeToString(hash[:])

	// Só a ausência encerra a sessão: os clientes saem da conta com ela, então uma falha
	// de banco tem de aparecer como tal.
	rt, err := s.store.GetRefreshTokenByHash(ctx, hashStr)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", "", myerrors.ErrInvalidRefreshToken
	}
	if err != nil {
		return "", "", fmt.Errorf("looking up refresh token: %w", err)
	}

	subj, err := s.resolver.ResolveSubject(ctx, rt.SubjectID, rt.SubjectType)
	if errors.Is(err, pgx.ErrNoRows) || errors.Is(err, myerrors.ErrSubjectTypeMismatch) {
		if err := s.store.DeleteRefreshTokenByHash(ctx, hashStr); err != nil {
			return "", "", err
		}
		return "", "", myerrors.ErrInvalidRefreshToken
	}
	if err != nil {
		return "", "", fmt.Errorf("resolving refresh token subject: %w", err)
	}

	newAccessToken, err := s.GenerateAccessToken(subj, audience)
	if err != nil {
		return "", "", err
	}

	newRefreshToken, err := s.GenerateRefreshToken(ctx, subj.ID, subj.Type)
	if err != nil {
		return "", "", err
	}

	// Apaga só após criar o novo: falhar antes mantém o token do cliente, e o blip vira retry,
	// não logout. Duas renovações simultâneas passam a busca; recusar uma deslogaria uma aba.
	if err := s.store.DeleteRefreshTokenByHash(ctx, hashStr); err != nil {
		return "", "", err
	}

	return newAccessToken, newRefreshToken, nil
}

// RevokeRefreshToken encerra uma única sessão/dispositivo.
func (s *AuthService) RevokeRefreshToken(ctx context.Context, rawToken string) error {
	hash := sha256.Sum256([]byte(rawToken))
	hashStr := hex.EncodeToString(hash[:])
	return s.store.DeleteRefreshTokenByHash(ctx, hashStr)
}

// RevokeAllRefreshTokensBySubject encerra TODAS as sessões/dispositivos do sujeito.
func (s *AuthService) RevokeAllRefreshTokensBySubject(ctx context.Context, subjectID, subjectType string) error {
	return s.store.DeleteRefreshTokensBySubject(ctx, subjectID, subjectType)
}

func (s *AuthService) RefreshTokenExpiration() time.Duration {
	return s.cfg.RefreshTokenExpiration
}
