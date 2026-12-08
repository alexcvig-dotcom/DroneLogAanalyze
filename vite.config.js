import { defineConfig } from 'vite';

// Relative base so the site works under https://<user>.github.io/<repo>/
export default defineConfig({
  base: './',
  build: { target: 'es2020' },
  worker: { format: 'es' },
});
