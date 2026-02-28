import { createContext, useContext } from "react";
import { type SSEEvent } from "@/types";

interface EventsContextValue {
  events: SSEEvent[];
  lastEvent: SSEEvent | null;
  isLoading: boolean;
  error: Error | null;
}

export const EventsContext = createContext<EventsContextValue>({ events: [], lastEvent: null, isLoading: false, error: null });
export const useEvents = () => useContext(EventsContext);
