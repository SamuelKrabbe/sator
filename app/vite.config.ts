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

  return {
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __APP_NAME__: JSON.stringify(env.VITE_APP_NAME),
    },
    plugins: [
      react(),
      tsconfigPaths(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: false,
        workbox: {
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api/],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          offlineGoogleAnalytics: false,
          maximumFileSizeToCacheInBytes: 400000, // ~400kb

          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,json}'],
          globIgnores: [
            '**/pdf-core-*.js',
            '**/pdf-autotable-*.js',
            '**/pdf-pako-*.js',
            '**/pdf-viewer-*.js',
            // pdf.js emits its worker as .mjs; globPatterns above doesn't list
            // mjs today, but keep both so a globPatterns change can't silently
            // pull the ~2MB worker into the precache.
            '**/pdf.worker*.{js,mjs}',
          ],

          runtimeCaching: [
            {
              urlPattern: ({ url }) => apiOrigin ? url.origin === apiOrigin : url.pathname.startsWith('/api'),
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
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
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
              // A module worker's top-level fetch reports destination
              // 'worker', not 'script', so it doesn't match the
              // static-resources rule below. It's deliberately excluded from
              // the precache (globIgnores, ~2MB > maximumFileSizeToCacheInBytes)
              // but still needs to work offline, so cache it at runtime
              // instead. Content-hashed filename, so CacheFirst is safe.
              urlPattern: ({ request }) => request.destination === 'worker',
              handler: 'CacheFirst',
              options: {
                cacheName: 'pdf-worker',
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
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
