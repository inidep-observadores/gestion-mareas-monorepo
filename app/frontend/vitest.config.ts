import { fileURLToPath, URL } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    // También los tests de las reglas de OBS 2027 (packages/obs-domain/README.md)
    include: [...configDefaults.include, '../../packages/obs-domain/test/**/*.test.ts'],
  },
})
