import type { CultivarDetailsResponse } from "./cultivarDetails";

export interface CultivarResponse {
  id: string;
  name: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  is_brs: boolean;
}

export interface CultivarOptions {
  label: string;
  value: string;
}

export interface CultivarWithDetailsResponse extends CultivarResponse {
  details: CultivarDetailsResponse | null;
}
