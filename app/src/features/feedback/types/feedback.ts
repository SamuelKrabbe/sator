export type FeedbackCategory = "bug" | "feedback" | "other";

export interface FeedbackPayload {
  category: FeedbackCategory;
  message: string;
}

export interface QueuedFeedback extends FeedbackPayload {
  id: string;
  queuedAt: string;
  /**
   * A API atribui o feedback à sessão que o envia, então o flush compara este campo com a marca
   * atual. Ausente em itens enfileirados antes de ele existir.
   */
  sessionBrandId?: string;
}
