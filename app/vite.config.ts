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

// Enviado em cada aceite como prova do texto exato aceito; LEGAL_VERSION é o que pede de novo.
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
  // Qual deploy o aparelho roda; VERSION só muda num bump. Base 36, não um Date.now()
  // cortado, cujos primeiros dígitos só mudam a cada ~2,8 horas.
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
        // Worker escrito à mão: o generateSW registra o listener de message num callback
        // assíncrono de módulo, que um worker parado nunca alcança.
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        // O app registra o worker sozinho (src/lib/pwa.ts); um auto-registro injetado
        // concorreria com ele.
        registerType: 'prompt',
        injectRegister: null,
        manifest: false,
        injectManifest: {
          // Cabe o worker de ~1,25MB do pdf.js. Os chunks de PDF vão no precache, não em runtime
          // caching: gerar relatório é o fluxo central, e no campo pode faltar sinal no primeiro uso.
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
            // O __vitePreload do Vite e os helpers de interop CommonJS do Rollup são de todo chunk
            // com import dinâmico. Soltos, caíam em pdf-core e a entrada arrastava o jsPDF eager (117 KB gzip).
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

            // Ancorado na fronteira do pacote: um prefixo 'node_modules/react' também pegava
            // react-markdown e prendia a árvore micromark/mdast (90 KB) no chunk eager da LegalPage.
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
      // Arquivos de teste renderizando o app inteiro em paralelo davam timeouts intermitentes
      // por disputa de CPU na suíte do admin/; aqui pelo mesmo risco.
      fileParallelism: false,
    },
  }
})
