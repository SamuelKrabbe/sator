FROM golang:1.25.0-alpine AS builder

ARG APP_VERSION=dev

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN ACTUAL_VERSION="${APP_VERSION}"; \
    if [ "${ACTUAL_VERSION}" = "dev" ]; then \
        if [ -f "./VERSION" ]; then \
            ACTUAL_VERSION=$(cat ./VERSION); \
        elif [ -f "../VERSION" ]; then \
            ACTUAL_VERSION=$(cat ../VERSION); \
        fi; \
    fi; \
    CGO_ENABLED=0 GOOS=linux go build \
    -ldflags="-s -w -X 'github.com/SamuelKrabbe/calculadora-spv/back/internal/server.appVersion=${ACTUAL_VERSION}'" \
    -o main ./cmd/api/main.go

FROM alpine:3.20

RUN apk --no-cache add ca-certificates tzdata

# Create non-root user
RUN adduser -D appuser

WORKDIR /app

COPY --from=builder /app/main .
COPY --from=builder /app/internal/db/migrations ./internal/db/migrations

USER appuser

EXPOSE 8080
EXPOSE 8081

ENTRYPOINT ["./main"]
CMD ["serve"]
