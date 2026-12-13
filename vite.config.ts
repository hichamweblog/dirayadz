import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig, lazyPlugins } from 'vite-plus'

const isTest = Boolean(process.env.VITEST)

const config = defineConfig({
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: ['.e2b.app'],
  },
  staged: {
    '*.{ts,tsx,js,jsx,json,jsonc,css}': 'bunx biome check --write --no-errors-on-unmatched',
  },
  resolve: { tsconfigPaths: true },
  plugins: lazyPlugins(() =>
    isTest
      ? [viteReact()]
      : [
          devtools(),
          cloudflare({ viteEnvironment: { name: 'ssr' } }),
          tailwindcss(),
          tanstackStart(),
          viteReact(),
        ],
  ),
})

export default config
