import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: '/f1/',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        accueil: resolve(import.meta.dirname, 'index.html'),
        ecuries: resolve(import.meta.dirname, 'ecuries/index.html'),
        calendrier: resolve(import.meta.dirname, 'calendrier/index.html'),
        histoire: resolve(import.meta.dirname, 'histoire/index.html'),
      },
    },
  },
})
