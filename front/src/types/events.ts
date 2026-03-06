export interface SSEEvent {
  id: number;
  type: string;
  entity: string;
  entity_id: string;
  payload: Record<string, string>;
  created_by: string;
  created_at: string;
}

