package loginanalytics

import "github.com/mileusna/useragent"

// ParseUserAgent extracts a browser name, OS name, and coarse device
// category from a raw User-Agent header. Best-effort: an unparseable or
// empty string yields empty browser/os and device_type "unknown" rather
// than an error — this is telemetry, not a security check.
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
