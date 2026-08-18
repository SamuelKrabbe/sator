import { useStandardsContext } from "./context/StandardsContext";

// One bootstrap and one SSE listener for the whole app: this used to run per call
// site, and it has two.
export const useStandards = useStandardsContext;
