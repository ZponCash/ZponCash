import { parseUnits, formatUnits } from 'viem'
import { book, list, find, loadList, refreshPrices, loadPons, detail, byAddress, multiplier, balances, launches, bars, tape, FRAMES, session } from './markets.js'
import './zpon.js'
import { quotes, approveData, erc20, ETH, USDG } from './trade.js'
import { TermChart, fmtPrice, fmtUsd } from './termchart.js'
import { wallet, onWallet, openWallet, walletButton, sendTx, ensureChain, declined } from './wallet.js'
import { rpc, chain } from './pons.js'
import { $, $$, el, toast, copy, short } from './ui.js'
import { badge } from './logos.js'

const S = { a: null, frame: '15m', view: 'chart', kind: 'stock', sort: 'vol', dir: -1, low: 'tape', orders: [], side: 'buy', pay: ETH, amt: '', slip: 100, qs: null, pick: 0, busy: false, armed: false, held: 'idle' }
const pct = (v) => v == null ? '…' : `${v > 0 ? '+' : ''}${v.toFixed(2)}%`, tone = (v) => v > 0 ? 'up' : v < 0 ? 'dn' : '', ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? `${s | 0}s` : s < 3600 ? `${s / 60 | 0}m` : s < 86400 ? `${s / 3600 | 0}h` : `${s / 86400 | 0}d` }
const num = (v, d = 6) => v === 0 ? '0' : Math.abs(v) < 1e-6 ? v.toExponential(2) : v.toLocaleString('en-US', { maximumFractionDigits: v > 1000 ? 2 : d })
const cash = (v) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const units = (a) => a.bal == null ? null : +formatUnits(a.bal, a.decimals), say = (e) => e.name === 'TimeoutError' ? 'That took too long. Try again.' : e instanceof TypeError ? 'The connection failed. Try again.' : e.shortMessage || e.message
const link = (tx, t) => el('a', { href: `${chain.blockExplorers.default.url}/tx/${tx}`, target: '_blank', rel: 'noreferrer' }, t)

/* ---------- markets list ---------- */
const rowOf = new Map()
function markets() {
  const L = list(S.kind).sort((x, y) => S.sort === 'symbol' ? S.dir * x.symbol.localeCompare(y.symbol) : S.dir * ((x[S.sort] ?? -1e9) - (y[S.sort] ?? -1e9))), box = $('#mrows'), keep = box.scrollTop; rowOf.clear()
  box.replaceChildren(...L.map((a) => { const b = el('button', { class: 'm', 'aria-current': S.a === a, onclick: () => select(a) }, el('div', { class: 'wl' }, badge(a), el('div', {}, el('b', {}, a.symbol), el('small', {}, a.name))), el('span', { class: a.moved }, a.price ? fmtPrice(a.price) : '…'), el('span', { class: tone(a.change) }, pct(a.change)), el('span', {}, a.vol ? fmtUsd(a.vol) : '…')); a.moved = ''; rowOf.set(a, b); return el('li', {}, b) })); box.scrollTop = keep
  $('#mmsg').hidden = L.length > 0
}
$('#mrows').addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = $$('.m'), i = b.indexOf(document.activeElement); b[Math.max(0, Math.min(b.length - 1, i + d))]?.focus() })
$('#kinds').addEventListener('click', (e) => { const k = e.target.dataset.k; if (k) setKind(k) })
function setKind(k) { S.kind = k; $$('#kinds button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === k)); if (k === 'pons' && !list('pons').length) { $('#mmsg').hidden = false; $('#mmsg').textContent = 'Loading Pons tokens…'; loadPons().then(markets, (x) => $('#mmsg').textContent = say(x)) } markets() }
$('.mhead').addEventListener('click', (e) => { const k = e.target.dataset.s; if (!k) return; S.dir = S.sort === k ? -S.dir : k === 'symbol' ? 1 : -1; S.sort = k; $$('.mhead button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.s === k)); markets() })

/* ---------- quote strip and chart ---------- */
const chart = new TermChart($('#chart'), (d) => $('#ohlc').replaceChildren(...[['O', d.o], ['H', d.h], ['L', d.l], ['C', d.c]].flatMap(([k, v]) => [k + ' ', el('b', {}, fmtPrice(v)), '  ']), 'Vol ', el('b', {}, fmtUsd(d.v))))
$('#frames').append(...Object.keys(FRAMES).map((f) => el('button', { 'data-f': f, 'aria-pressed': f === S.frame, onclick: () => setFrame(f) }, f)))
function setFrame(f) { S.frame = f; $$('#frames button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === f)); setView('chart'); loadBars(true) }
function setView(v) { S.view = v; $$('#views button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v)); $('#heat').hidden = v !== 'heat'; $('#chart').hidden = v === 'heat'; $('#ohlc').hidden = $('#frames').hidden = $('#over').hidden = v === 'heat'; if (v === 'heat') { $('#cmsg').hidden = true; heat() } else { chart.dirty = true; if (!chart.data.length) loadBars(true) } }
$('#views').addEventListener('click', (e) => e.target.dataset.v && setView(e.target.dataset.v))
$('#over').addEventListener('click', (e) => { const o = e.target.dataset.o; if (!o) return; chart[o] = !chart[o]; chart.dirty = true; e.target.setAttribute('aria-pressed', chart[o]) })
function strip() {
  const a = S.a; if (!a) return; $('#sym').textContent = a.symbol; if (S.logo !== a) { S.logo = a; $('#qlogo').replaceChildren(badge(a, 'big')) } $('#qname').textContent = a.name; $('#px').textContent = a.price ? '$' + fmtPrice(a.price) : a.known ? 'No price' : 'Loading…'; const c = $('#chg'); c.textContent = pct(a.change); c.className = tone(a.change)
  const rows = [['Volume 24h', a.allVol || a.vol ? fmtUsd(a.allVol || a.vol) : '…'], ['Liquidity', a.allLiq || a.liq ? fmtUsd(a.allLiq || a.liq) : '…'], ['Value on chain', a.cap ? fmtUsd(a.cap) : '…']]; if (a.mult) rows.push(['Shares per token', a.mult.toFixed(4)]); if (a.pools) rows.push(['Pools', a.pools])
  $('#qstats').replaceChildren(...rows.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, String(v))))); document.title = `${a.symbol} ${a.price ? '$' + fmtPrice(a.price) : ''} | zpon.cash terminal`
}
// `known` means the pool lookup really answered, so a dropped connection is never shown as "no pool"
async function learn(a) { await detail(a); a.known = true; if (S.a === a) { strip(); if (S.low === 'tape') loadTape() } }
async function loadBars(reset) {
  const a = S.a, f = S.frame, m = $('#cmsg'); if (reset) { chart.data = []; chart.dirty = true; if (S.view === 'chart') { m.hidden = false; m.textContent = 'Loading chart…' } }
  try { if (!a.known) await learn(a); if (a !== S.a || f !== S.frame) return; if (!a.pool) throw new Error('No active pool, so there is no chart for this token.'); const d = await bars(a, f); if (a !== S.a || f !== S.frame) return; if (!d.length) throw new Error('No trades in this window yet.'); chart.day = f === '1d'; chart.wide = f === '4h' || f === '1h'; chart.set(d, reset); m.hidden = true }
  catch (e) { if (a !== S.a || f !== S.frame || chart.data.length || S.view !== 'chart') return; m.hidden = false; m.replaceChildren(say(e), el('button', { onclick: () => loadBars(true) }, 'Try again')); clearTimeout(S.retry); if (a.pool || !a.known) S.retry = setTimeout(() => S.a === a && !chart.data.length && loadBars(), a.known ? 15_000 : 5000) }
}
function heat() { // squarified treemap: size is 24h volume, color is 24h change
  const box = $('#heat'), W = box.clientWidth, H = box.clientHeight, L = list('stock').filter((a) => a.vol > 0 && a.price).sort((a, b) => b.vol - a.vol).slice(0, 60); if (!W || !L.length) return
  const V = L.map((a) => Math.pow(a.vol, .55)), T = V.reduce((x, y) => x + y, 0), A = V.map((v) => v / T * W * H), out = []; let x = 0, y = 0, w = W, h = H, i = 0
  while (i < A.length) { const s = Math.min(w, h); let row = [], sum = 0, best = Infinity; while (i + row.length < A.length) { const n = A[i + row.length], ns = sum + n, all = [...row, n], r = Math.max(...all.map((q) => Math.max(s * s * q / (ns * ns), ns * ns / (s * s * q)))); if (r > best) break; best = r; row = all; sum = ns } const th = sum / s; let p = 0; for (const q of row) { const l = q / th; out.push(w >= h ? [x, y + p, th, l] : [x + p, y, l, th]); p += l } if (w >= h) { x += th; w -= th } else { y += th; h -= th } i += row.length }
  const col = (c) => { const k = Math.min(1, Math.abs(c || 0) / 4), t = (c || 0) >= 0 ? [40, 89, 194] : [163, 75, 54], n = [58, 64, 80]; return `rgb(${n.map((v, j) => Math.round(v + (t[j] - v) * k))})` }
  box.replaceChildren(...L.map((a, j) => { const [l, t, ww, hh] = out[j]; return el('button', { style: `left:${l}px;top:${t}px;width:${Math.max(0, ww - 2)}px;height:${Math.max(0, hh - 2)}px;background:${col(a.change)}`, title: `${a.name}: ${pct(a.change)}, volume ${fmtUsd(a.vol)}`, 'aria-label': `${a.symbol} ${pct(a.change)}, volume ${fmtUsd(a.vol)}`, onclick: () => { select(a); setView('chart') } }, ww > 62 && hh > 78 && badge(a), ww > 38 && hh > 22 && a.symbol, ww > 58 && hh > 42 && el('span', {}, pct(a.change))) }))
}
new ResizeObserver(() => S.view === 'heat' && heat()).observe($('#heat'))

async function select(a, side) {
  if (!a) return; if (a.address === USDG) return toast('USDG is a dollar token. Use it to pay for other assets.')
  S.a = a; S.armed = false; if (side) S.side = side; if (a.address === S.pay) S.pay = a.address === ETH ? USDG : ETH; S.amt = side ? S.amt : ''; S.qs = null; rowOf.forEach((b, k) => b.setAttribute('aria-current', k === a)); history.replaceState(null, '', '?t=' + (a.kind === 'stock' || a.kind === 'crypto' ? a.symbol : a.address)); pane('chart', side ? 'trade' : null)
  tapeRows = null; strip(); ticket(); chart.data = []; chart.dirty = true; if (S.view === 'chart') { $('#cmsg').hidden = false; $('#cmsg').textContent = 'Loading chart…' } if (S.low === 'tape') lower()
  multiplier(a).then(() => { if (S.a === a) { strip(); est() } }, () => {}); a.known = false; await loadBars(true)
}

/* ---------- lower panel ---------- */
const table = (heads, rows) => el('table', {}, el('thead', {}, el('tr', {}, heads.map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, rows)), msg = (t, b) => el('p', { class: 'msg' }, t, b && ' ', b)
let tapeRows = null
async function loadTape() {
  const a = S.a; if (!a?.pool) { tapeRows = a?.known ? [] : null; return S.low === 'tape' && lower() }
  try { const t = await tape(a); if (S.a !== a) return; tapeRows = t } catch (e) { if (S.a !== a) return; tapeRows = tapeRows?.length ? tapeRows : { err: say(e) } } if (S.low === 'tape') lower()
}
let feed = null
function lower() {
  const box = $('#low'), t = S.low, y = box.scrollTop; let n
  if (t === 'tape') n = !tapeRows ? msg('Loading trades…') : tapeRows.err ? msg(tapeRows.err, el('button', { onclick: loadTape }, 'Try again')) : !tapeRows.length ? msg('No recent trades in this pool.') : table(['Side', 'Price', S.a.symbol, 'Value', 'Transaction', 'Age'], tapeRows.slice(0, 80).map((r) => el('tr', {}, el('td', { class: r.buy ? 'up' : 'dn' }, r.buy ? 'Buy' : 'Sell'), el('td', {}, fmtPrice(r.price)), el('td', {}, num(r.size, 4)), el('td', {}, r.usd < 1 ? '<$1' : fmtUsd(r.usd)), el('td', {}, link(r.tx, r.tx.slice(0, 6) + '…' + r.tx.slice(-4))), el('td', {}, ago(r.at)))))
  else if (t === 'hold') {
    if (!wallet.account) n = msg('Connect a wallet to see what you hold.', el('button', { onclick: openWallet }, 'Connect wallet'))
    else if (S.held === 'err') n = msg('Balances could not be read.', el('button', { onclick: hold }, 'Try again')); else if (S.held !== 'ok') n = msg('Reading balances…')
    else { const H = [...book.values()].filter((a) => a.bal > 0n).map((a) => [a, units(a), units(a) * a.price]).sort((x, y) => y[2] - x[2]); n = H.length ? el('div', {}, el('p', { class: 'total' }, 'Total ', el('b', {}, '$' + cash(H.reduce((s, h) => s + h[2], 0)))), table(['Asset', 'Amount', 'Price', 'Value', '24h', ''], H.map(([a, q, v]) => el('tr', {}, el('td', {}, el('span', { class: 'wl' }, badge(a, 'sm'), a.symbol)), el('td', {}, num(q)), el('td', {}, '$' + fmtPrice(a.price)), el('td', {}, '$' + cash(v)), el('td', { class: tone(a.change) }, a.kind === 'cash' ? '' : pct(a.change)), el('td', {}, a.kind !== 'cash' && el('button', { class: 'ln', onclick: () => select(a, 'sell') }, 'Sell')))))) : msg('This wallet holds nothing listed here on Robinhood Chain.') }
  } else if (t === 'mine') n = S.orders.length ? table(['Order', 'Got', 'Route', 'Status', 'Age'], S.orders.map((o) => el('tr', {}, el('td', {}, el('span', { class: 'wl' }, badge(o.asset, 'sm'), o.text)), el('td', {}, o.got || '…'), el('td', {}, o.via), el('td', { class: o.status === 'Filled' ? 'up' : o.status === 'Failed' ? 'dn' : '' }, link(o.tx, o.status)), el('td', {}, ago(o.at))))) : msg('Orders you place in this tab show up here. Closing the tab clears the list.')
  else n = !feed ? msg('Reading launches from the Pons factory…') : feed.err ? msg(feed.err, el('button', { onclick: loadFeed }, 'Try again')) : !feed.length ? msg(feed.limited ? 'The main Robinhood Chain server is not answering, so only launches from the last few seconds can be read. This updates on its own.' : 'No recent launches found. This updates on its own.') : table(['Token', 'Paired with', 'Launched by', 'Age', ''], feed.map((f) => el('tr', {}, el('td', {}, el('span', { class: 'wl' }, badge({ address: f.token, symbol: f.symbol, kind: 'pons' }, 'sm'), f.symbol.slice(0, 14), el('span', { style: 'color:var(--dim)' }, f.name.slice(0, 26)))), el('td', {}, f.pair), el('td', {}, link(f.tx, f.deployer.slice(0, 6) + '…' + f.deployer.slice(-4))), el('td', {}, ago(f.at)), el('td', {}, el('button', { class: 'ln', onclick: () => open(f.token) }, 'Open')))))
  box.replaceChildren(n); box.scrollTop = y
}
async function loadFeed() { try { feed = await launches() } catch (e) { feed = feed?.length ? feed : { err: say(e) } } if (S.low === 'new') lower() }
function setLow(t, focus) { S.low = t; $$('.tabs [role=tab]').forEach((b) => { const on = b.dataset.t === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus() }); $('#low').setAttribute('aria-labelledby', 'lt-' + t); $('#low').scrollTop = 0; lower(); if (t === 'tape') loadTape(); if (t === 'new') loadFeed(); if (t === 'hold') hold() }
$$('.tabs [role=tab]').forEach((b, i, all) => { b.addEventListener('click', () => setLow(b.dataset.t)); b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) setLow(all[(i + d + all.length) % all.length].dataset.t, true) }) })
async function hold() { if (!wallet.account) return; if (S.held !== 'ok') S.held = 'load'; const who = wallet.account; try { await balances(who); if (who !== wallet.account) return; S.held = 'ok' } catch { S.held = S.held === 'ok' ? 'ok' : 'err' } if (S.low === 'hold') lower(); balLine(); button() }
async function open(address) { try { const a = await byAddress(address); if (wallet.account) hold(); await select(a) } catch (e) { toast(say(e)) } }

/* ---------- order ticket ---------- */
const T = {}, inA = () => S.side === 'buy' ? book.get(S.pay.toLowerCase()) : S.a, outA = () => S.side === 'buy' ? S.a : book.get(S.pay.toLowerCase())
const wei = () => { const s = S.amt.trim(); if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return 0n; const a = inA(), [i, f = ''] = s.split('.'); return parseUnits(`${i || 0}.${f.slice(0, a.decimals)}`, a.decimals) }
const eligible = () => { try { return localStorage.getItem('ns-elig') === '1' } catch { return !!S.elig } }
function ticket() {
  if (!S.a) return; const a = S.a, i = inA(); T.bal = el('span'); T.est = el('dl', { class: 'est', 'aria-live': 'polite' }); T.routes = el('div', { class: 'routes', role: 'group', 'aria-label': 'Route' }); T.note = el('p', { class: 'warn', role: 'alert', hidden: true }); T.go = el('button', { class: `go ${S.side}`, type: 'submit' })
  T.in = el('input', { inputmode: 'decimal', placeholder: '0', value: S.amt, autocomplete: 'off', 'aria-label': `Amount of ${i.symbol}`, oninput() { const c = T.in.value.replace(',', '.').replace(/[^\d.]/g, ''); if (c !== T.in.value) T.in.value = c; S.amt = c; S.armed = false; ask() } })
  const coin = el('select', { 'aria-label': S.side === 'buy' ? 'Pay with' : 'Receive', onchange() { S.pay = coin.value; S.qs = null; if (S.side === 'buy') S.amt = ''; ticket(); ask() } }, [[ETH, 'ETH'], [USDG, 'USDG']].filter(([x]) => x !== a.address).map(([v, t]) => el('option', { value: v, selected: v === S.pay }, t)))
  $('#ticket').replaceChildren(...[el('div', { class: 'bs', role: 'group', 'aria-label': 'Side' }, ['buy', 'sell'].map((d) => el('button', { type: 'button', 'data-d': d, 'aria-pressed': S.side === d, onclick() { S.side = d; S.amt = ''; S.qs = null; S.armed = false; ticket(); T.in.focus() } }, d === 'buy' ? 'Buy' : 'Sell'))),
    el('div', { class: 'amt' }, el('header', {}, el('span', {}, S.side === 'buy' ? 'You pay' : 'You sell'), T.bal), el('div', {}, T.in, badge(i, 'sm'), S.side === 'buy' ? coin : el('span', { class: 'tk' }, a.symbol))),
    el('div', { class: 'pct' }, [25, 50, 75, 100].map((p) => el('button', { type: 'button', onclick: () => part(p) }, p === 100 ? 'Max' : p + '%'))),
    S.side === 'sell' && el('label', { class: 'slip', style: 'grid-template-columns:1fr auto' }, 'Receive', el('span', { class: 'amt', style: 'padding:0;background:none;display:flex;gap:7px;align-items:center' }, badge(outA(), 'sm'), coin)),
    el('div', { class: 'slip', role: 'group', 'aria-label': 'Maximum slippage' }, 'Max slippage', [50, 100, 300].map((s) => el('button', { type: 'button', 'aria-pressed': S.slip === s, onclick() { S.slip = s; ticket(); ask() } }, s / 100 + '%'))),
    T.est, T.routes,
    a.kind === 'stock' && el('label', { class: 'elig' }, el('input', { type: 'checkbox', checked: eligible(), onchange(e) { S.elig = e.target.checked; try { e.target.checked ? localStorage.setItem('ns-elig', '1') : localStorage.removeItem('ns-elig') } catch { /* storage off */ } button() } }), el('span', {}, 'I am not a US person and stock tokens are allowed where I live. ', el('a', { href: 'https://robinhood.com/rhj/stocktokens', target: '_blank', rel: 'noreferrer' }, 'Check the rules'))),
    T.note, T.go,
    el('p', { class: 'hint' }, a.kind === 'stock' ? 'A stock token is a debt security that tracks a share, not the share itself. Swaps here are public; only the app pays privately.' : a.kind === 'crypto' ? 'Swaps are public, settle in seconds and cannot be reversed. Only the app pays privately.' : 'Anyone can launch a token like this one. It can lose all its value, and some cannot be sold.'),
    el('button', { type: 'button', class: 'hint ln', style: 'text-align:left', onclick: () => copy(a.address === ETH ? USDG : a.address, a.address === ETH ? 'USDG address' : 'Token address'), hidden: a.address === ETH }, `Token ${short(a.address)}`)].filter(Boolean))
  balLine(); est(); button()
}
function balLine() { if (!T.bal) return; const u = units(inA()); T.bal.textContent = wallet.account && u != null ? `Balance ${num(u)}` : '' }
function part(p) { const a = inA(); if (!wallet.account) return openWallet(); if (a.bal == null) return hold(); let v = a.bal * BigInt(p) / 100n; if (a.address === ETH && p === 100) { const keep = 5n * 10n ** 14n; v = v > keep ? v - keep : 0n } if (p < 100 && a.decimals > 8) { const k = 10n ** BigInt(a.decimals - 8); if (v > k * 100n) v -= v % k } S.amt = T.in.value = formatUnits(v, a.decimals); T.in.setSelectionRange(0, 0); T.in.scrollLeft = 0; S.armed = false; ask() }
function est(err) {
  const q = S.qs?.[S.pick]; T.note.hidden = !err; T.note.textContent = err || ''; if (!q) { T.est.replaceChildren(); T.routes.replaceChildren(); return }
  const o = outA(), got = +formatUnits(q.out, o.decimals), imp = q.inUsd ? (q.outUsd / q.inUsd - 1) * 100 : 0; q.impact = imp
  T.est.replaceChildren(...[['You get about', el('span', { class: 'wl' }, badge(o, 'sm'), `${num(got)} ${o.symbol}`)], ['At least', `${num(+formatUnits(q.minOut, o.decimals))} ${o.symbol}`], ['Worth', '$' + cash(q.outUsd)], ['Price impact and fees', imp > -.01 ? 'under 0.01%' : imp.toFixed(2) + '%'], ['Network fee', q.gasUsd < .01 ? 'under $0.01' : '$' + q.gasUsd.toFixed(2)], o.kind === 'stock' && o.mult && ['Tracks', `${num(got * o.mult, 4)} shares`]].filter(Boolean).map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', { class: k.startsWith('Price') && imp < -3 ? 'dn' : '' }, v))))
  T.routes.replaceChildren(...S.qs.map((x, i) => el('button', { type: 'button', 'aria-pressed': i === S.pick, onclick() { S.pick = i; S.armed = false; est(); button() } }, el('b', {}, x.via), el('span', {}, num(+formatUnits(x.out, o.decimals))))))
}
let askT, seq = 0
function ask(now) {
  clearTimeout(askT); const id = ++seq, v = wei(); if (!v || !S.a) { S.qs = null; est(); return button() } S.quoting = true; button()
  askT = setTimeout(async () => { try { const q = await quotes({ from: inA().address, to: outA().address, amount: v, user: wallet.account, slippageBps: S.slip }); if (id !== seq) return; S.qs = q; S.pick = 0; S.at = Date.now(); est() } catch (e) { if (id !== seq) return; S.qs = null; est(say(e)) } finally { if (id === seq) { S.quoting = false; button() } } }, now ? 0 : 450)
}
function button() {
  if (!T.go) return; const b = T.go, i = inA(), v = wei(), q = S.qs?.[S.pick], set = (t, off) => { b.textContent = t; b.disabled = !!off }
  if (S.busy) return set(S.busy, true); if (!wallet.account) return set('Connect wallet'); if (wallet.chainId !== chain.id) return set('Switch to Robinhood Chain')
  if (!v) return set('Enter an amount', true); if (i.bal != null && i.bal < v) return set(`Not enough ${i.symbol}`, true); if (S.a.kind === 'stock' && S.side === 'buy' && !eligible()) return set('Confirm you are eligible', true)
  if (S.quoting && !q) return set('Getting prices…', true); if (!q) return set('No route', true); set(S.armed ? `Accept ${Math.abs(q.impact).toFixed(1)}% loss and ${S.side}` : `${S.side === 'buy' ? 'Buy' : 'Sell'} ${S.a.symbol}`)
}
const busy = (t) => { S.busy = t; button() }
async function mined(c, hash) { const r = await c.waitForTransactionReceipt({ hash, timeout: 90_000, pollingInterval: 900 }); if (r.status !== 'success') throw Object.assign(new Error('The transaction failed on chain. Only the network fee was spent.'), { reverted: true }); return r }
$('#ticket').addEventListener('submit', async (e) => {
  e.preventDefault(); if (S.busy) return; if (!wallet.account) return void openWallet(); if (wallet.chainId !== chain.id) return void ensureChain().catch((x) => est(declined(x) ? 'You kept the current network.' : say(x)))
  const v = wei(), i = inA(), o = outA(), side = S.side, a = S.a; let q = S.qs?.[S.pick]; if (!v || !q) return
  if (q.impact < -3 && !S.armed) { S.armed = true; est(`You would lose about ${Math.abs(q.impact).toFixed(1)}% to price impact and fees. Press again to accept, or use a smaller amount.`); return button() }
  const via = q.via, floor = q.minOut; let order; T.note.hidden = true
  try {
    busy('Checking price…'); const { c } = await rpc(), user = wallet.account
    const fresh = async () => { const L = await quotes({ from: i.address, to: o.address, amount: v, user, slippageBps: S.slip }), n = L.find((x) => x.via === via) || L[0]; if (n.out < floor) { S.qs = L; S.pick = 0; throw new Error('The price moved past your limit. Look at the new quote and try again.') } return n.build() }
    let tx = await fresh()
    if (i.address !== ETH) { const al = await c.readContract({ address: i.address, abi: erc20, functionName: 'allowance', args: [user, tx.spender] }); if (al < v) { busy(`Approve ${i.symbol} in your wallet`); const h = await sendTx({ to: i.address, data: approveData(tx.spender, v) }); busy('Approving…'); await mined(c, h); for (let n = 0; n < 12 && await c.readContract({ address: i.address, abi: erc20, functionName: 'allowance', args: [user, tx.spender] }) < v; n++) await new Promise((r) => setTimeout(r, 700)); const sp = tx.spender; busy('Checking price…'); tx = await fresh(); if (tx.spender !== sp) throw new Error('The best route changed after approval. Press again to approve the new one.') } }
    busy('Testing the swap…'); try { await c.call({ account: user, to: tx.to, data: tx.data, value: tx.value }) } catch (x) { throw new Error('A test run of this swap failed, so nothing was sent. Try higher slippage or a smaller amount.') }
    busy('Confirm in your wallet'); const h = await sendTx(tx); order = { text: `${side === 'buy' ? 'Buy' : 'Sell'} ${a.symbol} with ${num(+formatUnits(v, i.decimals))} ${i.symbol}`, asset: a, via, tx: h, status: 'Pending', at: Date.now() }
    if (side === 'sell') order.text = `Sell ${num(+formatUnits(v, i.decimals))} ${a.symbol}`
    S.orders.unshift(order); setLow('mine'); busy('Waiting for the block…'); const before = o.bal ?? 0n; await mined(c, h); order.status = 'Filled'; await hold(); if (o.address !== ETH && o.bal > before) order.got = `${num(+formatUnits(o.bal - before, o.decimals))} ${o.symbol}`; else order.got = o.symbol; toast(`${side === 'buy' ? 'Bought' : 'Sold'} ${a.symbol}`); S.amt = ''; S.qs = null; S.busy = false; if (S.a === a) ticket()
  } catch (x) { if (order) order.status = x.reverted ? 'Failed' : 'Unconfirmed'; S.busy = false; est(declined(x) ? 'You declined it in your wallet. Nothing was sent.' : say(x)) } finally { S.busy = false; S.armed = false; button(); if (S.low === 'mine') lower() }
})

/* ---------- command bar ---------- */
const q = $('#q'), sug = $('#sug'); let opts = [], oi = 0
const CMDS = [['heatmap', 'Stocks by volume and change', () => setView('heat')], ['chart', 'Back to the chart', () => setView('chart')], ['holdings', 'What your wallet holds', () => setLow('hold')], ['launches', 'New tokens on Pons', () => setLow('new')], ['orders', 'Orders from this tab', () => setLow('mine')], ['connect', 'Connect or manage a wallet', () => openWallet()], ['private', 'Send privately on the desk', () => location.href = '/app.html#send']]
function suggest() {
  const t = q.value.trim(), [w0 = '', w1, w2] = t.split(/\s+/), s = w0.toLowerCase(); opts = []
  if (/^(buy|sell)$/.test(s)) { const m = w1 ? match(w1) : list('stock').sort((a, b) => b.vol - a.vol).slice(0, 5), n = /^\d*\.?\d+$/.test(w2 || '') ? w2 : /^(\d+)%$/.test(w2 || '') && s === 'sell' ? w2 : ''; opts = m.slice(0, 7).map((a) => [`${s} ${a.symbol}${n ? ' ' + n : ''}`, n ? 'Fills the ticket. You still confirm.' : a.name, () => { S.amt = n.endsWith('%') ? '' : n; S.side = s; select(a, s).then(() => {}); if (n.endsWith('%')) part(+n.slice(0, -1)); else { if (n) ask(); T.in.focus() } }, a]) }
  else if (FRAMES[s]) opts = [[s, 'Chart interval', () => setFrame(s)]]
  else if (/^0x[0-9a-f]{40}$/i.test(t)) opts = [[short(t), 'Open this token', () => open(t)]]
  else opts = [...(t ? match(t).slice(0, 7).map((a) => [a.symbol, `${a.name}${a.price ? '  $' + fmtPrice(a.price) : ''}`, () => select(a), a]) : []), ...CMDS.filter((c) => c[0].startsWith(s))].slice(0, 9)
  oi = 0; paint()
}
const match = (t) => { const s = t.toLowerCase(), rank = (a) => (a.symbol.toLowerCase() === s ? 0 : a.symbol.toLowerCase().startsWith(s) ? 1 : 2) + ({ stock: 0, crypto: 0 }[a.kind] ?? .5); return [...book.values()].filter((a) => a.kind !== 'cash' && (a.symbol.toLowerCase().includes(s) || a.name.toLowerCase().includes(s))).sort((a, b) => rank(a) - rank(b) || b.vol - a.vol) }
function paint() { const on = document.activeElement === q && opts.length > 0; sug.hidden = !on; q.setAttribute('aria-expanded', on); sug.replaceChildren(...opts.map((o, i) => el('li', { role: 'option', id: 'o' + i, 'aria-selected': i === oi, onpointerdown(e) { e.preventDefault(); run(i) } }, el('b', { class: 'wl' }, o[3] && badge(o[3], 'sm'), o[0]), el('span', {}, o[1])))); on ? q.setAttribute('aria-activedescendant', 'o' + oi) : q.removeAttribute('aria-activedescendant') }
function run(i) { const o = opts[i]; if (!o) return toast('Nothing matches that. Try a symbol, or type buy NVDA 0.01.'); q.value = ''; q.blur(); sug.hidden = true; o[2]() }
q.addEventListener('input', suggest); q.addEventListener('focus', () => { suggest(); if (!list('pons').length) loadPons().then(() => { if (S.kind === 'pons') markets() }, () => {}) }); q.addEventListener('blur', () => { sug.hidden = true; q.setAttribute('aria-expanded', false) })
q.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); oi = (oi + d + opts.length) % (opts.length || 1); paint() } if (e.key === 'Escape') q.blur() })
$('#cmd').addEventListener('submit', (e) => { e.preventDefault(); run(oi) })
addEventListener('keydown', (e) => { if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus() } })

/* ---------- panes, clock, refresh ---------- */
function pane(p, force) { const t = force || (document.body.dataset.pane === 'trade' && p === 'chart' ? 'trade' : p); document.body.dataset.pane = t; $$('.panes button').forEach((b) => b.setAttribute('aria-current', b.dataset.p === t)); chart.dirty = true }
$('.panes').addEventListener('click', (e) => { const p = e.target.dataset.p; if (p) { document.body.dataset.pane = ''; pane(p) } }); pane('chart')
const clock = () => { const s = session(); $('#clock').replaceChildren(el('b', {}, 'Trading 24/7'), el('span', {}, s.open ? `US exchange closes in ${s.left}` : `US exchange opens in ${s.left}`)) }; clock(); setInterval(clock, 30_000)
walletButton($('#wallet')); let who = null
onWallet((w) => { if (w.account !== who) { who = w.account; S.held = 'idle'; book.forEach((a) => a.bal = null); if (who) hold(); ask() } if (S.low === 'hold') lower(); balLine(); button() })
async function prices() { const old = new Map([...book.values()].map((a) => [a, a.price])); await refreshPrices(); for (const [a, p] of old) if (p && a.price !== p) a.moved = a.price > p ? 'flash-up' : 'flash-dn'; markets(); if (S.a) { const m = S.a.moved; strip(); void m } if (S.view === 'heat') heat(); if (S.low === 'hold' && S.held === 'ok') lower() }
const every = (ms, f) => setInterval(() => document.hidden || f(), ms)
every(20_000, () => prices().catch(() => {})); every(60_000, () => S.a && loadBars()); every(30_000, () => S.low === 'tape' && loadTape()); every(12_000, () => S.low === 'new' && loadFeed()); every(30_000, () => wallet.account && !S.busy && hold()); every(5000, () => { if (S.qs && !S.busy && !S.armed && Date.now() - S.at > 20_000) ask(true) })
requestAnimationFrame(function f() { requestAnimationFrame(f); if (S.view === 'chart') chart.draw() })
async function boot() {
  // a link such as ?t=NVDA&side=buy&amt=0.01&pay=ETH fills the ticket, and nothing is sent until it is confirmed
  const ask4 = new URLSearchParams(location.search), want = ask4.get('t') || 'NVDA', m = $('#mmsg'), side = /^(buy|sell)$/.test(ask4.get('side')) ? ask4.get('side') : null, amt = /^\d{1,12}(\.\d{1,18})?$/.test(ask4.get('amt') || '') ? ask4.get('amt') : ''
  try { await loadList() } catch (e) { m.replaceChildren(say(e) + ' ', el('button', { onclick: boot }, 'Try again')) }
  const first = () => prices().catch((e) => { if (list('stock').some((a) => a.price)) return; m.hidden = false; m.replaceChildren(say(e) + ' ', el('button', { onclick: first }, 'Try again')); clearTimeout(S.again); S.again = setTimeout(first, 5000) })
  markets(); const p = first()
  if (side) { S.side = side; S.pay = ask4.get('pay') === 'USDG' ? USDG : ETH; S.amt = amt }
  const a = find(want); if (a) { const done = select(a, side || undefined); if (S.amt) ask(); await done } else if (/^0x/i.test(want)) { await open(want); if (side && S.a) { S.side = side; S.amt = amt; ticket(); pane('trade'); ask() } } if (!S.a) await select(find('NVDA') || book.get(ETH)); await p; if (wallet.account) hold()
}
boot()
