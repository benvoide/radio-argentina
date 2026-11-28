import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin } from 'vite';

/** CSP estricta solo en el build (en desarrollo Vite necesita scripts inline). */
const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta name="referrer"',
      `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src * data:; media-src * blob:; connect-src *; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'" />\n    <meta name="referrer"`,
    ),
});

// En GitHub Pages (PAGES_BASE=/radio-argentina/) las rutas son absolutas a la subruta.
// En `npm run preview` local se mantiene './' para que http://localhost:4173/ siga funcionando.
export default defineConfig({
  base: process.env.PAGES_BASE || './',
  plugins: [react(), tailwindcss(), csp()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('hls.js')) return 'hls';
          if (id.includes('react')) return 'react';
        },
      },
    },
  },
});
