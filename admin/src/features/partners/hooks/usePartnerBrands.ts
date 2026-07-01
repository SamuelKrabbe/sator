import { useCallback, useEffect, useState } from "react";
import type { PartnerBrand, PartnerBrandFormData } from "@/features/partners/types";
import { getPartnerBrands, createPartnerBrand, updatePartnerBrand, deletePartnerBrand, countPartnerBrands } from "@/features/partners/api";

export function usePartnerBrands(partnerId: string | null) {
    const [brands, setBrands] = useState<PartnerBrand[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<Error | null>(null);

    const refetch = useCallback(async () => {
        if (!partnerId) {
            setBrands([]);
            return;
        }
        setIsLoading(true);
        setError(null);
        try {
            const res = await api.get<PartnerBrand[]>(`/partners/${partnerId}/brands`);
            setBrands(res.data);
        } catch (err) {
            setError(err instanceof Error ? err : new Error("Failed to load brands"));
        } finally {
            setIsLoading(false);
        }
    }, [partnerId]);

    useEffect(() => {
        refetch();
    }, [refetch]);

    const create = useCallback(
        async (data: PartnerBrandFormData) => {
            if (!partnerId) throw new Error("No partner selected");
            const res = await api.post<PartnerBrand>(`/partners/${partnerId}/brands`, data);
            return res.data;
        },
        [partnerId]
    );

    const update = useCallback(async (brandId: string, data: Partial<PartnerBrandFormData>) => {
        const res = await api.put<PartnerBrand>(`/brands/${brandId}`, data);
        return res.data;
    }, []);

    const remove = useCallback(async (brandId: string) => {
        await api.delete(`/brands/${brandId}`);
    }, []);

    return { brands, isLoading, error, create, update, remove, refetch };
}
