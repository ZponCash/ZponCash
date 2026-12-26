// The logo a Pons token stores in its own contract, resized and cached at the edge.
// It takes a token address, never a URL, so it cannot be used as an open proxy.
const RPC = ['https://rpc.mainnet.chain.robinhood.com', 'https://robinhood.drpc.org'], LOGO = '0xfb7f21eb' // logo()
const DIRECT = /^https:\/\/(images\.pump\.fun|j7m\.io|files\.catbox\.moe)\// // image hosts that refuse the resizer
const CID = /(Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{50,})/, SAFE = /^image\/(png|jpeg|webp|gif)\b/, MAX = 6e6

async function onChain(token) {
  for (const url of RPC) try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(6000), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: token, data: LOGO }, 'latest'] }) })
    const { result: h, error } = await r.json(); if (error) return null; if (!h || h.length < 130) return ''
    const at = 2 + Number(BigInt('0x' + h.slice(2, 66))) * 2, n = Number(BigInt('0x' + h.slice(at, at + 64)))
    return n > 2048 ? '' : Buffer.from(h.slice(at + 64, at + 64 + n * 2), 'hex').toString('utf8').trim()
  } catch { /* try the next node */ }
  return null
}
async function grab(url, ms) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) }), type = r.headers.get('content-type') || ''
  if (!r.ok || !SAFE.test(type) || +r.headers.get('content-length') > MAX) { r.body?.cancel(); throw new Error(`${r.status} ${type}`) }
  const body = Buffer.from(await r.arrayBuffer()); if (!body.length || body.length > MAX) throw new Error('size'); return { type, body }
}
const small = (u) => 'https://wsrv.nl/?w=96&h=96&fit=cover&output=webp&url=' + encodeURIComponent(u)
const later = (ms, f) => new Promise((r) => setTimeout(r, ms)).then(f)

export async function logo(token) {
  const src = await onChain(token), cid = src?.match(CID)?.[1]
  const jobs = [grab(small(`https://dd.dexscreener.com/ds-data/tokens/robinhood/${token}.png?size=lg`), 9000)]
  if (cid) jobs.push(grab(small(`https://4everland.io/ipfs/${cid}`), 22_000), ...['gateway.pinata.cloud', '4everland.io', 'ipfs.orbitor.dev', 'ipfs.io'].map((g, i) => later(1500 + i * 900, () => grab(`https://${g}/ipfs/${cid}`, 20_000))))
  if (/^https?:\/\//.test(src || '')) jobs.push(grab(small(src), 15_000), ...(DIRECT.test(src) ? [grab(src, 15_000)] : [])) // unknown hosts are only ever fetched by the resizer
  return Promise.any(jobs).catch(() => null)
}
export default async function handler(req, res) {
  const token = new URL(req.url, 'http://x').searchParams.get('token')?.toLowerCase()
  if (!/^0x[0-9a-f]{40}$/.test(token || '')) { res.statusCode = 400; return res.end('token must be an address') }
  const img = await logo(token).catch(() => null)
  res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('content-security-policy', "default-src 'none'; sandbox")
  if (!img) { res.statusCode = 404; res.setHeader('cache-control', 'public, max-age=60, s-maxage=600'); return res.end('no logo') }
  res.setHeader('content-type', img.type); res.setHeader('cache-control', 'public, max-age=604800, s-maxage=31536000, stale-while-revalidate=31536000'); res.end(img.body)
}
