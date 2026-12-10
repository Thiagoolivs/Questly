import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { capaNoIndex } from './src/brand/capa.js'

// Põe a capa (src/brand/capa.js) no index.html: o estilo, o markup dentro do
// #root e as imagens de abertura do iPhone. Assim a tela que aparece antes do
// JavaScript é a mesma do React e a mesma das imagens.
const capa = { name: 'questly-capa', transformIndexHtml: (html) => capaNoIndex(html) }

// Frontend mobile-first do Questly (PWA instalável na tela inicial).
export default defineConfig({
  plugins: [
    react(),
    capa,
    VitePWA({
      registerType: 'autoUpdate',
      // Registramos na mão em src/pwa-update.js (para checar atualização quando
      // o app volta do segundo plano), então o plugin não injeta o script dele.
      injectRegister: null,
      // Os ícones do manifest entram sozinhos; as capas do iPhone e a prévia
      // de link não precisam ir para o cache offline.
      includeAssets: ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'push-handlers.js'],
      // Injeta nossos handlers de push/clique no service worker gerado.
      workbox: { importScripts: ['/push-handlers.js'] },
      manifest: {
        // O Android monta a tela de abertura com o nome, o ícone e a cor de fundo.
        name: 'Questly',
        short_name: 'Questly',
        description: 'Desafios, hábitos e constância — sozinho, em casal ou em grupo.',
        lang: 'pt-BR',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        // Gerados por scripts/brand-assets.mjs. A maskable tem a marca menor,
        // para caber no recorte (círculo, gota, squircle) de cada aparelho.
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
    }),
  ],
  server: { host: true, port: 5173 },
})
