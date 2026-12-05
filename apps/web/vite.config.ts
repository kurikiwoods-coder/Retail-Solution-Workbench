import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const licenseDirectory = new URL('./public/licenses/', import.meta.url)

export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    {
      name: 'workbench-license-notices',
      generateBundle() {
        for (const filename of readdirSync(licenseDirectory).sort()) {
          this.emitFile({
            type: 'asset',
            fileName: `licenses/${filename}`,
            source: readFileSync(new URL(filename, licenseDirectory)),
          })
        }
      },
    },
  ],
  publicDir: false,
  build: {
    license: { fileName: 'licenses/bundled-dependencies.md' },
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
})
