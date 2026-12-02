import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  // VITE_BASE=/lumo/ for the GitHub Pages preview (served from a sub-path).
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(process.cwd(), 'src'),
      '@shared': path.resolve(process.cwd(), 'shared'),
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: { '/api': 'http://localhost:8787', '/sandbox': 'http://localhost:8787', '/files': 'http://localhost:8787' },
  },
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 900 },
});
