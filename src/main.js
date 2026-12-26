import { createCosmos } from './cosmos.js'
import { CARDS } from './cards.js'
import { drawGlyph } from './glyphs.js'
import { Chart, fmtPrice, fmtUsd } from './chart.js'
import { candles } from './pons.js'
import { live } from './live.js'
import { initRoute } from './route.js'
import { initDirectory } from './directory.js'
import { $, $$, el } from './ui.js'
import { badge, ETH_LOGO } from './logos.js'
import { initUses } from './uses.js'
import { initPhone } from './phone.js'
import './zpon.js'
$('#pairLogos').replaceChildren(badge({ address: '0x39dbed3a2bd333467115de45665cc57f813c4571', symbol: 'PONS' }, 'sm'), 'PONS', el('span', {}, '/'), badge(ETH_LOGO, 'sm'), 'WETH')

const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
let cosmos
try { cosmos = createCosmos($('#cosmos')) } catch (e) { console.error(e); cosmos = { state: {}, ripple() {}, start() {} } }
const S = cosmos.state; S.still = still

/* ---------- opening ---------- */
const DUR = 3000; let t0 = 0, rate = 1, op = 0, prev = 0
const reveal = () => document.body.classList.remove('opening')
function opening(now) {
  if (!t0) { t0 = prev = now } op += (now - prev) / DUR * rate; prev = now
  const x = clamp(op); S.open = x < .28 ? .3 * Math.pow(x / .28, 2) : .3 + .7 * (1 - Math.pow(1 - (x - .28) / .72, 2.4))
  if (x > .5) reveal(); if (x < 1) requestAnimationFrame(opening)
}
if (still || scrollY > 40 || location.hash) { S.open = 1; reveal() } else {
  requestAnimationFrame(opening); setTimeout(reveal, 3500) // never leave the text hidden if frames stall
  for (const e of ['wheel', 'keydown', 'pointerdown', 'touchstart']) addEventListener(e, () => rate = 5, { once: true, passive: true })
}
cosmos.start()

/* ---------- scroll drives the camera ---------- */
const hero = $('.hero'), copyEl = $('.hero-copy'), dl = $('.dive-line'), price = $('#heroPrice'); let marks = []
function measure() {
  const vh = innerHeight, top = (s) => $(s).getBoundingClientRect().top + scrollY, pt = (s) => parseFloat(getComputedStyle($(s)).paddingTop)
  const desk = top('#how'), dir = top('#directory'), lim = top('#limits'), end = document.documentElement.scrollHeight - vh
  // [scroll position, gradient value]
  marks = [[desk - vh * .55, 0], [desk + pt('#how') - vh * .72, .6], [dir - vh * .6, .64], [dir + pt('#directory') - vh * .7, .78], [lim - vh * .5, .82], [lim + pt('#limits') - vh * .6, 1]]
  S.end = end; S.deep0 = lim - vh * .5; onScroll()
}
function onScroll() {
  const y = scrollY, d = clamp(y / (hero.offsetHeight - innerHeight)); S.dive = smooth(0, .93, d) * .35 + clamp(d / .93) * .65
  let v = 0; for (let i = 0; i < marks.length; i++) { const [a, b] = marks[i]; if (y >= a) { const n = marks[i + 1]; v = n ? b + (n[1] - b) * smooth(a, n[0], y) : b } }
  S.descend = v; S.deep = clamp((y - S.deep0) / Math.max(1, S.end - S.deep0))
  const f = 1 - smooth(.04, .17, d); copyEl.style.opacity = f; copyEl.style.transform = `translateY(${-d * 160}px) scale(${1 + d * .5})`; copyEl.style.visibility = f < .02 ? 'hidden' : ''; price.style.opacity = f
  const l = smooth(.2, .3, d) * (1 - smooth(.42, .52, d)); dl.style.opacity = l; dl.style.transform = `scale(${.94 + d * .35})`
  document.body.dataset.tone = (d > .66 && v < .28) ? 'light' : 'dark'
}
addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', measure); new ResizeObserver(measure).observe(document.body)
addEventListener('pointermove', (e) => { S.mx = e.clientX / innerWidth * 2 - 1; S.my = 1 - e.clientY / innerHeight * 2 }, { passive: true })
addEventListener('click', (e) => { if (!still && !e.target.closest('a,button,input,select,textarea,label,dialog,.panel,.sheet,.listing,.map')) cosmos.ripple(e.clientX, e.clientY) })

/* ---------- board ---------- */
const ACC = ['#191d29', '#2859c2', '#183687', '#3568d0'], MODE = { receive: 'sweep', send: 'shield', launch: 'range', read: 'mean' }
const chart = new Chart($('#chart'), { onHover(d, on) { const up = d.c >= d.o; $('#ohlc').replaceChildren(...[['O', d.o], ['H', d.h], ['L', d.l], ['C', d.c]].map(([k, v]) => el('span', {}, k + ' ', el('b', {}, fmtPrice(v)))), el('span', {}, `${up ? '+' : ''}${((d.c / d.o - 1) * 100).toFixed(2)}%`), ...(on ? [el('span', {}, `Vol ${fmtUsd(d.v)}`)] : [])) } })
async function loadChart() {
  const m = $('#chartMsg'); m.hidden = false; m.textContent = 'Loading prices…'
  try { const d = await candles(); chart.set(d); m.hidden = true; const l = d.at(-1), f = d[0]; price.textContent = `PONS $${fmtPrice(l.c)}  ${l.c >= f.o ? '+' : ''}${((l.c / f.o - 1) * 100).toFixed(1)}% today`; price.hidden = false }
  catch (e) { if (chart.data.length) return void (m.hidden = true); m.replaceChildren(e.name === 'TimeoutError' ? 'Prices took too long to load.' : e.message, el('button', { class: 'btn soft sm', onclick: loadChart }, 'Try again')) }
}
loadChart(); setInterval(() => document.hidden || loadChart(), 60_000)

function moon(i) { // twenty cards, twenty phases
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), k = Math.cos((i + .5) / 20 * Math.PI), r = 7; s.setAttribute('viewBox', '-8 -8 16 16'); s.setAttribute('class', 'moon'); s.setAttribute('aria-hidden', 'true')
  s.innerHTML = `<circle r="${r}" fill="#191d29"/><path d="M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${Math.abs(k * r)} ${r} 0 0 ${k > 0 ? 0 : 1} 0 ${-r}" fill="#4c7edc"/>`; return s
}
const grid = $('#grid'); CARDS.forEach((c, i) => {
  c.cv = el('canvas', { 'aria-hidden': 'true' }); c.metricEl = el('b', {}, c.metric)
  c.el = el('button', { class: 'card', onclick: () => detail(c), onpointerenter: (e) => e.pointerType === 'mouse' && focusCard(i, true), onfocus: () => c.el.matches(':focus-visible') && focusCard(i, true) },
    el('span', { class: 'tab' }, moon(i), c.tab), el('span', { class: 'card-body' }, c.cv, el('strong', {}, c.name), el('span', { class: 'd' }, c.desc), el('span', { class: 'f' }, el('span', {}, c.cat), c.metricEl)))
  c.vis = false; grid.append(el('li', {}, c.el))
})
const io = new IntersectionObserver((es) => es.forEach((e) => { const c = CARDS.find((c) => c.cv === e.target); c.vis = e.isIntersecting }), { rootMargin: '80px' }); CARDS.forEach((c) => io.observe(c.cv))
let swiped = 0; for (const e of ['touchstart', 'wheel']) grid.addEventListener(e, () => swiped = Date.now(), { passive: true }) // phones swipe the cards sideways, so leave them alone after a touch
let idx = -1, held = false, paused = still, acc = 0; const STEP = 2800, tour = $('#tour'), dial = $('#dial')
function focusCard(i, hold) {
  held = !!hold; if (hold) acc = 0; if (i === idx) return; CARDS[idx]?.el.classList.remove('on'); idx = i; const c = CARDS[i]; c.el.classList.add('on')
  const a = ACC[Math.floor(i / 5) % 4]; chart.accent = a; $('#board').style.setProperty('--accent', a); if (i && grid.scrollWidth > grid.clientWidth + 4 && Date.now() - swiped > 6000 && c.vis !== null) grid.scrollTo({ left: c.el.parentNode.offsetLeft - grid.offsetLeft - 16, behavior: 'smooth' }); chart.setMode(MODE[c.cat], performance.now()); $('#chip span').replaceChildren(el('b', {}, c.name), ' ' + c.act)
}
grid.addEventListener('pointerleave', () => held = false); grid.addEventListener('focusout', () => held = false)
const setPause = (p) => { paused = p; tour.setAttribute('aria-pressed', p); tour.setAttribute('aria-label', p ? 'Resume the tour' : 'Pause the tour') }
tour.addEventListener('click', () => setPause(!paused)); setPause(paused); focusCard(0)

/* ---------- details ---------- */
const dlg = $('#detail'); let open = null
function demo(kind) {
  const out = el('output'), r = kind === 'snipe' ? el('input', { type: 'range', min: 0, max: 3, step: 1, value: 0, 'aria-label': 'Seconds after launch' }) : el('input', { type: 'range', min: 0, max: 16, step: .1, value: 1, 'aria-label': 'ETH spent on a new token' })
  const up = () => { const v = +r.value
    if (kind === 'snipe') { const bps = v >= 3 ? 0 : Math.min(9800, 9900 >> Math.floor(v * 14 / 3)); out.textContent = `${v} s after launch: a buy pays ${((bps + 100) / 100).toFixed(2).replace(/\.?0+$/, '')}% in total` }
    else { const s = 1 + v / 1.689; out.textContent = `${v.toFixed(1)} ETH in: price ${(s * s).toFixed(1)}x, buys ${((1 - 1 / s) * 100).toFixed(1)}% of supply` } }
  r.addEventListener('input', up); up(); return el('div', { class: 'demo' }, r, out)
}
function detail(c) {
  const cv = el('canvas', { 'aria-hidden': 'true' }); open = { c, cv }
  const facts = c.live === 'relay' && live.status ? `Gas is ${live.status.gas_price_gwei} gwei against a cap of ${live.status.gas_cap_gwei}. ${live.status.accepting_launches ? 'Launches are open.' : 'Launches are paused.'}` : c.live === 'pairs' && live.pairs ? `${live.pairs.length} assets are available now, including ${live.pairs.filter((p) => ['USDG', 'NVDA', 'TSLA', 'SPY', 'AAPL'].includes(p.symbol)).map((p) => p.symbol).join(', ')}.` : null
  dlg.replaceChildren(el('div', { class: 'det' }, cv, el('div', {}, el('h3', { id: 'dName' }, c.name), el('p', {}, c.long), facts && el('p', {}, facts), c.demo && demo(c.demo),
    el('div', { class: 'row' }, c.go && el('button', { class: 'btn main', onclick() { dlg.close(); go(c.go) } }, c.cta), el('button', { class: 'btn soft', onclick: () => dlg.close() }, 'Close'))))); dlg.showModal()
}
dlg.addEventListener('close', () => open = null); dlg.addEventListener('click', (e) => e.target === dlg && dlg.close())
function go(to) { to[0] === '#' ? jump(to) : location.href = '/app.html#' + to }
// sections start with a stretch of sky, so land on their heading instead
function jump(h) { const t = $({ '#how': '#howTitle', '#uses': '#usesTitle', '#demo': '#demoTitle', '#directory': '#dirTitle', '#limits': '#limTitle' }[h] || h); if (t) scrollTo({ top: h === '#top' ? 0 : t.getBoundingClientRect().top + scrollY - (h === '#board' ? 0 : 96), behavior: still ? 'auto' : 'smooth' }) }
addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (a) { e.preventDefault(); history.replaceState(null, '', a.hash); jump(a.hash) } })

/* ---------- live data ---------- */
initRoute($('#route')); initUses(go); initPhone($('#phone'), $('#chapters'), still)
const dir = initDirectory((n) => CARDS.find((c) => c.live === 'listings').metricEl.textContent = `${n} live`)
live.ready.then(() => { const m = (k, v) => CARDS.find((c) => c.live === k).metricEl.textContent = v; m('relay', live.status ? (live.status.accepting_launches ? 'open' : 'paused') : 'offline'); m('pairs', live.pairs ? `${live.pairs.length} pairs` : 'offline') })
document.fonts.ready.then(() => { measure(); if (location.hash.length > 1) jump(location.hash) })

/* ---------- frame loop ---------- */
const seen = {}; for (const id of ['chart', 'map']) new IntersectionObserver(([e]) => seen[id] = e.isIntersecting).observe($('#' + id))
let last = 0, fr = 0
function loop(now) {
  requestAnimationFrame(loop); if (document.hidden) return; const dt = Math.min(100, now - last); last = now; fr++
  const onBoard = seen.chart || CARDS.some((c) => c.vis)
  if (onBoard && !paused && !held && !open) { acc += dt; if (acc >= STEP) { acc = 0; focusCard((idx + 1) % 20) } dial.style.strokeDasharray = `${(idx + acc / STEP) * 5} 100` }
  const t = still ? 2.2 : now / 1000
  if (seen.chart) chart.draw(still ? chart.since + 5000 : now)
  if (fr % 2 === 0 || still) CARDS.forEach((c, i) => c.vis && (fr % 4 === 0 || i === idx) && drawGlyph(c.cv, c.id, t + i * .7, i === idx || Math.floor(i / 5) === Math.floor(idx / 5) ? '#4c7edc' : '#2859c2'))
  if (open) drawGlyph(open.cv, open.c.id, t, '#4c7edc')
  if (seen.map) dir.draw(now, still)
}
requestAnimationFrame(loop)
