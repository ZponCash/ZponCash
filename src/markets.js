// Market data for the terminal: stock tokens, crypto and Pons tokens on Robinhood Chain.
import { parseAbi, parseAbiItem, isAddress, getAddress } from 'viem'
import { pons, rpc, market, directory, candlesOf, tradesOf } from './pons.js'
import { ETH, USDG, WETH, erc20 } from './trade.js'
const DEX = 'https://api.dexscreener.com', low = (s) => s.toLowerCase()
export const book = new Map() // lower-case address -> asset
export const PONS = '0x39dBED3a2bd333467115dE45665cC57F813C4571', CBBTC = '0xcec185eb182c47d1ba1efc84e6959e18cd620be4'
const put = (a) => { const k = low(a.address), old = book.get(k); const n = Object.assign(old || { price: 0, change: null, vol: 0, liq: 0, cap: 0, pool: null, decimals: 18 }, a); book.set(k, n); return n }
put({ address: ETH, symbol: 'ETH', name: 'Ether', kind: 'crypto' }); put({ address: USDG, symbol: 'USDG', name: 'Global Dollar', kind: 'cash', decimals: 6, price: 1 })
put({ address: PONS, symbol: 'PONS', name: 'Pons', kind: 'crypto' }); put({ address: CBBTC, symbol: 'cbBTC', name: 'Coinbase Wrapped BTC', kind: 'crypto', decimals: 8 })
export const list = (kind) => [...book.values()].filter((a) => a.kind === kind)
export const find = (q) => { const s = low(q); return book.get(s) || [...book.values()].filter((a) => low(a.symbol) === s).sort((a, b) => ({ stock: 0, crypto: 1, cash: 1 }[a.kind] ?? 2) - ({ stock: 0, crypto: 1, cash: 1 }[b.kind] ?? 2) || b.liq - a.liq)[0] }

const dex = (path) => market(DEX, '/dex', path)
const fold = (p, a) => Object.assign(a, { price: +p.priceUsd || a.price, change: p.priceChange?.h24 ?? null, vol: p.volume?.h24 || 0, liq: p.liquidity?.usd || 0, cap: p.marketCap || p.fdv || 0, pool: p.pairAddress, quote: p.quoteToken.symbol, seen: Date.now() })

/** The official stock token list comes from Pons, so look-alike tokens cannot slip in. */
export async function loadList() {
  const { quote_assets } = await pons('/quote-assets')
  for (const q of quote_assets) if (q.pair_token !== 'ETH' && !book.has(low(q.pair_token))) put({ address: getAddress(q.pair_token), symbol: q.symbol, name: q.name.replace(/ • Rob.*$/, '').replace(/ Class A Common Stock$/, ''), kind: / • Rob/.test(q.name) ? 'stock' : 'crypto', decimals: q.decimals })
}
export async function refreshPrices() {
  const all = [...book.values()].filter((a) => a.kind === 'stock' || a.kind === 'crypto' || a.held), ad = all.map((a) => a.address === ETH ? WETH : a.address), jobs = []
  for (let i = 0; i < ad.length; i += 30) jobs.push(dex('/tokens/v1/robinhood/' + ad.slice(i, i + 30).join(',')))
  const res = await Promise.allSettled(jobs); if (res.every((r) => r.status === 'rejected')) throw res[0].reason
  const best = new Map(); for (const p of res.flatMap((r) => r.value || [])) { let k = low(p.baseToken.address); if (k === low(WETH)) k = ETH; if (!book.has(k)) continue; const o = best.get(k); if (!o || (p.volume?.h24 || 0) > (o.volume?.h24 || 0)) best.set(k, p) }
  for (const [k, p] of best) { const a = book.get(k), keep = a.main; fold(p, a); if (keep) a.pool = keep }
}
export async function loadPons() { for (const x of await directory()) if (!book.has(low(x.token))) put({ address: getAddress(x.token), symbol: x.symbol, name: `Pons ${x.gen} token`, kind: 'pons', price: x.price, change: x.change, vol: x.vol, cap: x.fdv, pool: x.pool, created: x.created }) }
/** Pick the busiest pool for one asset. */
export async function detail(a) {
  const ps = (await dex('/token-pairs/v1/robinhood/' + (a.address === ETH ? WETH : a.address))).filter((p) => low(p.baseToken.address) === low(a.address === ETH ? WETH : a.address) && ['WETH', 'ETH', 'USDG'].includes(p.quoteToken.symbol)).sort((x, y) => (y.volume?.h24 || 0) - (x.volume?.h24 || 0))
  if (ps[0]) { fold(ps[0], a); a.main = ps[0].pairAddress; a.quoteAt = ps[0].quoteToken.address; a.allLiq = ps.reduce((n, p) => n + (p.liquidity?.usd || 0), 0); a.allVol = ps.reduce((n, p) => n + (p.volume?.h24 || 0), 0); a.pools = ps.length }
  return a
}
export async function byAddress(text) {
  if (!isAddress(text, { strict: false })) return null; const k = low(text); if (book.has(k)) return book.get(k)
  const { c } = await rpc(), address = getAddress(k), f = (functionName) => c.readContract({ address, abi: erc20, functionName })
  let symbol, name, decimals; try { [symbol, name, decimals] = await Promise.all([f('symbol'), f('name'), f('decimals')]) } catch { throw new Error('There is no token at that address on Robinhood Chain.') }
  return put({ address, symbol, name, decimals, kind: 'other' })
}
const shares = parseAbi(['function uiMultiplier() view returns (uint256)'])
export async function multiplier(a) { if (a.kind !== 'stock' || a.mult) return a.mult; const { c } = await rpc(); a.mult = Number(await c.readContract({ address: a.address, abi: shares, functionName: 'uiMultiplier' })) / 1e18; return a.mult }
export async function balances(user) {
  const { c } = await rpc(), L = [...book.values()].filter((a) => a.address !== ETH), [eth, res] = await Promise.all([c.getBalance({ address: user }), c.multicall({ contracts: L.map((a) => ({ address: a.address, abi: erc20, functionName: 'balanceOf', args: [user] })) })])
  if (res.every((r) => r.status === 'failure')) throw new Error('Balances could not be read from the chain.')
  book.get(ETH).bal = eth; res.forEach((r, i) => L[i].bal = r.status === 'success' ? r.result : 0n)
}
const launched = parseAbiItem('event TokenLaunchedInstant(address indexed token, address indexed deployer, address indexed pairToken, uint256 launchConfigId, uint256 positionId, int24 startTick)')
const FACTORY = '0x134216dE473810945cD63d6c874e7a5c42E64ced', feed = { from: null, list: [] }
/** New Pons launches straight from the factory's events. */
let reading = null // one read at a time, so two callers cannot add the same launch twice
export const launches = () => reading ??= readLaunches().finally(() => reading = null)
async function readLaunches() {
  const { c, official } = await rpc(), tip = await c.getBlockNumber({ cacheTime: 0 }) - 16n, from = feed.from ?? tip - (official ? 700_000n : 99n), start = !official && tip - from > 99n ? tip - 99n : from
  // overlap each poll and drop repeats: nodes behind the public RPC can trail each other
  const have = new Set(feed.list.map((x) => x.token)), logs = (await c.getLogs({ address: FACTORY, event: launched, fromBlock: start, toBlock: tip })).filter((l) => !have.has(l.args.token)); feed.from = tip - 80n
  const fresh = logs.slice(-40); if (fresh.length) {
    const meta = await c.multicall({ contracts: fresh.flatMap((l) => ['symbol', 'name'].map((functionName) => ({ address: l.args.token, abi: erc20, functionName }))) })
    fresh.forEach((l, i) => { const secs = Number(tip - l.blockNumber) / 8.06; feed.list.unshift({ token: l.args.token, deployer: l.args.deployer, tx: l.transactionHash, at: Date.now() - secs * 1000, symbol: meta[i * 2].result || '?', name: meta[i * 2 + 1].result || '', pair: book.get(low(l.args.pairToken))?.symbol || 'token' }) })
    feed.list.sort((a, b) => b.at - a.at); feed.list.length = Math.min(60, feed.list.length)
  }
  feed.list.limited = !official; return feed.list
}
export const FRAMES = { '5m': ['minute', 5, 300], '15m': ['minute', 15, 900], '1h': ['hour', 1, 3600], '4h': ['hour', 4, 14400], '1d': ['day', 1, 86400] }
export const bars = (a, f) => candlesOf(a.pool, FRAMES[f][0], FRAMES[f][1], 300)
const V3 = parseAbiItem('event Swap(address indexed sender, address indexed recipient, int256 amount0, int256 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick)')
const V4 = parseAbiItem('event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)')
const MANAGER = '0x8366a39CC670B4001A1121B8F6A443A643e40951'
/** Recent swaps read from the pool's own events. */
export async function swapsOf(a) {
  const { c, official } = await rpc(); if (!official || !a.main || !a.quoteAt) return null
  const v4 = a.main.length === 66, me = low(a.address === ETH ? WETH : a.address), q = low(a.quoteAt), qa = book.get(q === low(WETH) ? ETH : q); if (!qa?.price) return null
  const zero = me < q, sign = v4 ? 1 : -1, tip = await c.getBlock(); let logs = [], from
  for (const span of [20_000n, 3_000_000n]) { from = tip.number > span ? tip.number - span : 1n; logs = await c.getLogs({ address: v4 ? MANAGER : a.main, event: v4 ? V4 : V3, args: v4 ? { id: a.main } : undefined, fromBlock: from, toBlock: 'latest' }); if (logs.length >= 40) break }
  if (!logs.length) return null
  const old = await c.getBlock({ blockNumber: from }), rate = Number(tip.timestamp - old.timestamp) / Number(tip.number - from)
  return logs.slice(-80).reverse().map((l) => { const mine = sign * Number(zero ? l.args.amount0 : l.args.amount1) / 10 ** a.decimals, paid = Math.abs(Number(zero ? l.args.amount1 : l.args.amount0)) / 10 ** qa.decimals, size = Math.abs(mine); return { buy: mine > 0, at: (Number(tip.timestamp) - Number(tip.number - l.blockNumber) * rate) * 1000, price: size ? paid * qa.price / size : 0, size, usd: paid * qa.price, tx: l.transactionHash } }).filter((r) => r.size > 0)
}
export const tape = async (a) => await swapsOf(a).catch(() => null) || tradesOf(a.pool, a.address === ETH ? WETH : a.address)

/* US regular session, 9:30 to 16:00 New York. Full-day closures through 2027. */
const OFF = new Set(['2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'])
const ny = (d) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value])); return { open: !/Sat|Sun/.test(p.weekday) && !OFF.has(`${p.year}-${p.month}-${p.day}`), min: +p.hour * 60 + +p.minute } }
export function session(now = new Date()) {
  const live = (d) => { const n = ny(d); return n.open && n.min >= 570 && n.min < 960 }, open = live(now); let t = Math.ceil(now / 6e4) * 6e4, i = 0
  while (live(new Date(t)) === open && i++ < 14000) t += 6e4 * (i > 400 ? 1 : 1)
  const m = Math.round((t - now) / 6e4), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60); return { open, left: d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m` }
}
