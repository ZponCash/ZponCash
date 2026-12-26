// Data access. Prices and pools: GeckoTerminal. Chain reads: public RPCs. Launches: Pons Launch API.
import { createPublicClient, http, parseAbiItem } from 'viem'
import { ANNOUNCER, claimed, paidIn } from './stealth.js'

export const PONS_POOL = '0x10cc6bd38112cac182db90b6a71d8bb5939526ba'
const GECKO = 'https://api.geckoterminal.com/api/v2/networks/robinhood'
const OFFICIAL = 'https://rpc.mainnet.chain.robinhood.com', FALLBACK = 'https://robinhood.drpc.org'
export const chain = { id: 4663, name: 'Robinhood Chain', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [OFFICIAL] } }, contracts: { multicall3: { address: '0xcA11bde05977b3631167028862bE2a173976CA11' } }, blockExplorers: { default: { name: 'Blockscout', url: 'https://robinhoodchain.blockscout.com' } } }
const client = (url, timeout) => createPublicClient({ chain, transport: http(url, { timeout, retryCount: 0 }) })

// Some internet providers block the official RPC, so fall back to dRPC.
let rpcP
export const rpc = () => rpcP ??= (async () => {
  // direct first, then through this site's /rpc rewrite, then a public RPC with narrow log ranges
  const urls = [OFFICIAL, ...(typeof location === 'undefined' ? [] : [location.origin + '/rpc'])]
  for (const url of urls) try { if (await client(url, 3500).getChainId() === 4663) return { c: client(url, 25000), official: true } } catch { /* try the next one */ }
  return { c: client(FALLBACK, 9000), official: false }
})()

// The free tier allows few calls a minute, so answers are kept across reloads
// and an older answer is used when a fresh one is refused.
/** Fetch JSON from a market API. If it is slow or blocked, also ask through this site's own rewrite and take the first answer. */
export async function market(base, own, path, wait = 2500) {
  const stop = new AbortController(), get = async (u) => { const r = await fetch(u, { signal: AbortSignal.any([stop.signal, AbortSignal.timeout(12_000)]) }); if (!r.ok) throw new Error(`The price service answered ${r.status}.`); return r.json() }
  const first = get(base + path); if (typeof location === 'undefined') return first
  let t; const slow = new Promise((ok) => { t = setTimeout(ok, wait); first.catch(ok) }), second = slow.then(() => get(own + path))
  try { return await Promise.any([first, second]) } catch (e) { throw e.errors[1] } finally { clearTimeout(t); stop.abort() }
}
const mem = new Map(), KEY = 'ns-market:'
const recall = (path) => mem.get(path) ?? (() => { try { return JSON.parse(localStorage.getItem(KEY + path)) } catch { return null } })()
async function gecko(path, ttl = 55_000) {
  const hit = recall(path)
  if (hit && Date.now() - hit.t < ttl) return hit.v
  try {
    const e = { t: Date.now(), v: await market(GECKO, '/gecko', path) }; mem.set(path, e)
    if (path.startsWith('/dexes') || path.includes(PONS_POOL + '/ohlcv/minute?aggregate=15&limit=96')) try { localStorage.setItem(KEY + path, JSON.stringify(e)) } catch { /* storage full or off */ }
    return e.v
  } catch (x) {
    if (hit && Date.now() - hit.t < 36e5) return hit.v
    // a rate-limited reply has no CORS headers, so it arrives as a TypeError
    throw x instanceof TypeError ? new Error('GeckoTerminal is not answering, probably because of its rate limit. Wait a minute.') : x
  }
}
export const candles = (pool = PONS_POOL) => candlesOf(pool, 'minute', 15, 96)
export async function tradesOf(pool, token) {
  const j = await gecko(`/pools/${pool}/trades`, 25_000), t = token.toLowerCase()
  return j.data.map(({ attributes: a }) => { const buy = a.to_token_address.toLowerCase() === t; return { buy, at: Date.parse(a.block_timestamp), price: +(buy ? a.price_to_in_usd : a.price_from_in_usd), size: +(buy ? a.to_token_amount : a.from_token_amount), usd: +a.volume_in_usd, who: a.tx_from_address, tx: a.tx_hash } })
}
export async function candlesOf(pool, unit, n, limit) {
  const j = await gecko(`/pools/${pool}/ohlcv/${unit}?aggregate=${n}&limit=${limit}`)
  return j.data.attributes.ohlcv_list.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })).sort((a, b) => a.t - b.t)
}
const DEXES = [['pons-v3', 'v3'], ['pons-v2-dex', 'v2'], ['pons-dot-family', 'v1']]
export async function directory() {
  const res = await Promise.allSettled(DEXES.map(([d]) => gecko(`/dexes/${d}/pools?page=1&sort=h24_tx_count_desc`)))
  if (res.every((r) => r.status === 'rejected')) throw res[0].reason
  return res.flatMap((r, i) => r.status !== 'fulfilled' ? [] : r.value.data.map((x) => {
    const a = x.attributes, [symbol, quote = ''] = a.name.split(' / ')
    return { pool: a.address, token: x.relationships.base_token.data.id.replace('robinhood_', ''), symbol, quote: quote.replace(/\s[\d.]+%$/, ''), gen: DEXES[i][1], created: Date.parse(a.pool_created_at), fdv: +a.fdv_usd || 0, vol: +a.volume_usd.h24 || 0, tx: (a.transactions.h24.buys + a.transactions.h24.sells) || 0, change: +a.price_change_percentage.h24 || 0, price: +a.base_token_price_usd || 0 }
  })).filter((x) => x.fdv > 0 && x.created)
}

/* Pons Launch API, through this site's own /pons proxy because it sends no CORS headers */
export async function pons(path, { key, body, idempotency } = {}) {
  const r = await fetch('/pons/v1' + path, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(45_000),
    headers: { ...(key && { authorization: `Bearer ${key}` }), ...(body && { 'content-type': 'application/json' }), ...(idempotency && { 'idempotency-key': idempotency }) },
    body: body && JSON.stringify(body),
  })
  const j = await r.json().catch(() => null)
  if (!r.ok || !j) throw new Error(j?.error?.message ? `Pons: ${j.error.message}` : `The Pons Launch API answered ${r.status}.`)
  return j
}

const announcement = parseAbiItem('event Announcement(uint256 indexed schemeId, address indexed stealthAddress, address indexed caller, bytes ephemeralPubKey, bytes metadata)')
/** Payment notices. The official RPC gives the whole history, the fallback only 100 blocks a call. */
export async function announcements(onProgress) {
  const { c, official } = await rpc(), tip = await c.getBlockNumber()
  const map = (l) => ({ address: l.args.stealthAddress, ephemeralPub: l.args.ephemeralPubKey, viewTag: l.args.metadata.slice(0, 4), metadata: l.args.metadata, tx: l.transactionHash, block: l.blockNumber })
  if (official) { // the node allows 10 million blocks a call, so read the whole chain in slices
    const step = 9_900_000n, spans = [], out = []; let done = 0; for (let to = tip; to >= 0n; to -= step) spans.push([to >= step ? to - step + 1n : 0n, to])
    const work = async () => { for (let x; (x = spans.shift());) { const get = () => c.getLogs({ address: ANNOUNCER, event: announcement, args: { schemeId: 1n }, fromBlock: x[0], toBlock: x[1] }); out.push(...await get().catch(() => new Promise((r) => setTimeout(r, 900)).then(get))); onProgress?.(++done / total) } }, total = spans.length
    await Promise.all([work(), work(), work(), work()]); return { list: out.sort((p, q) => Number(q.blockNumber - p.blockNumber)).map(map), official }
  }
  // nodes behind the public RPC can trail each other, so stay just behind the head
  const safe = tip - 16n, out = [], N = 60 // about 12 minutes
  for (let i = 0; i < N; i += 6) {
    const part = await Promise.all(Array.from({ length: 6 }, (_, j) => { const to = safe - BigInt((i + j) * 100); return c.getLogs({ address: ANNOUNCER, event: announcement, args: { schemeId: 1n }, fromBlock: to - 99n, toBlock: to }) }))
    out.push(...part.flat().map(map)); onProgress?.((i + 6) / N)
  }
  return { list: out, official }
}
export const balanceOf = async (address) => (await rpc()).c.getBalance({ address })

/** What a payment really moved, when, and what is still there. */
export async function inspect(a) {
  const { c } = await rpc(), [tx, block, left] = await Promise.all([c.getTransaction({ hash: a.tx }), c.getBlock({ blockNumber: a.block }), c.getBalance({ address: a.address })]), wei = paidIn(tx, a.address)
  return { ...a, from: tx.from, wei: wei ?? claimed(a.metadata), sure: wei != null, at: Number(block.timestamp) * 1000, left }
}
