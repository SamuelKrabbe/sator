export interface PartnerBrand {
    id: string;
    partner_id: string;
    name: string;
    logo_url: string;
    code: string; // 4-digit code
    created_at: string;
    updated_at: string;
}

export interface PartnerBrandFormData {
    name: string;
    logo_url: string;
    code: string;
}

