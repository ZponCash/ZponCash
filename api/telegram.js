// The Telegram bot. It answers inside the webhook reply, so this server never holds the bot token.
// It also never holds a wallet: it finds the price and hands over a link, and the person's own wallet signs.
import { createHash, timingSafeEqual } from 'node:crypto'
import { isAddress, getAddress, parseUnits, formatUnits, createPublicClient, http, fallback } from 'viem'
import { quotes, erc20, ETH, USDG, WETH } from '../src/trade.js'
import { payLink, share } from '../src/links.js'
export const config = { maxDuration: 30 }
const SITE = process.env.SITE_URL || 'https://zpon.cash', SCAN = 'https://robinhoodchain.blockscout.com'
const json = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(`${new URL(u).host} answered ${r.status}`); return r.json() }
const client = createPublicClient({ transport: fallback(['https://rpc.mainnet.chain.robinhood.com', 'https://robinhood.drpc.org'].map((u) => http(u, { timeout: 6000, retryCount: 0 }))) })
class Tell extends Error {} // a message meant for the person
const h = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const num = (n, d = 6) => n.toLocaleString('en-US', n >= 1 ? { maximumFractionDigits: Math.min(d, 4) } : { maximumSignificantDigits: 5, maximumFractionDigits: 18 })
const usd = (n) => '$' + n.toLocaleString('en-US', n >= 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumSignificantDigits: 4, maximumFractionDigits: 18 })

const BASE = [{ address: ETH, symbol: 'ETH', name: 'Ether', decimals: 18 }, { address: USDG, symbol: 'USDG', name: 'Global Dollar', decimals: 6 }, { address: '0x39dBED3a2bd333467115dE45665cC57F813C4571', symbol: 'PONS', name: 'Pons', decimals: 18 }, { address: '0x2310923C6D4a4e688D18210C81455992B32C3288', symbol: 'ZPON', name: 'Zpon Cash', decimals: 18 }]
let book, bookAt = 0
/** Symbols only match the official Pons list, so a look-alike token has to be asked for by address. */
async function assets() {
  if (book && Date.now() - bookAt < 36e5) return book
  const { quote_assets } = await json('https://launchapi.ponsfamily.com/v1/quote-assets'), have = new Set(BASE.map((a) => a.address.toLowerCase()))
  book = [...BASE, ...quote_assets.filter((q) => q.pair_token !== 'ETH' && !have.has(q.pair_token.toLowerCase())).map((q) => ({ address: getAddress(q.pair_token), symbol: q.symbol, name: q.name.replace(/ • Rob.*$/, '').replace(/ Class A Common Stock$/, ''), stock: / • Rob/.test(q.name), decimals: q.decimals }))]; bookAt = Date.now(); return book
}
async function find(text) {
  const t = (text || '').replace(/^\$/, ''), all = await assets(); if (!t) throw new Tell('Which one? Try /price NVDA.')
  if (isAddress(t, { strict: false })) {
    const known = all.find((a) => a.address.toLowerCase() === t.toLowerCase()); if (known) return known
    const address = getAddress(t.toLowerCase()), f = (functionName) => client.readContract({ address, abi: erc20, functionName })
    try { const [symbol, name, decimals] = await Promise.all([f('symbol'), f('name'), f('decimals')]); return { address, symbol: symbol.slice(0, 20), name: name.slice(0, 40), decimals, unlisted: true } } catch { throw new Tell('There is no token at that address on Robinhood Chain.') }
  }
  const a = all.find((x) => x.symbol.toLowerCase() === t.toLowerCase()); if (!a) throw new Tell(`I do not know ${h(t.slice(0, 20))}. Use a listed symbol such as NVDA or PONS, or paste a token address.`); return a
}
const amountOf = (t, a) => { const s = (t || '').replace(',', '.'); if (!/^\d{1,12}(\.\d+)?$/.test(s) || (s.split('.')[1] || '').length > a.decimals) throw new Tell('Add an amount, like 0.01.'); const v = parseUnits(s, a.decimals); if (v <= 0n) throw new Tell('The amount has to be above zero.'); return v }
const link = (text, url) => [{ text, url }]
const signIn = (q) => [link('Review and sign', `${SITE}/terminal?${q}`), link('Open in MetaMask', `https://link.metamask.io/dapp/${new URL(SITE).host}/terminal?${q}`)]
const key = (a) => a.unlisted ? a.address : a.symbol

async function price([s]) {
  const a = await find(s); if (a.symbol === 'USDG') return { text: 'USDG is a dollar token, so it stays close to $1.00.' }
  const id = a.address === ETH ? WETH : a.address, p = (await json(`https://api.dexscreener.com/tokens/v1/robinhood/${id}`)).filter((x) => x.baseToken.address.toLowerCase() === id.toLowerCase()).sort((x, y) => (y.volume?.h24 || 0) - (x.volume?.h24 || 0))[0]
  if (!p) throw new Tell(`${h(a.symbol)} has no active pool right now.`); const c = p.priceChange?.h24
  return { text: `<b>${h(a.symbol)}</b>  ${usd(+p.priceUsd)}\n${h(a.name)}\n\n24 hours: ${c == null ? 'unknown' : (c >= 0 ? '+' : '') + c + '%'}\nVolume: ${usd(p.volume?.h24 || 0)}\nLiquidity: ${usd(p.liquidity?.usd || 0)}${a.unlisted ? '\n\nThis token is not on the official list. Anyone can use any name.' : ''}`, keys: [link('Open the chart', `${SITE}/terminal?t=${key(a)}`)] }
}
async function trade(side, [s, n, with_]) {
  const a = await find(s), pay = /^usdg$/i.test(with_ || '') ? BASE[1] : BASE[0]; if (with_ && !/^(eth|usdg)$/i.test(with_)) throw new Tell(`You can ${side === 'buy' ? 'pay with' : 'be paid in'} ETH or USDG.`)
  if (a.symbol === 'USDG' || a.address === pay.address) throw new Tell('Pick a token other than the one you are paying with.')
  const [i, o] = side === 'buy' ? [pay, a] : [a, pay], v = amountOf(n, i)
  const q = (await quotes({ from: i.address, to: o.address, amount: v, slippageBps: 100 }).catch(() => { throw new Tell('No route for that amount right now. Try a smaller one, or again in a minute.') }))[0]
  const cost = q.inUsd ? (q.outUsd / q.inUsd - 1) * 100 : 0, u = (x, t) => num(+formatUnits(x, t.decimals))
  return { text: `<b>${side === 'buy' ? 'Buy' : 'Sell'} ${h(a.symbol)}</b>\n\n${side === 'buy' ? 'You pay' : 'You sell'}: ${u(v, i)} ${h(i.symbol)}${q.inUsd ? ` (${usd(q.inUsd)})` : ''}\nYou get about: ${u(q.out, o)} ${h(o.symbol)}\nAt least: ${u(q.minOut, o)} ${h(o.symbol)}\nPrice impact and fees: ${cost > -.01 ? 'under 0.01%' : cost.toFixed(2) + '%'}\nRoute: ${h(q.via)}\n\nNothing is ${side === 'buy' ? 'bought' : 'sold'} yet. Open the link, check the fresh price and sign in your own wallet.${cost < -3 ? '\n\n<b>This trade loses a lot to price impact.</b> Try a smaller amount.' : ''}${a.stock ? '\n\nStock tokens are not for US persons.' : ''}${a.unlisted ? '\n\nThis token is not on the official list. Some tokens cannot be sold again.' : ''}`,
    keys: signIn(new URLSearchParams({ t: key(a), side, amt: formatUnits(v, i.decimals), pay: pay.symbol })) }
}
function ask(wei, to, memo, title) {
  let url; try { url = payLink(`${SITE}/app`, { to: to || '', wei, memo }) } catch { throw new Tell(`Add your zpon.cash address. It starts with st:eth:0x. If you do not have one, make it in the app first: ${SITE}/app#receive`) }
  return { text: `<b>${title}</b>${memo ? '\n' + h(memo.slice(0, 80)) : ''}\n\nWhoever pays lands on a new address, so the chain does not show it is you. Forward this message to them.`, keys: [link(`Pay ${formatUnits(wei, 18)} ETH`, url)] }
}
async function tx([t]) {
  if (!/^0x[0-9a-f]{64}$/i.test(t || '')) throw new Tell('Paste a transaction hash. It is 0x and 64 characters.')
  const r = await client.getTransactionReceipt({ hash: t }).catch((e) => { if (e.name === 'TransactionReceiptNotFoundError') throw new Tell('The chain has no such transaction yet. If you just sent it, try again in a few seconds.'); throw e })
  return { text: r.status === 'success' ? `<b>Confirmed</b> in block ${r.blockNumber}.` : '<b>Failed.</b> The chain rejected it, and only gas was spent.', keys: [link('See it on the explorer', `${SCAN}/tx/${t}`)] }
}
export const COMMANDS = [['price', 'Price of a stock token or coin: /price NVDA'], ['buy', 'Quote a buy: /buy NVDA 0.01 or /buy NVDA 25 USDG'], ['sell', 'Quote a sell: /sell NVDA 0.5'], ['request', 'Ask to be paid privately: /request 0.03 st:eth:0x… Dinner'], ['split', 'Split a bill: /split 0.09 3 st:eth:0x… Dinner'], ['tx', 'Check a transaction: /tx 0x…'], ['app', 'Open zpon.cash'], ['help', 'What this bot can do']]
const help = () => ({ text: `<b>zpon.cash</b>\nPrivate payments and trading on Robinhood Chain.\n\n${COMMANDS.slice(0, 6).map(([c, d]) => `/${c}  ${h(d)}`).join('\n')}\n\nThis bot has no wallet and cannot move money. You sign everything yourself. Nobody from zpon.cash will ask for a private key, so never paste one here.`, keys: [link('Open the app', `${SITE}/app`), link('Open the terminal', `${SITE}/terminal`)] })

/** One message in, one reply out, or null when the message is not for the bot. */
export async function answer(text, isPrivate) {
  const t = text.trim(); if (isPrivate && /(^|\s)(0x)?[0-9a-f]{64}(\s|$)/i.test(t) && !/^\/tx(@\w+)?\s/i.test(t)) return { text: 'That may be a private key. If it is, delete the message and move the money to a new wallet now. To check a transaction, use /tx before the hash.' }
  const m = /^\/([a-z]+)(?:@(\w+))?(?:\s+([\s\S]*))?$/i.exec(t); if (!m) return isPrivate ? help() : null
  const a = (m[3] || '').split(/\s+/).filter(Boolean)
  try {
    switch (m[1].toLowerCase()) {
      case 'start': case 'help': return help()
      case 'app': return { text: 'Pick a place to start.', keys: [link('Open the app', `${SITE}/app`), link('Open the terminal', `${SITE}/terminal`)] }
      case 'price': return await price(a)
      case 'buy': case 'sell': return await trade(m[1].toLowerCase(), a)
      case 'request': { const w = amountOf(a[0], BASE[0]); return ask(w, a[1], a.slice(2).join(' '), `${formatUnits(w, 18)} ETH, please`) }
      case 'split': { const w = amountOf(a[0], BASE[0]), n = Number(a[1]); if (!(Number.isInteger(n) && n >= 2 && n <= 100)) throw new Tell('Say how many people share it, from 2 to 100: /split 0.09 3 st:eth:0x…'); const s = share(w, n); return ask(s, a[2], a.slice(3).join(' '), `${formatUnits(s, 18)} ETH each`) }
      case 'tx': return await tx(a)
      default: return isPrivate ? { text: 'I do not know that command. /help lists what I can do.' } : null
    }
  } catch (e) { if (!(e instanceof Tell)) console.error('telegram', m[1], e.message); return { text: e instanceof Tell ? e.message : 'A price or chain service did not answer. Try again in a minute.' } }
}
const same = (a, b) => { const d = (x) => createHash('sha256').update(String(x)).digest(); return timingSafeEqual(d(a), d(b)) }
export default async function handler(req, res) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET, end = (code, body) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store'); res.end(body ? JSON.stringify(body) : '{}') }
  if (req.method !== 'POST') return end(405); if (!secret) return end(503); if (!same(req.headers['x-telegram-bot-api-secret-token'] || '', secret)) return end(401)
  let u; try { u = req.body; if (typeof u === 'string') u = JSON.parse(u) } catch { return end(200) }
  const m = u?.message; if (typeof m?.text !== 'string' || !m.chat?.id || m.from?.is_bot) return end(200)
  const r = await answer(m.text.slice(0, 1000), m.chat.type === 'private'); if (!r) return end(200)
  end(200, { method: 'sendMessage', chat_id: m.chat.id, text: r.text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(m.chat.type !== 'private' && { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }), ...(m.message_thread_id && m.is_topic_message && { message_thread_id: m.message_thread_id }), ...(r.keys && { reply_markup: { inline_keyboard: r.keys } }) })
}
