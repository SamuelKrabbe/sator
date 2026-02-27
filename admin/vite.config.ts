import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import type { PluginOption } from 'vite'

export default defineConfig({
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
  // server: {
  //   proxy: {
  //     "/api": {
  //       target: "http://localhost:8080",
  //       changeOrigin: true,
  //       secure: false,
  //       proxyTimeout: 0,
  //       timeout: 0,
  //       selfHandleResponse: false,
  //       configure: (proxy) => {
  //         proxy.on('proxyReq', (proxyReq) => {
  //           proxyReq.setHeader('connection', 'keep-alive');
  //         });
  //         proxy.on('proxyRes', (proxyRes) => {
  //           // Force disable buffering for SSE
  //           proxyRes.headers['x-accel-buffering'] = 'no';
  //           proxyRes.headers['cache-control'] = 'no-cache';
  //         });
  //       }
  //     }
  //   },
  // },
})
