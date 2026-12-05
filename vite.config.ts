import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 8192,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
