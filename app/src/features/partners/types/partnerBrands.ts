import type { ImageSummary } from "@/features/images";

export interface AuthBrandResponse {
    id: string;
    partner_id: string;
    logo_image_id: string;
    logo_image?: ImageSummary;
    name: string;
    code: string; // 4-digit code
    created_at: string;
}

