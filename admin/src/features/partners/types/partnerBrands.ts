import type { ImageSummary } from "@/features/images";

export interface PartnerBrand {
    id: string;
    partner_id: string;
    name: string;
    logo_image_id: string;
    logo_image?: ImageSummary;
    code: string; // 4-digit code
    can_sell_brs: boolean;
    is_default_brs_brand: boolean;
    created_at: string;
    updated_at: string;
}

export interface CreatePartnerBrandRequest {
    name: string;
    logo: File;
    code: string;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
}

export interface UpdatePartnerBrandRequest {
    name?: string;
    logo?: File;
    code?: string;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
}

// Identity of whichever brand currently holds is_default_brs_brand, from the
// staff-only GET /partnerbrands/default-brs-brand lookup.
export interface DefaultBrsBrandInfo {
    id: string;
    name: string;
}
