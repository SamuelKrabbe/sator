import { useEffect, useState } from "react";
import { useEvents } from "../context/EventsContext";

// navigator.onLine stays true on a captive or dead network, so a failed event stream
// counts too. The delay swallows an API deploy's few seconds of dropped stream.
export function useOffline(delayMs = 5000): boolean {
  const { error } = useEvents();
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const down = !online || error !== null;
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (!down) return;
    const timer = setTimeout(() => setConfirmed(true), delayMs);
    return () => {
      clearTimeout(timer);
      setConfirmed(false);
    };
  }, [down, delayMs]);

  // `down &&` is what makes recovery instant; `confirmed` resets in the cleanup above.
  return down && confirmed;
}
