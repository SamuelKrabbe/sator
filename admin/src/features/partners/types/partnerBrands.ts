import type { ImageSummary } from "@/features/images";
import type { LogoPlate } from "@/utils/logoPlate";

export interface PartnerBrand {
    id: string;
    partner_id: string;
    name: string;
    logo_image_id: string;
    logo_image?: ImageSummary;
    // Which plate the logo is painted on. Absent on records cached before the
    // field existed, which is exactly the light default.
    logo_plate?: LogoPlate;
    code: string; // 4-digit code
    can_sell_brs: boolean;
    is_default_brs_brand: boolean;
    // Count of this brand's unexpired sessions, sent only by the list
    // endpoints; a brand fetched on its own reports 0.
    active_sessions: number;
    created_at: string;
    updated_at: string;
}

export interface LoginAnalyticsBreakdown {
    browser: string;
    os: string;
    device_type: string;
    geo_country: string;
    geo_state: string;
    geo_city: string;
    event_count: number;
}

export interface CreatePartnerBrandRequest {
    name: string;
    logo: File;
    code: string;
    logo_plate?: LogoPlate;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
}

export interface UpdatePartnerBrandRequest {
    name?: string;
    logo?: File;
    code?: string;
    logo_plate?: LogoPlate;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
    // Read only when the code actually changes. Omitted means revoke.
    revoke_sessions?: boolean;
}

// Identity of whichever brand currently holds is_default_brs_brand, from the
// staff-only GET /partnerbrands/default-brs-brand lookup.
export interface DefaultBrsBrandInfo {
    id: string;
    name: string;
}
