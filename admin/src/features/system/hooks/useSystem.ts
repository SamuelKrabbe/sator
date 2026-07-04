import { useCallback } from "react";
import {
  type TransferOwnershipRequest,
  transferOwnership,
} from "@/features/system";

export function useSystem() {
  const transfer = useCallback(async (data: TransferOwnershipRequest) => {
    return transferOwnership(data);
  }, []);

  return {
    transfer,
  };
}
