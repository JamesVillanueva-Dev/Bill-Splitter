import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages serves a project site from /<repo>/, not from the domain root, so
// every emitted asset URL has to carry that prefix. The deploy workflow passes it
// in via BASE_PATH; dev, preview, and tests all fall back to '/' so nothing local
// has to know the repo name.
const base = process.env.BASE_PATH || '/';

// https://vite.dev/config/
export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
});
