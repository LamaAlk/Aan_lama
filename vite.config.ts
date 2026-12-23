import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    // a new address for the Quran page on every build, so a phone never shows the previous publish
    define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
    plugins: [
      react(),
      tailwindcss(),
    ],
    // Normal multi-file build (was one 26 MB index.html with every image, model and font inlined as
    // base64): the browser parsed all of it before the first frame, nothing was cached between visits,
    // and bundled images saved in settings were copied into localStorage as megabytes of text.
    // Now assets are separate hashed files (cached), and heavy pages load when opened.
    build: {
      assetsInlineLimit: 4096,
      chunkSizeWarningLimit: 4000,
      // Lama (Dec 2026): المصحف وكليم from her studio are their own page, opened inside «آن».
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          mushaf: path.resolve(__dirname, 'mushaf.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
