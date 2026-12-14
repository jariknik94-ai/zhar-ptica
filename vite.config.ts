import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import svgr from 'vite-plugin-svgr'
import { ViteImageOptimizer } from 'vite-plugin-image-optimizer'

const prerenderedPaths = new Set(['/', '/price', '/privacy', '/consent'])

function prerenderPreview(): Plugin {
  return {
    name: 'prerender-preview',
    configurePreviewServer(server) {
      server.middlewares.use((request, _response, next) => {
        const path = request.url?.split('?')[0]
        if (path && prerenderedPaths.has(path) && (request.method === 'GET' || request.method === 'HEAD')) {
          const file = `_prerender/${path.slice(1) || 'home'}.html`
          if (existsSync(resolve(server.config.root, server.config.build.outDir, file))) request.url = `/${file}`
        }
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
