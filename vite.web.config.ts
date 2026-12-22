// Builds the renderer as a standalone web page (GitHub Pages) into out/web. The page provides
// its own host API (src/renderer/src/web) since there is no Electron preload.
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

// `--mode lan` (npm run dev:web:lan) serves over HTTPS with a self-signed certificate, for
// testing on phones and tablets: browsers only allow the audio worklet and crypto.subtle on
// HTTPS or localhost, and a LAN address over plain HTTP is neither. preview:web:lan does the same
// for the built site, which is the only one with the service worker.

/** The Modern theme's accent and light background (themes.css), for the browser's app chrome. */
const THEME_COLOR = '#6a4cff'
const BACKGROUND_COLOR = '#f3f4fb'
export default defineConfig(({ mode }) => ({
  root: resolve('src/renderer'),
  // Relative URLs, so the site works under /buzzz-midi-player/ as well as at a domain root.
  base: './',
  // Served next to the page: soundfonts/GeneralUser-GS.sf2 (with its license) and icons/
  // (the web app icons come from npm run pwa-icons).
  publicDir: resolve('resources'),
  resolve: {
    alias: {
      '@renderer': resolve('src/renderer/src'),
      '@shared': resolve('src/shared')
    }
  },
  plugins: [
    react(),
    mode === 'lan' && basicSsl(),
    // Installable web app: a manifest, and a service worker that keeps the app working offline.
    // Updates are silent: a new deploy is downloaded in the background, and the waiting worker
    // takes over once every window of the app is closed, so playback is never interrupted.
    // web/serviceWorker.ts registers it (not the plugin's virtual module, which electron-vite,
    // also bundling web/, cannot resolve).
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      // The globPatterns below already list the manifest's icons.
      includeManifestIcons: false,
      manifest: {
        id: './',
        name: 'Buzzz Midi Player',
        short_name: 'Buzzz',
        description: 'Play MIDI files, see the notes on a staff and practise your part.',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: THEME_COLOR,
        background_color: BACKGROUND_COLOR,
        icons: [
          { src: 'icons/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/pwa-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ],
        // Installed in desktop Chrome or Edge, the app can open .mid files from the file manager
        // (web/launchFiles.ts). A second file goes to the open window instead of a new one.
        file_handlers: [{ action: './', accept: { 'audio/midi': ['.mid', '.midi'] } }],
        launch_handler: { client_mode: 'focus-existing' }
      },
      workbox: {
        // The app itself; the big icon.png and logo.png are for the desktop app.
        globPatterns: [
          '**/*.{js,css,html,wasm,txt}',
          'assets/*.png',
          'icons/{favicon,pwa-192,pwa-512,maskable-512,apple-touch-icon}.png'
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
        // Lets the first install control the page that installed it, so a song played on the first
        // visit already goes through the cache. Updates still wait: without skipWaiting a new
        // worker only activates once all windows are closed, and claiming then changes nothing.
        clientsClaim: true,
        // The 32 MB SoundFont is cached when it is first used rather than at install. Cache
        // first, so replacing it needs a new file name (see SOUNDFONT_URL in web/webApi.ts). The
        // cache name is shared with web/serviceWorker.ts.
        runtimeCaching: [
          {
            urlPattern: /\/soundfonts\/[^/]+\.sf2$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'soundfont',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 1 }
            }
          }
        ]
      }
    }),
    {
      // Only in the web build: index.html is shared with the desktop app.
      name: 'web-head',
      transformIndexHtml: () => [
        {
          tag: 'link',
          attrs: { rel: 'icon', type: 'image/png', href: 'icons/favicon.png' },
          injectTo: 'head'
        },
        {
          tag: 'link',
          attrs: { rel: 'apple-touch-icon', href: 'icons/apple-touch-icon.png' },
          injectTo: 'head'
        },
        { tag: 'meta', attrs: { name: 'theme-color', content: THEME_COLOR }, injectTo: 'head' },
        {
          tag: 'meta',
          attrs: { name: 'apple-mobile-web-app-title', content: 'Buzzz' },
          injectTo: 'head'
        }
      ]
    },
    {
      // The license notices the desktop app shows from its Help menu, linked from the start page.
      // As .txt, which browsers display (GitHub Pages may offer .md files as downloads).
      name: 'web-licenses',
      apply: 'build',
      generateBundle() {
        const files = {
          'LICENSE.txt': 'LICENSE',
          'THIRD_PARTY_NOTICES.txt': 'THIRD_PARTY_NOTICES.md'
        }
        for (const [fileName, source] of Object.entries(files)) {
          this.emitFile({ type: 'asset', fileName, source: readFileSync(resolve(source)) })
        }
      }
    }
  ],
  build: {
    outDir: resolve('out/web'),
    emptyOutDir: true
  }
}))
