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

// Enviado com cada aceite como prova do texto exato aceito; é o LEGAL_VERSION que pede de novo.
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
  // Qual deploy um aparelho está rodando; VERSION só muda num bump. Base 36, não um Date.now()
  // fatiado, cujos dígitos iniciais só mudam a cada ~2,8 horas.
  const buildId = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? Date.now().toString(36)

  return {
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __LEGAL_HASH__: JSON.stringify(legalDocumentsHash(path.resolve(__dirname, './src/features/legal/assets'))),
      __BUILD_ID__: JSON.stringify(buildId),
      __APP_NAME__: JSON.stringify(env.VITE_APP_NAME),
      // O console cita o app do cliente em textos para o staff, e não há pacote compartilhado de onde
      // ler o VITE_APP_NAME dele.
      __CLIENT_APP_NAME__: JSON.stringify(env.VITE_CLIENT_APP_NAME || 'Sator'),
    },
    assetsInclude: ["**/*.md"],
    plugins: [
      react(),
      tsconfigPaths(),
      VitePWA({
        // Worker escrito à mão: o generateSW registra o listener de mensagem dentro de um callback de
        // módulo assíncrono, que um worker parado nunca alcança.
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        // O app registra o worker sozinho (src/lib/pwa.ts) e decide quando ativá-lo; um auto-registro
        // injetado correria contra isso.
        registerType: 'prompt',
        injectRegister: null,
        manifest: false,
        injectManifest: {
          // O index.html e seus assets vão juntos ao precache: só o shell servia o HTML de um deploy cujos assets a origem já
          // não tinha, o vercel.json reescrevia o ausente para index.html, o MIME estrito falhava e o app travava no boot.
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
      // Vários arquivos de teste renderizando a árvore inteira em paralelo (React + fake-indexeddb +
      // timers reais) davam timeouts intermitentes por disputa de CPU; não vale caçar com waitFor maior.
      fileParallelism: false,
    },
  }
})
