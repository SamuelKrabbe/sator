export interface CultivarResponse {
  id: string;
  name: string;
  pms_podium: string;
  pms_golden: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface CreateCultivarRequest {
  name: string;
  pms_podium: string;
  pms_golden: string;
}

export interface UpdateCultivarRequest {
  name?: string | null;
  pms_podium?: string | null;
  pms_golden?: string | null;
}
