import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The dashboard lives in /web; API calls are proxied to the backend so the
// browser only ever talks to one origin during development.
export default defineConfig({
  root: 'web',
  // SHOW_BETA_TABS (build-time, default false) is read by web/src/lib/flags.ts.
  envPrefix: ['VITE_', 'SHOW_BETA_TABS'],
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: `http://localhost:${process.env.PORT ?? 8787}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
});
