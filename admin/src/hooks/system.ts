import { useCallback } from "react";
import {
  transferOwnership,
} from "@/api/system";
import type { TransferOwnershipRequest } from "@/types/system";

export function useSystem() {
  const transfer = useCallback(async (data: TransferOwnershipRequest) => {
    return transferOwnership(data);
  }, []);

  return {
    transfer,
  };
}
