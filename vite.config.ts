import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/portfolio-dashboard/',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
