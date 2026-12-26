import { directory, candles } from './pons.js'
import { Chart, fmtUsd, fmtPrice } from './chart.js'
import { $, $$, el, short, copy } from './ui.js'
import { badge } from './logos.js'
const logo = (x, c) => badge({ address: x.token, symbol: x.symbol, kind: 'pons' }, c)
const age = (t) => { const h = (Date.now() - t) / 36e5; return h < 1 ? `${Math.max(1, Math.round(h * 60))}m` : h < 48 ? `${Math.round(h)}h` : `${Math.round(h / 24)}d` }

export function initDirectory(onCount) {
  const cv = $('#map'), rows = $('#rows'), msg = $('#dirMsg'), out = $('#pick'), st = { all: [], vis: [], gen: '', q: '', hot: null, sel: null, chart: null, ax: null }
  const pos = (x, w, h) => { const { a0, a1, f0, f1 } = st.ax, l = Math.log10, a = Math.max(.02, (Date.now() - x.created) / 36e5); return [54 + (l(a) - a0) / (a1 - a0) * (w - 84), h - 44 - (l(x.fdv) - f0) / (f1 - f0) * (h - 84)] }
  function render() {
    const q = st.q.toLowerCase(); st.vis = st.all.filter((x) => (!st.gen || x.gen === st.gen) && (!q || x.symbol.toLowerCase().includes(q) || x.token.toLowerCase() === q))
    rows.replaceChildren(...st.vis.map((x) => { const b = el('button', { 'aria-current': st.sel === x, onclick: () => select(x), onpointerenter: () => st.hot = x, onpointerleave: () => st.hot = null }, logo(x, 'md'), el('b', {}, x.symbol), el('i'), el('span', {}, fmtUsd(x.fdv)), el('em', {}, age(x.created))); x.row = b; return el('li', {}, b) }))
    msg.hidden = st.vis.length > 0; if (!st.vis.length && st.all.length) msg.textContent = 'No listing matches. Try another symbol or generation.'
  }
  async function select(x) {
    st.sel = x; $$('button', rows).forEach((b) => b.removeAttribute('aria-current')); x.row?.setAttribute('aria-current', 'true'); x.row?.scrollIntoView({ block: 'nearest' })
    const c = el('canvas', { role: 'img', 'aria-label': `${x.symbol} price, 15 minute candles` }), note = el('p', { role: 'status', style: 'font-size:14px;color:var(--ink2)' }, 'Loading prices…')
    out.hidden = false; out.style.animation = 'none'; void out.offsetWidth; out.style.animation = ''
    out.replaceChildren(el('header', {}, el('div', { class: 'wl' }, logo(x), el('h3', {}, x.symbol)), el('button', { class: 'btn soft sm', 'aria-label': 'Close listing', onclick() { out.hidden = true; st.sel = st.chart = null; x.row?.removeAttribute('aria-current'); x.row?.focus() } }, 'Close')), c, note,
      el('p', { class: 'stats' }, el('span', {}, 'Price ', el('b', {}, '$' + fmtPrice(x.price))), el('span', {}, 'Value ', el('b', {}, fmtUsd(x.fdv))), el('span', {}, 'Volume 24h ', el('b', {}, fmtUsd(x.vol))), el('span', {}, 'Trades 24h ', el('b', {}, x.tx.toLocaleString('en-US'))), el('span', {}, 'Paired with ', el('b', {}, x.quote)), el('span', {}, 'Pons ', el('b', {}, x.gen))),
      el('p', { class: 'row', style: 'margin-top:10px' }, el('button', { class: 'btn soft sm', onclick: () => copy(x.token, 'Token address') }, short(x.token)), el('a', { class: 'btn main sm', href: `/terminal.html?t=${x.token}` }, 'Trade in the terminal'), el('a', { class: 'btn soft sm', target: '_blank', rel: 'noreferrer', href: `https://www.geckoterminal.com/robinhood/pools/${x.pool}` }, 'Open on GeckoTerminal')))
    st.chart = new Chart(c, { compact: true })
    try { const d = await candles(x.pool); if (st.sel !== x) return; if (d.length < 2) throw new Error('Not enough trades for a chart yet.'); st.chart.set(d); note.remove() } catch (e) { c.remove(); note.textContent = e.name === 'TimeoutError' ? 'Prices took too long to load. Pick the listing again.' : e.message }
  }
  const mapH = () => cv.clientHeight - (out.hidden ? 0 : Math.min(out.offsetHeight + 8, cv.clientHeight - 170)) // the open listing covers the bottom
  const near = (e) => { if (!st.ax) return null; const r = cv.getBoundingClientRect(); let b = null, m = 26; for (const x of st.vis) { const [a, c] = pos(x, r.width, mapH()), d = Math.hypot(a - e.clientX + r.left, c - e.clientY + r.top); if (d < m) { m = d; b = x } } return b }
  cv.addEventListener('pointermove', (e) => { const n = near(e); if (n !== st.hot) { st.hot?.row?.classList.remove('hot'); n?.row?.classList.add('hot'); st.hot = n; cv.style.cursor = n ? 'pointer' : 'crosshair' } })
  cv.addEventListener('pointerleave', () => { st.hot?.row?.classList.remove('hot'); st.hot = null }); cv.addEventListener('click', (e) => { const n = near(e); n && select(n) })
  $('#q').addEventListener('input', (e) => { st.q = e.target.value.trim(); render() })
  $('#gen').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.gen = b.dataset.g; $$('#gen button').forEach((x) => x.setAttribute('aria-pressed', x === b)); render() })
  const load = async () => {
    msg.hidden = false; msg.textContent = 'Loading listings…'
    try { st.all = (await directory()).sort((a, b) => b.vol - a.vol); const l = Math.log10, A = st.all.map((x) => l(Math.max(.02, (Date.now() - x.created) / 36e5))), F = st.all.map((x) => l(x.fdv)); st.ax = { a0: Math.min(...A) - .1, a1: Math.max(...A) + .1, f0: Math.min(...F) - .15, f1: Math.max(...F) + .15 }; onCount(st.all.length); render() }
    catch (e) { msg.replaceChildren(e.name === 'TimeoutError' ? 'Listings took too long to load. ' : e.message + ' ', el('button', { class: 'btn soft sm', onclick: load }, 'Try again')) }
  }
  const ready = load()
  return { ready, draw(now, still) {
    st.chart?.draw(now); const w = cv.clientWidth, full = cv.clientHeight, h = mapH(); if (!w || !st.ax) return
    const d = Math.min(devicePixelRatio || 1, 2); if (cv.width !== Math.round(w * d) || cv.height !== Math.round(full * d)) { cv.width = Math.round(w * d); cv.height = Math.round(full * d) }
    const c = cv.getContext('2d'), { a0, a1, f0, f1 } = st.ax; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, full); c.font = '500 12px "Geist Mono Variable",monospace'; c.lineWidth = 1; c.textAlign = 'center'
    const X = (v) => 54 + (v - a0) / (a1 - a0) * (w - 84), Y = (v) => h - 44 - (v - f0) / (f1 - f0) * (h - 84)
    for (const [s, v] of [['1 hour', 1], ['1 day', 24], ['1 week', 168], ['1 month', 720], ['6 months', 4380]]) { const x = X(Math.log10(v)); if (x < 40 || x > w - 20) continue; c.strokeStyle = 'rgba(232,234,229,.14)'; c.beginPath(); c.moveTo(x, 16); c.lineTo(x, h - 34); c.stroke(); c.fillStyle = 'rgba(232,234,229,.78)'; c.fillText(s, x, h - 16) }
    c.textAlign = 'left'; for (let v = Math.ceil(f0); v <= f1; v++) { const y = Y(v); c.strokeStyle = 'rgba(232,234,229,.14)'; c.beginPath(); c.moveTo(16, y); c.lineTo(w - 16, y); c.stroke(); c.fillStyle = 'rgba(232,234,229,.78)'; c.fillText(fmtUsd(10 ** v), 16, y - 7) }
    const vis = new Set(st.vis); c.textAlign = 'center'
    st.all.forEach((x, i) => { const [a, b] = pos(x, w, h), on = x === st.hot || x === st.sel, r = 2.2 + Math.min(7, Math.log10(1 + x.vol) * .95), tw = still ? 1 : .8 + .2 * Math.sin(now / 700 + i * 2.1)
      c.globalAlpha = vis.has(x) ? tw : .1; const g = c.createRadialGradient(a, b, 0, a, b, r * 3); g.addColorStop(0, 'rgba(232,234,229,.95)'); g.addColorStop(.25, 'rgba(110,155,240,.75)'); g.addColorStop(1, 'rgba(76,126,220,0)'); c.fillStyle = g; c.beginPath(); c.arc(a, b, r * 3, 0, 7); c.fill()
      if (on) { c.globalAlpha = 1; c.strokeStyle = '#e8eae5'; c.lineWidth = 1; c.beginPath(); for (const [dx, dy] of [[1, 0], [0, 1]]) { c.moveTo(a - dx * 30, b - dy * 30); c.lineTo(a + dx * 30, b + dy * 30) } c.stroke(); c.font = '600 14px "Instrument Sans Variable",sans-serif'; c.fillStyle = '#fff'; c.fillText(x.symbol, Math.max(50, Math.min(w - 50, a)), b < 60 ? b + 48 : b - 38); c.font = '500 12px "Geist Mono Variable",monospace' } c.globalAlpha = 1 })
  } }
}
