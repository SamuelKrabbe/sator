export type FeedbackCategory = "bug" | "feedback" | "other";

export interface FeedbackPayload {
  category: FeedbackCategory;
  message: string;
}

export interface QueuedFeedback extends FeedbackPayload {
  id: string;
  queuedAt: string;
}
