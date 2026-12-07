import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages: https://mubinaktas.github.io/ingilizce/
export default defineConfig({
  base: '/ingilizce/',
  // Seviye dosyaları (src/data/levels/*.json) ayrı parçalar; en büyüğü ~700 kB (gzip ~270 kB).
  build: { chunkSizeWarningLimit: 1024 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/ingilizce/',
        name: 'Kelime Defteri',
        short_name: 'Kelime',
        description: 'A1–C2 seviyelerinde günlük İngilizce kelime, aralıklı tekrar ve konuşma pratiği.',
        lang: 'tr',
        dir: 'ltr',
        start_url: '/ingilizce/',
        scope: '/ingilizce/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f6f3ec',
        theme_color: '#f6f3ec',
        categories: ['education', 'productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json,webmanifest}'],
        navigateFallback: '/ingilizce/index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
});
