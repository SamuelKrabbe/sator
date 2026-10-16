import { createContext, useContext } from "react";
import type { SessionEndReason, SSEEvent } from "@/features/events";

interface EventsContextValue {
  lastEvent: SSEEvent | null;
  error: Error | null;
  // Bumped when the server ends this session. A counter, not a boolean: a second
  // revocation after a re-login has to be distinguishable from the first.
  revokedAt: number;
  // Why, for the sign-in banner. Optional: a test's static context may omit it.
  revokeReason?: SessionEndReason;
  // Bumped when the server tells this session its own data changed. A counter for
  // the same reason revokedAt is one: the second signal must not look like none.
  refreshAt: number;
}

export const EventsContext = createContext<EventsContextValue>({
  lastEvent: null,
  error: null,
  revokedAt: 0,
  refreshAt: 0,
});
export const useEvents = () => useContext(EventsContext);
