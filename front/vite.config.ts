import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import { VitePWA } from 'vite-plugin-pwa'
import type { PluginOption } from 'vite'
import { visualizer } from 'rollup-plugin-visualizer'

export default defineConfig({
  plugins: [
    react(),
    tsconfigPaths(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false,
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // Don't precache PDF chunks — large and rarely used, cache on first use instead
        globIgnores: ['**/pdf-core-*.js', '**/pdf-autotable-*.js', '**/pdf-pako-*.js'],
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
    chunkSizeWarningLimit: 500,
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('jspdf-autotable')) return 'pdf-autotable';
          if (id.includes('pako')) return 'pdf-pako';
          if (id.includes('jspdf')) return 'pdf-core';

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
        proxyTimeout: 0,
        timeout: 0,
      }
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    globals: true,
  },
})
