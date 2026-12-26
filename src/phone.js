// The phone on the homepage: a scripted run through the app, drawn from one clock so it can pause, seek and loop like a video.
import { el, $$ } from './ui.js'
import { createIdentity, deriveStealth } from './stealth.js'
import { BOT } from './site.js'
import './phone.css'

/** Everything in a scene is a function of the time since it began. */
function kit() {
  const up = []
  return { up,
    at: (ms, n, end = Infinity) => { n.classList.add('ap'); up.push((t) => n.classList.toggle('on', t >= ms && t < end)); return n },
    type: (ms, text, n, cps = 16) => { up.push((t) => { const s = text.slice(0, Math.max(0, Math.floor((t - ms) / 1000 * cps))); if (n.textContent !== s) n.textContent = s; n.classList.toggle('typing', t > ms - 200 && s.length < text.length) }); return n },
    text: (steps, n) => { up.push((t) => { let s = steps[0][1]; for (const [ms, v] of steps) if (t >= ms) s = v; if (n.textContent !== s) n.textContent = s }); return n },
    tap: (ms, n) => { n.dataset.tap = ms; up.push((t) => n.classList.toggle('down', t >= ms && t < ms + 260)); return n } }
}
const btn = (t, c = '') => el('span', { class: 'p-btn ' + c }, t), fieldOf = (label, v) => el('div', { class: 'p-f' }, el('small', {}, label), v), row = (k, v) => el('div', { class: 'p-kv' }, el('span', {}, k), el('b', {}, v)), cut = (a) => a.slice(0, 10) + '…' + a.slice(-6)
const app = (who, ...kids) => el('div', { class: 'p-app' }, el('div', { class: 'p-top' }, el('img', { src: '/icon.svg', alt: '', width: 22, height: 22 }), el('b', {}, 'zpon.cash'), el('span', {}, who)), el('div', { class: 'p-sheet' }, ...kids))

function scenes() {
  const emma = createIdentity(), once = deriveStealth(emma.meta).address, fresh = deriveStealth(createIdentity().meta).address, james = deriveStealth(createIdentity().meta).address
  return [
    { name: 'Emma asks for half', about: 'She types the bill and gets one link to send.', ms: 6200, make: (k) => app('Emma', el('h4', {}, 'Split a bill'), fieldOf('Total in ETH', k.type(500, '0.06', el('i'), 7)), fieldOf('People', k.type(1500, '2', el('i'), 7)), k.tap(2300, btn('Make the link')),
      k.at(2700, el('div', { class: 'p-card' }, el('strong', {}, '0.03 ETH each'), el('code', {}, `${location.host}/app#pay?to=${emma.meta.slice(0, 20)}…`), k.tap(4300, k.text([[0, 'Copy link'], [4500, 'Copied']], btn('Copy link', 'soft')))))) },
    { name: 'James pays', about: 'His browser makes an address nobody has used before.', ms: 7200, make: (k) => el('div', { class: 'p-stack' }, app('James', el('h4', {}, 'Dinner'), el('p', { class: 'p-sum' }, '0.03 ETH'), row('Pays to', cut(once)), row('Used before', 'Never'), k.tap(1700, k.text([[0, 'Pay'], [1900, 'Check your wallet'], [4600, 'Paid']], btn('Pay'))), k.at(4700, el('p', { class: 'p-good' }, 'Paid and confirmed on chain.'))),
      k.at(2100, el('div', { class: 'p-wallet' }, el('small', {}, 'Your wallet'), el('strong', {}, 'Send 0.03 ETH?'), row('Network', 'Robinhood Chain'), row('Gas', 'Under $0.01'), k.tap(3700, btn('Confirm'))), 4100)) },
    { name: 'The chain sees a stranger', about: 'Anyone can look it up. Emma’s name and main wallet are not there.', ms: 5200, make: (k) => el('div', { class: 'p-chain' }, el('h4', {}, 'What everyone sees'), k.at(400, row('From', cut(james))), k.at(800, row('To', cut(once))), k.at(1200, row('Amount', '0.03 ETH')), k.at(1600, row('Payments before', '0')), k.at(2400, el('div', { class: 'p-kv' }, el('span', {}, 'Belongs to'), el('b', { class: 'p-red' }, 'Not recorded')))) },
    { name: 'Emma finds it', about: 'Her viewing key picks her payment out of all the others.', ms: 5600, make: (k) => app('Emma', el('h4', {}, 'Find what is yours'), k.tap(800, k.text([[0, 'Scan the chain'], [1000, 'Scanning 25%'], [1450, 'Scanning 50%'], [1900, 'Scanning 75%'], [2300, 'Scan the chain']], btn('Scan the chain'))), k.at(2400, el('p', { class: 'p-good' }, 'One payment is yours.')), k.at(2650, el('div', { class: 'p-card' }, el('strong', {}, '0.03 ETH'), el('code', {}, cut(once)), k.tap(4600, btn('Withdraw'))))) },
    { name: 'She moves it out', about: 'It is signed on her phone, to a wallet not known as hers.', ms: 6400, make: (k) => app('Emma', el('h4', {}, 'Withdraw to'), fieldOf('A normal wallet address', k.type(400, cut(fresh), el('i'), 20)), k.at(1700, row('Arrives', '0.029999 ETH')), k.at(1850, row('Gas', 'Paid from the balance')), k.tap(2900, k.text([[0, 'Review'], [1700, 'Withdraw now'], [3100, 'Sending…'], [4300, 'Sent']], btn('Review'))), k.at(4400, el('p', { class: 'p-good' }, '0.029999 ETH arrived.'))) },
    ...(BOT ? [{ name: 'Or ask the bot', about: 'Telegram finds the price. Your own wallet signs.', ms: 6200, make: (k) => el('div', { class: 'p-chat' }, el('div', { class: 'p-chat-top' }, el('b', {}, 'zpon.cash bot'), el('small', {}, 'bot')), k.at(500, el('p', { class: 'me' }, '/buy NVDA 0.01')), k.at(1500, el('div', { class: 'them' }, el('b', {}, 'Buy NVDA'), el('span', {}, 'You pay 0.01 ETH'), el('span', {}, 'Best price from two services'), k.tap(3600, btn('Review and sign'))))) }] : [])]
}

export function initPhone(box, list, still) {
  const all = scenes(), total = all.reduce((n, s) => n + s.ms, 0), starts = all.map((_, i) => all.slice(0, i).reduce((n, s) => n + s.ms, 0))
  const screen = el('div', { class: 'p-screen' }), dot = el('i', { class: 'p-dot' }), bar = el('i'), play = el('button', { class: 'p-play', 'aria-label': 'Pause the demo' }, el('span', { 'aria-hidden': 'true' }))
  box.append(el('div', { class: 'phone', 'aria-hidden': 'true' }, el('div', { class: 'p-status' }, el('b', {}, '9:41'), el('u'), el('span', {}, '5G')), screen, el('div', { class: 'p-home' })), el('div', { class: 'p-ctl' }, play, el('div', { class: 'p-bar', 'aria-hidden': 'true' }, bar)))
  const tabs = all.map((s, i) => { const fill = el('i'), b = el('button', { onclick: () => { t = still || !playing ? starts[i] + s.ms - 1 : starts[i]; draw() } }, el('b', {}, s.name), el('span', {}, s.about), el('u', { 'aria-hidden': 'true' }, fill)); list.append(el('li', {}, b)); return { b, fill } })
  let t = 0, cur = -1, up = [], taps = [], playing = !still, seen = false, last = 0, raf = 0
  function mount(i) {
    const k = kit(), n = all[i].make(k); up = k.up; const v = el('div', { class: 'p-scene' }, n); screen.replaceChildren(v, dot)
    taps = $$('[data-tap]', v).map((x) => { let X = x.offsetWidth / 2, Y = x.offsetHeight / 2; for (let p = x; p && p !== screen; p = p.offsetParent) { X += p.offsetLeft; Y += p.offsetTop } return { ms: +x.dataset.tap, x: X, y: Y } })
    tabs.forEach(({ b }, j) => { j === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current') }); cur = i
  }
  function draw() {
    let i = all.length - 1; while (i && t < starts[i]) i--; const l = t - starts[i]; if (i !== cur) mount(i); for (const f of up) f(l)
    const p = taps.find((p) => l < p.ms + 420); if (p && l > p.ms - 620) { dot.className = 'p-dot on' + (l >= p.ms && l < p.ms + 260 ? ' hit' : ''); const near = 1 - Math.pow(1 - Math.min(1, (l - p.ms + 620) / 520), 3); dot.style.transform = `translate(${p.x + 26 * (1 - near)}px,${p.y + 60 * (1 - near)}px)` } else dot.className = 'p-dot'
    tabs[i].fill.style.transform = `scaleX(${l / all[i].ms})`; bar.style.transform = `scaleX(${t / total})`
  }
  function tick(now) { raf = 0; if (!playing || !seen) return; t = (t + Math.min(100, now - (last || now))) % total; last = now; draw(); raf = requestAnimationFrame(tick) }
  const wake = () => { last = 0; if (!raf && playing && seen) raf = requestAnimationFrame(tick) }
  const set = (p) => { playing = p; play.classList.toggle('off', !p); play.setAttribute('aria-label', p ? 'Pause the demo' : 'Play the demo'); wake() }
  play.addEventListener('click', () => { still = false; set(!playing) }); if (still) t = starts[0] + all[0].ms - 1; draw(); set(playing)
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake() }, { threshold: .25 }).observe(box)
  document.fonts?.ready.then(() => { cur = -1; draw() })
}
