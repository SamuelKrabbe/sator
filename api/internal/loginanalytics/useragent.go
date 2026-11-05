package loginanalytics

import "github.com/mileusna/useragent"

// ParseUserAgent é telemetria de melhor esforço, não checagem de segurança: um header
// ilegível rende campos vazios e device_type "unknown".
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
