import { useEffect, useRef } from "react";
// Imported by path, not through the feature barrel: that barrel pulls in
// EventsProvider, and a provider importing this hook back would cycle.
import { useEvents } from "../context/EventsContext";

// Long enough to swallow a staff member saving rows one after another, short
// enough that a lone edit still feels live once the trailing run lands.
export const SYNC_COALESCE_MS = 800;

/**
 * Runs `onSync` when an SSE event for one of `entities` arrives, throttled with a
 * trailing run. Each event used to trigger its own refetch and full cache rewrite,
 * so a bulk edit upstream cost one of each per row on whatever device was open.
 */
export function useEntitySync(entities: readonly string[], onSync: () => void): void {
  const { lastEvent } = useEvents();

  // The callback closes over provider state that changes every render; a captured
  // one would run the trailing sync against a stale session brand.
  const onSyncRef = useRef(onSync);
  useEffect(() => {
    onSyncRef.current = onSync;
  });

  const lastRunAtRef = useRef(0);
  const trailingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A string, so a caller passing a fresh array literal each render does not
  // re-run the effect and re-sync on an event it already handled.
  const entityKey = entities.join(",");

  useEffect(() => {
    if (!lastEvent) return;
    if (!entityKey.split(",").includes(lastEvent.entity)) return;

    const sinceLastRun = Date.now() - lastRunAtRef.current;
    if (sinceLastRun >= SYNC_COALESCE_MS) {
      lastRunAtRef.current = Date.now();
      onSyncRef.current();
      return;
    }

    // One trailing run per burst: it reads whatever the server holds when it fires,
    // so the events it stands in for need no run of their own.
    if (trailingRef.current) return;
    trailingRef.current = setTimeout(() => {
      trailingRef.current = null;
      lastRunAtRef.current = Date.now();
      onSyncRef.current();
    }, SYNC_COALESCE_MS - sinceLastRun);
  }, [lastEvent, entityKey]);

  // Mount-scoped on purpose: cleaning up in the effect above would cancel the
  // trailing run every time a new event re-ran it.
  useEffect(
    () => () => {
      if (trailingRef.current) clearTimeout(trailingRef.current);
    },
    []
  );
}
