export type FeedbackCategory = "bug" | "feedback" | "other";

export interface FeedbackPayload {
  category: FeedbackCategory;
  message: string;
}

export interface QueuedFeedback extends FeedbackPayload {
  id: string;
  queuedAt: string;
  // The API credits feedback to whoever's session sends it, so the flush matches
  // this against the current brand. Absent on items queued before it existed.
  sessionBrandId?: string;
}
