const API_BASE = import.meta.env.VITE_API_BASE;

export function createEventSource(): EventSource {
  return new EventSource(`${API_BASE}/events`, { withCredentials: true });
}
