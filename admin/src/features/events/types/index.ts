export * from './entities';
export interface SSEEvent {
  id: number;
  type: string;
  entity: string;
  created_by: string;
  created_at: string;
}

