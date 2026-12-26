import { defineConfig } from 'vite'
import logo from './api/logo.js'
import gecko from './api/gecko.js'
// On Vercel /api/logo is a function; run the same code locally.
const use = (s) => { s.middlewares.use('/api/logo', (q, r) => logo({ url: q.originalUrl }, r)); s.middlewares.use('/gecko', (q, r) => gecko({ url: q.originalUrl }, r)) }, api = { name: 'api', configureServer: use, configurePreviewServer: use }
// Pons' Launch API sends no CORS headers, so the browser reaches it through this proxy.
const proxy = { '/dex/': { target: 'https://api.dexscreener.com', changeOrigin: true, rewrite: (p) => p.replace(/^\/dex/, '') }, '/pons': { target: 'https://launchapi.ponsfamily.com', changeOrigin: true, rewrite: (p) => p.replace(/^\/pons/, ''), configure: (x) => x.on('proxyReq', (r) => { for (const h of ['origin', 'referer', 'cookie']) r.removeHeader(h); r.setHeader('user-agent', 'zpon-cash/0.1') }) }, '/rpc': { target: 'https://rpc.mainnet.chain.robinhood.com', changeOrigin: true, rewrite: () => '/' } }
export default defineConfig({ plugins: [api], server: { proxy, port: 5199, strictPort: true }, preview: { proxy, port: 5199 }, build: { target: 'es2022', rollupOptions: { input: ['index.html', 'terminal.html', 'app.html'] } } })
