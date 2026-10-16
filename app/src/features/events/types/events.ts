export interface SSEEvent {
  id: number;
  type: string;
  entity: string;
  created_by: string;
  created_at: string;
}


// The API error codes a session can end with; the revoke frame carries the same one.
export type SessionEndReason = "partner_inactive" | "sessions_revoked";
