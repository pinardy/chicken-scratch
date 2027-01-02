import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// `base: './'` keeps every asset path relative, so the built `dist/` folder can be
// served from any sub-path (nginx location, OpenShift route prefix, IIS virtual dir).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Chicken Scratch',
        short_name: 'Chicken Scratch',
        description: 'Draw shapes, let gravity do the rest, and help the hens through hundreds of physics puzzles.',
        theme_color: '#17493d',
        background_color: '#17493d',
        display: 'standalone',
        orientation: 'any',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Everything the game needs is precached: it runs fully offline after first load.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    // They simulate a lot, and there is nothing to wait for: slow only means a busy machine.
    testTimeout: 60_000,
  },
});
