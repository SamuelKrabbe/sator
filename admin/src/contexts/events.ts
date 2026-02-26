import { createContext, useContext } from "react";

export interface SSEEvent {
  id: number;
  type: string;
  entity: string;
  entity_id: string;
  payload: Record<string, string>;
  created_by: string;
  created_at: string;
}

export const EventsContext = createContext<SSEEvent[]>([]);

export function useEvents() {
  return useContext(EventsContext);
}
