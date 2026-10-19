// A partner selling a brand, and the four-digit code that proves it.
export interface PartnerBrand {
    id: string;
    partner_id: string; // the seller
    brand_id: string;
    code: string;
    // Staff's own testing: left out of every report, and its report history goes when it is deleted.
    is_test: boolean;
    // Unexpired sessions, sent by the list endpoint; a code fetched alone reports its own.
    active_sessions: number;
    created_at: string;
    updated_at: string;
}

export interface CreatePartnerBrandRequest {
    partner_id: string;
    brand_id: string;
    code: string;
    is_test: boolean;
}

export interface UpdatePartnerBrandRequest {
    brand_id?: string;
    code?: string;
    // Read only when the code actually changes. Omitted means revoke.
    revoke_sessions?: boolean;
    is_test?: boolean;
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
