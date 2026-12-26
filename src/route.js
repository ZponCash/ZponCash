// The route a payment takes, drawn as a street map: your view or a stranger's.
import { el } from './ui.js'
function route(view) {
  const NS = 'http://www.w3.org/2000/svg', s = (t, a, ...k) => { const n = document.createElementNS(NS, t); for (const x in a) n.setAttribute(x, a[x]); n.append(...k); return n }
  const streets = []; for (let i = 0; i < 9; i++) streets.push(s('path', { d: `M${i * 66 - 26} 0L${i * 66 + 14} 250`, 'stroke-width': i % 3 ? 5 : 11 })); for (let i = 0; i < 6; i++) streets.push(s('path', { d: `M0 ${i * 48 + 10}L520 ${i * 48 - 18}`, 'stroke-width': i % 2 ? 5 : 11 }))
  const pub = view === 'public', pt = (x, y, f) => s('g', {}, s('circle', { cx: x, cy: y, r: 10, fill: '#f7f8f5' }), s('circle', { cx: x, cy: y, r: 6, fill: f }))
  return s('svg', { class: 'route', viewBox: '0 0 520 250', role: 'img', 'aria-label': pub ? 'Public view: the route stops at the one-time address' : 'Your view: wallet, one-time address, receiver' },
    s('g', { stroke: '#f7f8f5', fill: 'none' }, ...streets),
    s('path', { class: 'path', pathLength: 1, d: 'M58 192L136 188L122 100L268 92', stroke: '#2859c2', 'stroke-width': 7, fill: 'none', 'stroke-linejoin': 'round' }),
    ...(pub ? [s('path', { d: 'M286 0H520V250H300L286 150Z', fill: '#191d29' })] : [s('path', { d: 'M268 92L282 142L428 134L418 62', stroke: '#183687', 'stroke-width': 4, 'stroke-dasharray': '2 9', 'stroke-linecap': 'round', fill: 'none' }), pt(418, 62, '#183687'), s('text', { x: 418, y: 40, 'text-anchor': 'middle' }, 'Receiver')]),
    pt(58, 192, '#191d29'), pt(268, 92, '#2859c2'), s('text', { x: 46, y: 224 }, 'Your wallet'), s('text', { x: 262, y: 70, 'text-anchor': pub ? 'end' : 'middle' }, 'One-time address'))
}
export function initRoute(box) {
  let view = 'you'
  const draw = () => box.replaceChildren(el('div', { class: 'row', style: 'margin:0 0 12px;justify-content:space-between' }, el('h3', { style: 'margin:0' }, 'Directions'), el('div', { class: 'seg', role: 'group', 'aria-label': 'Whose view' }, ['you', 'public'].map((v) => el('button', { type: 'button', 'aria-pressed': view === v, onclick() { view = v; draw(); box.querySelector('[aria-pressed=true]').focus({ preventScroll: true }) } }, v === 'you' ? 'Your view' : 'Public view')))),
    route(view), view === 'public'
      ? el('ol', { class: 'steps' }, el('li', {}, el('span', {}, el('b', {}, 'Your wallet '), 'sends an amount. Both are public.')), el('li', {}, el('span', {}, el('b', {}, 'A new address '), 'receives it. It has no history.')), el('li', {}, el('span', {}, el('span', { class: 'redact', 'aria-hidden': 'true' }, 'the receiver is hidden'), el('span', { class: 'sr' }, 'The receiver is hidden.'))))
      : el('ol', { class: 'steps' }, el('li', {}, el('span', {}, el('b', {}, 'Start at your wallet. '), 'Paste their address and an amount.')), el('li', {}, el('span', {}, el('b', {}, 'Stop at a one-time address. '), 'Your browser makes it. A sealed notice is posted with the payment.')), el('li', {}, el('span', {}, el('b', {}, 'Arrive at the receiver. '), 'Only their viewing key can find the last street.'))))
  draw()
}
