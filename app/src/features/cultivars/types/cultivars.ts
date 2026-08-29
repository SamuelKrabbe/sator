import type { CultivarDetailsResponse } from "./cultivarDetails";

export interface CultivarResponse {
  id: string;
  name: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  is_brs: boolean;
  // null for both a cultivar with no species on file and one cached before
  // the API grew this field — the two are indistinguishable client-side.
  species: string | null;
  species_genus: string | null;
  species_label: string | null;
}

export interface CultivarOptions {
  label: string;
  value: string;
}

export interface CultivarGroup {
  label: string;
  options: CultivarOptions[];
}

export interface CultivarWithDetailsResponse extends CultivarResponse {
  details: CultivarDetailsResponse | null;
}
