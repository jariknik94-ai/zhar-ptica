import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import svgr from 'vite-plugin-svgr'
import { ViteImageOptimizer } from 'vite-plugin-image-optimizer'

function prerenderPreview(): Plugin {
  return {
    name: 'prerender-preview',
    configurePreviewServer(server) {
      server.middlewares.use((request, _response, next) => {
        const path = request.url?.split('?')[0]
        if (path === '/') request.url = '/_prerender/home.html'
        if (path === '/price') request.url = '/_prerender/price.html'
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    svgr(),
    prerenderPreview(),
    ViteImageOptimizer({
      // Фотографии уже оптимизированы; повторное сжатие ухудшит качество.
      exclude: /(?:Before1|After1)(?:-[\w-]+)?\.webp$/,
      png: { quality: 80 },
      jpeg: { quality: 80 },
      webp: { quality: 80 },
      avif: { quality: 70 },
    }),
  ],

  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})
