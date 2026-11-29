import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    open: false,
  },
  optimizeDeps: {
    include: ['@babylonjs/core', '@babylonjs/loaders/glTF'],
  },
  build: {
    chunkSizeWarningLimit: 4000,
  },
});
