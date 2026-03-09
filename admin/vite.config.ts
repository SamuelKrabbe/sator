import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import type { PluginOption } from 'vite'

import { readFileSync } from 'fs'
import path from 'path'

const version = readFileSync(path.resolve(__dirname, '../VERSION'), 'utf-8').trim()

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  plugins: [
    react(),
    tsconfigPaths(),
  ] as PluginOption[],
  build: {
    chunkSizeWarningLimit: 500,
    target: 'esnext',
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
        proxyTimeout: 0,
        timeout: 0,
      }
    },
  },
})
