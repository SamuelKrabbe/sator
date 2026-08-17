import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import type { PluginOption } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { visualizer } from 'rollup-plugin-visualizer'

import { readFileSync } from 'fs'
import path from 'path'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const version = readFileSync(path.resolve(__dirname, './VERSION'), 'utf-8').trim()
  const apiOrigin = env.VITE_API_BASE ? new URL(env.VITE_API_BASE).origin : undefined
  // Which deploy a device is actually running: VERSION only changes at a bump,
  // so it cannot tell a stale install from a current one.
  const buildId = (process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now())).slice(0, 7)

  return {
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __APP_NAME__: JSON.stringify(env.VITE_APP_NAME),
      __BUILD_ID__: JSON.stringify(buildId),
    },
    plugins: [
      react(),
      tsconfigPaths(),
      VitePWA({
        // The app registers the worker itself (src/lib/pwa.ts) and prompts
        // before activating it — an injected auto-registration would race that.
        registerType: 'prompt',
        injectRegister: null,
        manifest: false,
        workbox: {
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api/],
          cleanupOutdatedCaches: true,
          // A worker that claims and skips waiting mid-session swaps the
          // precache under a page whose lazy chunks already resolved to the
          // old hashes, and left a plain refresh showing the old build (the
          // page had already been served by the outgoing worker). It now
          // waits for the user's explicit "update".
          clientsClaim: false,
          skipWaiting: false,
          offlineGoogleAnalytics: false,
          // Large enough for pdf.js's ~1.25MB worker. The PDF chunks are
          // deliberately precached rather than left to runtime caching:
          // generating a report is the app's core flow, and runtime caching
          // only ever populates after a first online use — which is exactly
          // the moment a user in the field may have no signal.
          maximumFileSizeToCacheInBytes: 2000000,

          globPatterns: ['**/*.{js,mjs,css,html,svg,png,ico,woff2,json}'],

          runtimeCaching: [
            {
              // Function urlPatterns are serialized via toString() into sw.js — closures
              // over build-time vars like apiOrigin don't survive, so bake the value
              // into a RegExp literal instead (regex source is self-contained).
              urlPattern: apiOrigin
                ? new RegExp(`^${apiOrigin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`)
                : /^https?:\/\/[^/]+\/api\//,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'api-cache',
                networkTimeoutSeconds: 5,
                cacheableResponse: {
                  statuses: [0, 200],
                },
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24, // 1 day
                },
              },
            },
            {
              urlPattern: ({ request }) => request.destination === 'font',
              handler: 'CacheFirst',
              options: {
                cacheName: 'fonts',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
              },
            },
            {
              urlPattern: ({ request }) => request.destination === 'image',
              handler: 'CacheFirst',
              options: {
                cacheName: 'images',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
            {
              urlPattern: ({ request }) =>
                request.destination === 'script' ||
                request.destination === 'style',
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'static-resources',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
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

            if (id.includes('node_modules/react')) return 'react';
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
