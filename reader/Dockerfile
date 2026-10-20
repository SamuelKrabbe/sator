FROM golang:1.25.0-alpine AS builder

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o reader .

FROM docker.io/chromedp/headless-shell:155.0.8059.26

# Chromium leaves zombie children behind a PID 1 that does not reap them.
RUN apt-get update \
    && apt-get install -y --no-install-recommends dumb-init ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home appuser

COPY --from=builder /app/reader /usr/local/bin/reader

USER appuser

EXPOSE 8080

ENTRYPOINT ["dumb-init", "--"]
CMD ["reader"]
