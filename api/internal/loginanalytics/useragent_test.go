package loginanalytics

import "testing"

func TestParseUserAgent_DesktopChrome(t *testing.T) {
	ua := "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
	browser, os, deviceType := ParseUserAgent(ua)
	if browser != "Chrome" {
		t.Errorf("expected browser Chrome, got %q", browser)
	}
	if os != "Windows" {
		t.Errorf("expected os Windows, got %q", os)
	}
	if deviceType != "desktop" {
		t.Errorf("expected device_type desktop, got %q", deviceType)
	}
}

func TestParseUserAgent_MobileAndroidChrome(t *testing.T) {
	ua := "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
	browser, os, deviceType := ParseUserAgent(ua)
	if browser != "Chrome" {
		t.Errorf("expected browser Chrome, got %q", browser)
	}
	if os != "Android" {
		t.Errorf("expected os Android, got %q", os)
	}
	if deviceType != "mobile" {
		t.Errorf("expected device_type mobile, got %q", deviceType)
	}
}

func TestParseUserAgent_MobileSafari(t *testing.T) {
	ua := "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
	browser, os, deviceType := ParseUserAgent(ua)
	if browser != "Safari" {
		t.Errorf("expected browser Safari, got %q", browser)
	}
	if os != "iOS" {
		t.Errorf("expected os iOS, got %q", os)
	}
	if deviceType != "mobile" {
		t.Errorf("expected device_type mobile, got %q", deviceType)
	}
}

func TestParseUserAgent_EmptyStringDoesNotPanic(t *testing.T) {
	browser, os, deviceType := ParseUserAgent("")
	if browser != "" || os != "" {
		t.Errorf("expected empty browser/os for empty UA, got browser=%q os=%q", browser, os)
	}
	if deviceType != "unknown" {
		t.Errorf("expected device_type unknown for empty UA, got %q", deviceType)
	}
}
