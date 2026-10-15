import type { LogoPlate } from "@/utils/logoPlate";

export interface BrsBrand {
  id: string;
  name: string;
  partner_logo_image_id: string;
  brand_logo_image_id: string;
  // Absent on a record cached before the field existed: the light default.
  brand_logo_plate?: LogoPlate;
}
