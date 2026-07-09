package config

import (
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	PostgresHost     string
	PostgresPort     int
	PostgresUser     string
	PostgresPassword string
	PostgresDB       string
	PostgresSSL      bool
	PostgresDriver   string

	GooseDBString     string
	GooseDriver       string
	GooseMigrationDir string

	ServerPort         int
	ServerReadTimeout  time.Duration
	ServerWriteTimeout time.Duration
	ServerCtxTimeout   time.Duration
	ServerSSL          bool
	ServerDebug        bool

	JWTSecret              string
	JWTExpiration          time.Duration
	RefreshTokenExpiration time.Duration

	AllowedOrigins []string

	IsDev                 bool
	LogLevel              string
	AllowUserRegistration bool

	ResendAPIKey string
	EmailFrom    string
	AppURL       string
	DevURL       string

	OwnerEmail    string
	OwnerPassword string
}

func LoadConfig() *Config {
	if err := godotenv.Load(); err != nil {
		log.Println("Warning: .env file not found, using system environment variables")
	}

	parseBool := func(key string) bool {
		v := os.Getenv(key)
		return v == "true" || v == "1"
	}

	parseInt := func(key string) int {
		v := os.Getenv(key)
		i, err := strconv.Atoi(v)
		if err != nil {
			log.Fatalf("Invalid integer for %s: %v", key, err)
		}
		return i
	}

	parseDuration := func(key string) time.Duration {
		v := os.Getenv(key)

		if strings.HasSuffix(v, "d") {
			days, err := strconv.Atoi(strings.TrimSuffix(v, "d"))
			if err != nil {
				log.Fatalf("Invalid duration for %s: %v", key, err)
			}
			return time.Duration(days) * 24 * time.Hour
		}

		t, err := time.ParseDuration(v)
		if err != nil {
			log.Fatalf("Invalid duration for %s: %v", key, err)
		}
		return t
	}

	parseStringSlice := func(key string) []string {
		v := os.Getenv(key)
		if v == "" {
			return []string{}
		}
		parts := strings.Split(v, ",")
		for i := range parts {
			parts[i] = strings.TrimSpace(parts[i])
		}
		return parts
	}

	return &Config{
		PostgresHost:     os.Getenv("POSTGRES_HOST"),
		PostgresPort:     parseInt("POSTGRES_PORT"),
		PostgresUser:     os.Getenv("POSTGRES_USER"),
		PostgresPassword: os.Getenv("POSTGRES_PASSWORD"),
		PostgresDB:       os.Getenv("POSTGRES_DB"),
		PostgresSSL:      parseBool("POSTGRES_SSL"),
		PostgresDriver:   os.Getenv("POSTGRES_DRIVER"),

		GooseDBString:     os.Getenv("GOOSE_DBSTRING"),
		GooseDriver:       os.Getenv("GOOSE_DRIVER"),
		GooseMigrationDir: os.Getenv("GOOSE_MIGRATION_DIR"),

		ServerPort:         parseInt("SERVER_PORT"),
		ServerReadTimeout:  parseDuration("SERVER_READ_TIMEOUT"),
		ServerWriteTimeout: parseDuration("SERVER_WRITE_TIMEOUT"),
		ServerCtxTimeout:   parseDuration("SERVER_CTX_TIMEOUT"),
		ServerSSL:          parseBool("SERVER_SSL"),
		ServerDebug:        parseBool("SERVER_DEBUG"),

		JWTSecret:              os.Getenv("JWT_SECRET"),
		JWTExpiration:          parseDuration("JWT_EXPIRATION"),
		RefreshTokenExpiration: parseDuration("REFRESH_TOKEN_EXPIRATION"),

		AllowedOrigins: parseStringSlice("ALLOWED_ORIGINS"),

		IsDev:                 parseBool("IS_DEV"),
		LogLevel:              os.Getenv("LOG_LEVEL"),
		AllowUserRegistration: parseBool("ALLOW_USER_REGISTRATION"),

		ResendAPIKey: os.Getenv("RESEND_API_KEY"),
		EmailFrom:    os.Getenv("EMAIL_FROM"),
		AppURL:       os.Getenv("APP_URL"),
		DevURL:       os.Getenv("DEV_URL"),

		OwnerEmail:    os.Getenv("OWNER_EMAIL"),
		OwnerPassword: os.Getenv("OWNER_PASSWORD"),
	}
}

func (cfg Config) GetDsn() string {
	return fmt.Sprintf(
		"postgres://%s:%s@%s:%d/%s",
		cfg.PostgresUser,
		cfg.PostgresPassword,
		cfg.PostgresHost,
		cfg.PostgresPort,
		cfg.PostgresDB,
	)
}
