import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './',
  plugins: [vue()],
  build: {
    license: { fileName: 'THIRD-PARTY.md' },
    rollupOptions: { output: { inlineDynamicImports: true } },
    chunkSizeWarningLimit: 1250
  }
})
