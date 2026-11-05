/** Um parceiro que vende uma marca, e o código de quatro dígitos que o prova. */
export interface PartnerBrand {
    id: string;
    partner_id: string; // o vendedor
    brand_id: string;
    code: string;
    /** Testes do próprio staff: fica fora de todo relatório, e o histórico de relatórios vai junto quando é excluído. */
    is_test: boolean;
    /** Sessões não expiradas, enviadas pelo endpoint de lista; um código buscado sozinho informa as suas. */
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
    /** Lido só quando o código muda de fato. Omitido quer dizer revogar. */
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
