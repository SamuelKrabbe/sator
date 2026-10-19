import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import type { PluginOption } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { visualizer } from 'rollup-plugin-visualizer'

import { createHash } from 'crypto'
import { readdirSync, readFileSync } from 'fs'
import path from 'path'

// Sent with each acceptance as proof of the exact text accepted; LEGAL_VERSION is what re-prompts.
function legalDocumentsHash(dir: string): string {
  const hash = createHash('sha256')
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.md')).sort()) {
    hash.update(name).update('\0').update(readFileSync(path.join(dir, name))).update('\0')
  }
  return hash.digest('hex')
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const version = readFileSync(path.resolve(__dirname, './VERSION'), 'utf-8').trim()
  // Which deploy a device is running; VERSION only moves at a bump. Base 36, not
  // a sliced Date.now(), whose leading digits only change every ~2.8 hours.
  const buildId = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? Date.now().toString(36)

  return {
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __LEGAL_HASH__: JSON.stringify(legalDocumentsHash(path.resolve(__dirname, './src/features/legal/assets'))),
      __APP_NAME__: JSON.stringify(env.VITE_APP_NAME),
      __BUILD_ID__: JSON.stringify(buildId),
    },
    plugins: [
      react(),
      tsconfigPaths(),
      VitePWA({
        // Hand-written worker: generateSW's output registers its message listener
        // inside an async module callback, which a stopped worker never reaches.
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        // The app registers the worker itself (src/lib/pwa.ts) and prompts
        // before activating it — an injected auto-registration would race that.
        registerType: 'prompt',
        injectRegister: null,
        manifest: false,
        injectManifest: {
          // Large enough for pdf.js's ~1.25MB worker. The PDF chunks are
          // deliberately precached rather than left to runtime caching:
          // generating a report is the app's core flow, and runtime caching
          // only ever populates after a first online use — which is exactly
          // the moment a user in the field may have no signal.
          maximumFileSizeToCacheInBytes: 2000000,

          globPatterns: ['**/*.{js,mjs,css,html,svg,png,ico,woff2,json}'],
        },
      }),
      visualizer({
        open: false,
        filename: 'stats.html',
        gzipSize: true,
        brotliSize: true,
      })
    ] as PluginOption[],
    build: {
      target: 'es2022',
      modulePreload: {
        polyfill: false
      },
      rollupOptions: {
        output: {
          manualChunks(id) {
            // Vite's __vitePreload helper and Rollup's CommonJS interop
            // helpers are shared by every chunk that has a dynamic import.
            // Left to land wherever they were first needed they ended up
            // inside pdf-core, so the entry imported one symbol from it and
            // dragged all of jsPDF into the first-load preload list — 117 KB
            // gzip, for an app that only builds a PDF on demand.
            if (id.includes('preload-helper') || id.includes('commonjsHelpers')) {
              return 'vendor-interop';
            }

            if (id.includes('jspdf-autotable')) return 'pdf-autotable';
            if (id.includes('pako')) return 'pdf-pako';
            if (id.includes('jspdf')) return 'pdf-core';
            if (id.includes('pdfjs-dist')) return 'pdf-viewer';

            if (id.includes('@zag-js')) return 'chakra-zag';
            if (id.includes('@chakra-ui')) return 'chakra-ui';
            if (id.includes('@emotion')) return 'chakra-emotion';

            // Anchored to the package boundary: a bare 'node_modules/react'
            // prefix match also caught react-markdown, which pinned it and its
            // whole micromark/mdast tree — 90 KB — into the eager chunk that
            // LegalPage's lazy() was supposed to defer.
            if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          },
        },
      },
    },
    server: {
      proxy: {
        "/api": {
          target: "http://localhost:8080",
          changeOrigin: true,
          secure: false,
        }
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
      globals: true,
      // Multiple test files rendering the full app tree concurrently (each
      // spinning up React + fake-indexeddb + real timers) caused intermittent
      // CPU-contention timeouts under parallel file execution in admin/'s
      // equivalent suite — flat, not worth chasing with longer waitFor
      // timeouts. Applied here too for the same risk profile.
      fileParallelism: false,
    },
  }
})
