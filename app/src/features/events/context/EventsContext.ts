import { createContext, useContext } from "react";
import type { SSEEvent } from "@/features/events";

interface EventsContextValue {
  lastEvent: SSEEvent | null;
  error: Error | null;
  // Bumped when the server ends this session. A counter, not a boolean: a second
  // revocation after a re-login has to be distinguishable from the first.
  revokedAt: number;
}

export const EventsContext = createContext<EventsContextValue>({
  lastEvent: null,
  error: null,
  revokedAt: 0,
});
export const useEvents = () => useContext(EventsContext);
