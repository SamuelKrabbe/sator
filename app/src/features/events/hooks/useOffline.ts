import { useEffect, useState } from "react";
import { useEvents } from "../context/EventsContext";

/**
 * navigator.onLine segue true numa rede cativa ou morta, então uma falha do stream de eventos
 * também conta. O atraso absorve os poucos segundos de stream caído num deploy da API.
 */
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

  // `down &&` é o que torna a recuperação imediata; `confirmed` é zerado no cleanup acima.
  return down && confirmed;
}
