import type { ImageSummary } from "@/features/images";
import type { LogoPlate } from "@/utils/logoPlate";

export interface AuthBrandResponse {
    id: string;
    partner_id: string;
    /** O produto que este código vende. Ausente numa sessão em cache anterior ao campo. */
    brand_id?: string;
    logo_image_id: string;
    logo_image?: ImageSummary;
    /**
     * Placa em que o logo é pintado. Ausente em marcas em cache anteriores ao campo,
     * o que equivale ao padrão claro.
     */
    logo_plate?: LogoPlate;
    name: string;
    code: string; // 4 dígitos
    /**
     * Decide localmente se é preciso buscar os padrões BRS: o endpoint resolve uma
     * marca licenciada para ela mesma.
     */
    can_sell_brs: boolean;
    created_at: string;
}

