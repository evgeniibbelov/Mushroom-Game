import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['app-icons/*.png', 'ASSET_CREDITS.md'],
    manifest: {
      id: '/', name: 'Understory: A Mushroom Walk', short_name: 'Understory',
      description: 'Explore a woodland, collect mushrooms and discover wildlife.',
      start_url: '/', scope: '/', display: 'standalone',
      background_color: '#15392c', theme_color: '#15392c', orientation: 'any',
      icons: [
        { src: '/app-icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/app-icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{html,js,css,glb,jpg,png,woff2,mp3,ogg,json,txt,md,webmanifest}'],
      maximumFileSizeToCacheInBytes: 64 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      navigateFallback: '/index.html',
    },
  })],
});