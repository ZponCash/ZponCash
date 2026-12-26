// Backup route for chart data when a visitor's network cannot reach GeckoTerminal.
// Only the three kinds of path this site uses are passed on, so it is not an open proxy.
const OK = /^(pools\/0x[0-9a-f]{40,64}\/(trades|ohlcv\/(minute|hour|day))|dexes\/pons-(v3|v2-dex|dot-family)\/pools)$/i, ARGS = ['aggregate', 'limit', 'page', 'sort']
export default async function handler(req, res) {
  const u = new URL(req.url, 'http://x'), path = (u.searchParams.get('path') ?? u.pathname.replace(/^\/(api\/)?gecko\/?/, '')).replace(/^\//, '')
  if (!OK.test(path)) { res.statusCode = 400; return res.end('unknown path') }
  const q = new URLSearchParams(); for (const k of ARGS) if (/^\w{1,24}$/.test(u.searchParams.get(k) || '')) q.set(k, u.searchParams.get(k))
  try {
    const r = await fetch(`https://api.geckoterminal.com/api/v2/networks/robinhood/${path}?${q}`, { signal: AbortSignal.timeout(9000), headers: { accept: 'application/json' } }), body = await r.text()
    res.statusCode = r.status; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', r.ok ? 'public, max-age=20, s-maxage=45, stale-while-revalidate=120' : 'no-store'); res.end(body)
  } catch { res.statusCode = 504; res.end('{}') }
}
