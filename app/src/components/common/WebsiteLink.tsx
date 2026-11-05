import type { ReactNode } from 'react';

// Um <a> sem href é inerte: sem site configurado, renderiza só os filhos em vez de um
// link que não faz nada.
export function WebsiteLink({ url, children }: { url?: string; children: ReactNode }) {
    if (!url) return <>{children}</>;
    return (
        <a href={url} target="_blank" rel="noopener noreferrer">
            {children}
        </a>
    );
}
