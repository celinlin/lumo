import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
const root = '/home/user/lumo';
export default defineConfig({
  root,
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(root, 'src'), '@shared': path.resolve(root, 'shared') } },
  server: { port: 5193, strictPort: true, proxy: { '/api': 'http://localhost:8813', '/sandbox': 'http://localhost:8813', '/files': 'http://localhost:8813' } },
});
