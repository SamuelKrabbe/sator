export interface CultivarResponse {
  id: string;
  name: string;
  pms_podium: string;
  pms_golden: string;
  created_at: string;
  updated_at: string;
}

export interface CultivarRequest {
  name: string;
  pms_podium: string;
  pms_golden: string;
}

