export interface SharingBrand {
  brand_id: string;
  brand_name: string;
}

export interface StandardResponse {
  id: string;
  partner_brand_id: string;
  name: string;
  shared_with: SharingBrand[];
  created_at: string;
  updated_at: string;
}

export type StandardSource = "empty" | "copy" | "share";

export interface StandardCreateRequest {
  name: string;
  source: StandardSource;
  from_standard_id?: string;
}

export interface StandardUpdateRequest {
  name?: string;
  detach?: boolean;
}

export interface PmsValueResponse {
  cultivar_id: string;
  cultivar_name: string;
  pms: number | null;
}

export interface StandardWithBrand {
  id: string;
  partner_brand_id: string;
  name: string;
  brand_name: string;
}
