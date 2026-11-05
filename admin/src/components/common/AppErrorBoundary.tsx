import { Component, type ErrorInfo, type ReactNode } from "react";
import { useLanguage } from "@/i18n";
import { ErrorState } from "./ErrorState";

export function CrashFallback() {
    const { t } = useLanguage();
    return <ErrorState message={t("common.tryAgain")} onRetry={() => window.location.reload()} />;
}

/** Sem ele, um erro de render desmonta a raiz inteira e sobra só a cor da página. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error("Render failed", error, info.componentStack);
    }

    render() {
        return this.state.failed ? <CrashFallback /> : this.props.children;
    }
}
