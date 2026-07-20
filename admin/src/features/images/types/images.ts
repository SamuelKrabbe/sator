export interface ImageSummary {
  storage_key: string;
  mime_type: string;
  width?: number;
  height?: number;
  hash?: string;
}

export interface ImageURLResponse {
  url: string;
  expires_at: string;
}
