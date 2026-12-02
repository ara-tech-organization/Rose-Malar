/* global process */
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

const BASE = '/Rose-Malar'

// Opening a page address without the /Rose-Malar part (for example localhost:5173/about)
// goes to the same page under the base path instead of showing an error.
const keepBase = () => {
  const middleware = (req, res, next) => {
    const url = req.url || ''
    // /Rose-Malar (no last slash) opens the site as it is, with no redirect to /Rose-Malar/
    if (url === BASE || url.startsWith(`${BASE}?`)) {
      req.url = `${BASE}/${url.slice(BASE.length)}`
      return next()
    }
    const skip = url.startsWith(BASE) || /^\/(api|@|node_modules|src|assets)/.test(url) || /\.[a-z0-9]+(\?|$)/i.test(url)
    if (skip) return next()
    res.statusCode = 302
    res.setHeader('Location', BASE + (url === '/' ? '/' : url))
    res.end()
  }
  return {
    name: 'keep-base-path',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

// The site's own pictures and videos live on the cloud storage (see scripts/upload-assets.mjs).
// Any import of a file listed in src/data/cloudAssets.json becomes that file's cloud link, so the
// build no longer carries those files. Set LOCAL_ASSETS=1 to use the files in src/assets instead.
const cloudAssets = () => {
  const file = path.resolve('src/data/cloudAssets.json')
  const map = fs.existsSync(file) && !process.env.LOCAL_ASSETS ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  const root = path.resolve('src').split(path.sep).join('/') + '/'
  return {
    name: 'cloud-assets',
    enforce: 'pre',
    load(id) {
      const clean = id.split('?')[0].split(path.sep).join('/')
      if (!clean.startsWith(root + 'assets/')) return null
      const hit = map[clean.slice(root.length)]
      return hit?.url ? `export default ${JSON.stringify(hit.url)}` : null
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: `${BASE}/`,
  plugins: [cloudAssets(), react(), keepBase()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        ws: true,
        // A live-update connection that a browser tab closes or that the server restarts ends with
        // "ECONNRESET". That is normal, so it is not printed. Other errors still are.
        configure: (proxy) => {
          const quiet = (err) => err?.code === 'ECONNRESET' || err?.code === 'EPIPE'
          proxy.on('error', (err) => { if (!quiet(err)) console.error('[proxy]', err.message) })
          proxy.on('proxyReqWs', (_req, _socket, ws) => ws.on('error', (err) => { if (!quiet(err)) console.error('[proxy ws]', err.message) }))
          proxy.on('open', (sock) => sock.on('error', () => {}))
        },
      },
    },
  },
})
