/**
 * Resolved by Vite to the emitted, content-hashed worker asset. Shared so the
 * preview dialog and the warm-up below can never drift onto different URLs —
 * warming one URL while the dialog requests another would silently do nothing.
 */
export const pdfWorkerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
).href;

let warmed = false;

/**
 * Pulls the lazily-chunked PDF code into the service worker's runtime caches
 * ahead of time: jsPDF (builds the report), pdf.js (previews it) and pdf.js's
 * ~1.2MB worker. All four are deliberately kept out of the precache manifest
 * for install size, which means they'd otherwise only be cached the first time
 * a user generates a report — and for a field app that first time is exactly
 * when signal is least likely. Warming while the results are on screen makes
 * the report work offline for a user who has merely opened the app online.
 *
 * Skipped under Save-Data. Best-effort throughout: a failed warm just means
 * the old on-demand behaviour, so failures are swallowed deliberately rather
 * than surfaced to the user.
 */
export function warmPdfCaches() {
    if (warmed) return;
    warmed = true;

    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;

    const run = () => {
        void import('jspdf').catch(() => {});
        void import('jspdf-autotable').catch(() => {});
        void import('pdfjs-dist').catch(() => {});
        void fetch(pdfWorkerSrc).catch(() => {});
    };

    if ('requestIdleCallback' in window) {
        window.requestIdleCallback(run, { timeout: 5000 });
    } else {
        setTimeout(run, 2000);
    }
}
