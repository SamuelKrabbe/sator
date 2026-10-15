import type { ImageSummary } from "@/features/images";
import type { LogoPlate } from "@/utils/logoPlate";

export interface AuthBrandResponse {
    id: string;
    partner_id: string;
    // The product this code sells. Absent on a session cached before the field existed.
    brand_id?: string;
    logo_image_id: string;
    logo_image?: ImageSummary;
    // Which plate the logo is painted on. Absent on brands cached before the
    // field existed, which is exactly the light default.
    logo_plate?: LogoPlate;
    name: string;
    code: string; // 4-digit code
    // Decides locally whether BRS standards need fetching at all: the endpoint
    // resolves a licensed brand to itself.
    can_sell_brs: boolean;
    created_at: string;
}

