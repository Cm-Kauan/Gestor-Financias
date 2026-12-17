import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relativa: permite publicar em subpasta (ex.: GitHub Pages) sem reconfigurar.
export default defineConfig({
  base: './',
  plugins: [react()],
});
