import { Component, type ErrorInfo, type ReactNode } from "react";
import { useLanguage } from "@/i18n";
import { ErrorState } from "./ErrorState";

export function CrashFallback() {
    const { t } = useLanguage();
    return <ErrorState message={t("common.tryAgain")} onRetry={() => window.location.reload()} />;
}

// Without it, one render error unmounts the whole root and leaves only the page colour.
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
