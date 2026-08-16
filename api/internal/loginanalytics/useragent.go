package loginanalytics

import "github.com/mileusna/useragent"

// Best-effort telemetry, not a security check: an unparseable header yields empty
// fields and device_type "unknown".
func ParseUserAgent(ua string) (browser, os, deviceType string) {
	if ua == "" {
		return "", "", "unknown"
	}

	parsed := useragent.Parse(ua)

	switch {
	case parsed.Bot:
		deviceType = "bot"
	case parsed.Mobile:
		deviceType = "mobile"
	case parsed.Tablet:
		deviceType = "tablet"
	case parsed.Desktop:
		deviceType = "desktop"
	default:
		deviceType = "unknown"
	}

	return parsed.Name, parsed.OS, deviceType
}
