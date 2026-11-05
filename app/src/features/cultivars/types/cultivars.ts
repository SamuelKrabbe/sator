import type { CultivarDetailsResponse } from "./cultivarDetails";

export interface CultivarResponse {
  id: string;
  name: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  is_brs: boolean;
  /**
   * null tanto para cultivar sem espécie cadastrada quanto para uma em cache de antes de a
   * API ter este campo — no cliente, os dois são indistinguíveis.
   */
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
