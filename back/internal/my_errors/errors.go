package myerrors

import "errors"

var (
	ErrInvalidToken    = errors.New("invalid or expired invite token")
	ErrInvalidTokenFmt = errors.New("invalid token format")
	ErrMissingFields   = errors.New("token and password are required")
)
