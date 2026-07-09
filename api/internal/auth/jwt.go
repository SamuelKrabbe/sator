package auth

import (
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/golang-jwt/jwt/v5"
)

func (s *AuthService) GenerateToken(subj Subject) (string, error) {
	claims := Claims{
		SubjectID:   subj.ID,
		SubjectType: subj.Type,
		IsOwner:     subj.IsOwner,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(s.cfg.JWTExpiration)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(s.cfg.JWTSecret))
}

func (s *AuthService) ValidateToken(tokenStr string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(tokenStr, &Claims{}, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, myerrors.ErrUnexpectedSignMethod
		}
		return []byte(s.cfg.JWTSecret), nil
	})
	if err != nil || !token.Valid {
		return nil, myerrors.ErrInvalidToken
	}
	claims, ok := token.Claims.(*Claims)
	if !ok {
		return nil, myerrors.ErrInvalidTokenClaims
	}
	return claims, nil
}

func (s *AuthService) TokenExpiration() time.Duration { return s.cfg.JWTExpiration }
