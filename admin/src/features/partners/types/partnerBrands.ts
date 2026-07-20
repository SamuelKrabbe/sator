import type { ImageSummary } from "@/features/images";

export interface PartnerBrand {
    id: string;
    partner_id: string;
    name: string;
    logo_image_id: string;
    logo_image?: ImageSummary;
    code: string; // 4-digit code
    created_at: string;
    updated_at: string;
}

export interface CreatePartnerBrandRequest {
    name: string;
    logo: File;
    code: string;
}

export interface UpdatePartnerBrandRequest {
    name?: string;
    logo?: File;
    code?: string;
}
