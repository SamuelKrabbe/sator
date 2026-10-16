import type { ReactNode } from 'react';

// An <a> without href is inert, so render the bare children when no website is
// configured instead of a link that silently does nothing.
export function WebsiteLink({ url, children }: { url?: string; children: ReactNode }) {
    if (!url) return <>{children}</>;
    return (
        <a href={url} target="_blank" rel="noopener noreferrer">
            {children}
        </a>
    );
}
