import type { ImageSummary } from "@/features/images";

export interface AuthBrandResponse {
    id: string;
    partner_id: string;
    logo_image_id: string;
    logo_image?: ImageSummary;
    name: string;
    code: string; // 4-digit code
    // Decides locally whether BRS standards need fetching at all: the endpoint
    // resolves a licensed brand to itself.
    can_sell_brs: boolean;
    created_at: string;
}

