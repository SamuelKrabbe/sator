export interface SSEEvent {
  id: number;
  type: string;
  entity: string;
  created_by: string;
  created_at: string;
}


// The API error codes a session can end with, which the revoke frame carries too, plus
// the client's own finding that the refresh token is gone.
export type SessionEndReason = "partner_inactive" | "sessions_revoked" | "session_expired";
