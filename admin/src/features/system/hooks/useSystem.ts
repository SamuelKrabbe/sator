import { useCallback } from "react";
import {
  transferOwnership,
} from "@/features/system/api";
import type { TransferOwnershipRequest } from "@/features/system/types";

export function useSystem() {
  const transfer = useCallback(async (data: TransferOwnershipRequest) => {
    return transferOwnership(data);
  }, []);

  return {
    transfer,
  };
}
