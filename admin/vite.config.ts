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
  // Which deploy a device is actually running: VERSION only changes at a bump,
  // so it cannot tell a stale install from a current one.
  const buildId = (process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now())).slice(0, 7)

  return {
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __BUILD_ID__: JSON.stringify(buildId),
      __APP_NAME__: JSON.stringify(env.VITE_APP_NAME),
    },
    assetsInclude: ["**/*.md"],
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
          // No offline app shell caching — just enough precache for install + SPA nav fallback.
          globPatterns: ['index.html', 'manifest.webmanifest', '*.png', 'apple-touch-icon.png'],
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
            if (id.includes('@zag-js')) return 'chakra-zag';
            if (id.includes('@chakra-ui')) return 'chakra-ui';
            if (id.includes('@emotion')) return 'chakra-emotion';

            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) return 'react';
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
      // CPU-contention timeouts under parallel file execution — flat, not
      // worth chasing with longer waitFor timeouts.
      fileParallelism: false,
    },
  }
})
