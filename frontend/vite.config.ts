import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const enablePwa = process.env.VITE_PWA_DISABLED !== 'true'

export default defineConfig({
  plugins: [
    react(),
    enablePwa
      ? VitePWA({
          registerType: 'autoUpdate',
          minify: false,
          includeAssets: ['word_ladder_logo.svg', 'apple-touch-icon.png'],
          manifest: {
            name: 'Word Ladder',
            short_name: 'Word Ladder',
            description: 'Word Ladder vocabulary trainer with offline support',
            theme_color: '#0b1220',
            background_color: '#0b1220',
            display: 'standalone',
            start_url: '/',
            icons: [
              { src: '/icons/wort-ladder-192x192.png', sizes: '192x192', type: 'image/png' },
              { src: '/icons/wort-ladder-512x512.png', sizes: '512x512', type: 'image/png' },
              {
                src: '/icons/wort-ladder-maskable-192x192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'maskable',
              },
              {
                src: '/icons/wort-ladder-maskable-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
              },
            ],
          },
          workbox: {
            navigateFallback: '/index.html',
          },
          devOptions: {
            enabled: true,
          },
        })
      : undefined,
  ].filter(Boolean),
  server: {
    port: 5173,
    host: '0.0.0.0',
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
    },
  },
})
