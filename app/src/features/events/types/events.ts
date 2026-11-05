export interface SSEEvent {
  id: number;
  type: string;
  entity: string;
  created_by: string;
  created_at: string;
}


/**
 * Os códigos de erro da API com que uma sessão pode terminar, que o frame de revogação
 * também carrega, mais a constatação do próprio cliente de que o refresh token sumiu.
 */
export type SessionEndReason = "partner_inactive" | "sessions_revoked" | "session_expired";
