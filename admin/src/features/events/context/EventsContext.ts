import { createContext, useContext } from "react";
import { type SSEEvent } from "@/features/events";

interface EventsContextValue {
  lastEvent: SSEEvent | null;
  error: Error | null;
}

export const EventsContext = createContext<EventsContextValue>({ lastEvent: null, error: null });
export const useEvents = () => useContext(EventsContext);
