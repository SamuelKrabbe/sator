import type { ImageSummary } from "@/features/images";
import type { LogoPlate } from "@/utils/logoPlate";

export interface Brand {
    id: string;
    partner_id: string; // the owner
    name: string;
    logo_image_id: string;
    logo_image?: ImageSummary;
    logo_plate?: LogoPlate;
    can_sell_brs: boolean;
    is_default_brs_brand: boolean;
    codes_count: number;
    created_at: string;
    updated_at: string;
}

export interface CreateBrandRequest {
    name: string;
    logo: File;
    logo_plate?: LogoPlate;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
}

export interface UpdateBrandRequest {
    partner_id?: string;
    name?: string;
    logo?: File;
    logo_plate?: LogoPlate;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
}

// Whichever brand currently holds is_default_brs_brand.
export interface DefaultBrsBrandInfo {
    id: string;
    name: string;
}
