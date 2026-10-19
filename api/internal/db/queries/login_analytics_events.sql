-- name: InsertLoginAnalyticsEvent :exec
INSERT INTO login_analytics_events (
    subject_id, subject_type, ip, geo_city, geo_state, geo_country,
    browser, os, device_type, client_timezone
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10);

-- A test code's logins are staff's own devices; rows from before it was marked stay hidden.
-- name: GetLoginAnalyticsBreakdown :many
SELECT
    browser, os, device_type, geo_country, geo_state, geo_city,
    COUNT(*) AS event_count
FROM login_analytics_events
WHERE subject_id = $1 AND subject_type = $2
    AND NOT EXISTS (SELECT 1 FROM partner_brands t WHERE t.id = subject_id AND t.is_test)
GROUP BY browser, os, device_type, geo_country, geo_state, geo_city
ORDER BY event_count DESC;
