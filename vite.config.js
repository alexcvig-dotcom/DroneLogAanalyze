import { defineConfig } from 'vite';

// Relative base so the site works under https://<user>.github.io/<repo>/
export default defineConfig({
  base: './',
  // three.js (3D replay) is a lazily loaded ~600 kB chunk.
  build: { target: 'es2020', chunkSizeWarningLimit: 700 },
  worker: { format: 'es' },
});
