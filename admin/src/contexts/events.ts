import { createContext, useContext } from "react";
import { type SSEEvent } from "@/types";

interface EventsContextValue {
  events: SSEEvent[];
  lastEvent: SSEEvent | null;
}

export const EventsContext = createContext<EventsContextValue>({ events: [], lastEvent: null });
export const useEvents = () => useContext(EventsContext);
