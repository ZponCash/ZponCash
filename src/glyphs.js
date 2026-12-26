// Twenty small instruments, drawn on canvas in a 240 x 148 space.
const TAU = Math.PI * 2, W = 240, H = 148
const cr = (a = 1) => `rgba(232,234,229,${a})`
const rnd = (i) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x) }
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x) }
const dot = (c, x, y, r, f) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fillStyle = f; c.fill() }
const ring = (c, x, y, r, s, w = 1.2) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.strokeStyle = s; c.lineWidth = w; c.stroke() }
const line = (c, pts, s, w = 1.4) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.strokeStyle = s; c.lineWidth = w; c.stroke() }
const box = (c, x, y, w, h, r, f) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = f; c.fill() }
const mono = (c, s, x, y, f, size = 11, al = 'left') => { c.font = `500 ${size}px "Geist Mono Variable",monospace`; c.textAlign = al; c.fillStyle = f; c.fillText(s, x, y) }
const HEX = '0123456789abcdef'
const curve = (f, a = 0, b = W, n = 60) => Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return [x, f(x)] })

export const GLYPHS = {
  address(c, t, A) { // one source, addresses that appear once and fade
    dot(c, 44, 74, 9, cr()); ring(c, 44, 74, 15, cr(.35))
    for (let i = 0; i < 5; i++) { const p = (t * .32 + i / 5) % 1, y = 26 + i * 24, k = ease(p * 2.4), al = p < .75 ? 1 : 1 - (p - .75) * 4
      const x = 58 + 72 * k, yy = 74 + (y - 74) * k; line(c, [[58, 74], [x, yy]], cr(.22 * al)); dot(c, x, yy, 4, i % 2 ? A : cr(al))
      if (k > .95) mono(c, '0x' + HEX[Math.floor(rnd(i + Math.floor(t * .32 + i / 5) * 9) * 16)] + HEX[Math.floor(rnd(i * 3 + 1 + Math.floor(t * .32 + i / 5)) * 16)] + '…', 142, y + 4, cr(.85 * al)) } },
  viewkey(c, t, A) { // an eye scanning rows
    const x = 120 + Math.sin(t * .9) * 26
    c.beginPath(); c.moveTo(42, 74); c.quadraticCurveTo(120, 8, 198, 74); c.quadraticCurveTo(120, 140, 42, 74); c.strokeStyle = cr(.9); c.lineWidth = 1.6; c.stroke()
    c.save(); c.clip(); for (let i = 0; i < 15; i++) line(c, [[40, 20 + i * 8], [200, 20 + i * 8]], cr(.1)); dot(c, x, 74, 25, A); dot(c, x, 74, 11, '#12151e'); dot(c, x + 6, 67, 4, cr()); c.restore() },
  spendkey(c, t, A) { // rotating tumbler
    for (let k = 0; k < 4; k++) { const r = 18 + k * 13, a = t * (k % 2 ? -.35 : .3) + k; c.beginPath(); c.arc(120, 74, r, a, a + TAU * .82); c.strokeStyle = k === 3 ? A : cr(.25 + k * .18); c.lineWidth = 6; c.stroke() }
    dot(c, 120, 74, 6, cr()) },
  scan(c, t, A) { // grid with a sweep; one cell is yours
    const s = (t * .28) % 1.25 * 13
    for (let y = 0; y < 7; y++) for (let x = 0; x < 13; x++) { const d = s - x, mine = (x * 7 + y * 5) % 41 === 9, hit = d > 0 && d < 2.5
      box(c, 17 + x * 16, 19 + y * 16, 12, 12, 2.5, mine && d > 0 ? A : cr(hit ? .55 - d * .16 : .12)) }
    if (s < 13) line(c, [[17 + s * 16, 12], [17 + s * 16, 136]], cr(.8), 1) },
  viewtag(c, t, A) { // bytes flicking by, most dimmed
    const o = t * 1.6
    for (let i = -1; i < 7; i++) { const n = i + Math.floor(o), y = 28 + (i - o % 1) * 24, m = ((n % 7) + 7) % 7 === 3
      const b = HEX[Math.floor(rnd(n) * 16)] + HEX[Math.floor(rnd(n + 50) * 16)]
      if (m) box(c, 22, y - 13, 196, 19, 4, A)
      mono(c, m ? 'a7' : b, 32, y, cr(m ? 1 : .35), 12); box(c, 62, y - 6, 60 + rnd(n + 9) * 70, 4, 2, cr(m ? .8 : .13)); mono(c, m ? 'open' : 'skip', 208, y, cr(m ? 1 : .3), 11, 'right') } },
  ephemeral(c, t, A) { // spark that lives once
    const p = (t * .45) % 1
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + rnd(i), r = ease(p) * (30 + rnd(i + 4) * 38), al = 1 - p; line(c, [[120 + Math.cos(a) * r * .75, 74 + Math.sin(a) * r * .75], [120 + Math.cos(a) * r, 74 + Math.sin(a) * r]], i % 3 ? cr(al) : A, 1.8) }
    dot(c, 120, 74, 9 * (1 - p) + 1.5, cr()); ring(c, 120, 74, 60, cr(.12)) },
  secret(c, t, A) { // curve y^2=x^3+7 with a chord
    const f = (x) => Math.sqrt(Math.max(0, x * x * x + 7)), X = (x) => 78 + x * 34, Y = (y) => 74 - y * 14
    const top = [], bot = []; for (let x = -1.9129; x < 3.6; x += .04) { top.push([X(x), Y(f(x))]); bot.push([X(x), Y(-f(x))]) }
    line(c, [...bot.reverse(), ...top], cr(.85), 1.7); line(c, [[0, 74], [W, 74]], cr(.12), 1)
    const a = -1.2 + Math.sin(t * .7) * .55, b = .9 + Math.sin(t * .5) * .3, m = (f(b) + f(a)) / (b - a), x3 = m * m - a - b, y3 = -f(a) + m * (x3 - a)
    line(c, [[X(-2.4), Y(-f(a) + m * (-2.4 - a))], [X(4.6), Y(-f(a) + m * (4.6 - a))]], cr(.35), 1); dot(c, X(a), Y(-f(a)), 4, cr()); dot(c, X(b), Y(f(b)), 4, cr()); dot(c, X(x3), Y(y3), 5.5, A) },
  directions(c, t, A) { // street grid with a route
    for (let i = 0; i < 9; i++) line(c, [[i * 32 - 10, 0], [i * 32 + 18, H]], cr(.12), i % 3 ? 1 : 3); for (let i = 0; i < 6; i++) line(c, [[0, i * 28 + 8], [W, i * 28 - 4]], cr(.12), i % 2 ? 1 : 3)
    const P = [[26, 118], [62, 116], [54, 62], [118, 58], [126, 88], [190, 85], [184, 34]], L = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1])), T = L.reduce((a, b) => a + b)
    let d = ease((t * .24) % 1.3) * T; const pts = [P[0]]; let end = P[0]
    for (let i = 0; i < L.length && d > 0; i++) { const k = Math.min(1, d / L[i]); end = [P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k]; pts.push(end); d -= L[i] }
    line(c, pts, A, 5); dot(c, ...P[0], 5, cr()); ring(c, ...P[6], 7, cr(), 2); dot(c, ...end, 5, cr()) },
  notes(c, t, A) { // a bar breaking into notes
    const k = ease(Math.sin(t * .8) * .8 + .5), n = [[1, 88], [.2, 40], [.1, 28], [.05, 20], [.02, 14]]; let x = 25
    n.forEach(([v, w], i) => { const y = 74 + (i % 2 ? 1 : -1) * k * (12 + i * 5), xx = x + k * (i - 2) * 1; box(c, xx, y - 15, w - 1 + (1 - k), 30, 4 * k, i % 2 ? A : cr(1 - i * .1)); if (i < 2) mono(c, v, xx + w / 2, y + 4, i % 2 ? cr() : '#12151e', 11, 'center'); x += w }) },
  announcer(c, t, A) { // broadcast rings
    for (let i = 0; i < 5; i++) { const p = (t * .22 + i / 5) % 1; ring(c, 120, 100, 12 + p * 92, i === 2 ? A : cr((1 - p) * .6), 1.6) }
    line(c, [[120, 100], [120, 136]], cr(.8), 2); line(c, [[106, 136], [134, 136]], cr(.8), 2); dot(c, 120, 100, 7, cr()) },
  launch(c, t, A) { // arc leaving the limb
    c.beginPath(); c.arc(120, 330, 225, 0, TAU); c.fillStyle = cr(.1); c.fill(); ring(c, 120, 330, 225, cr(.6), 1.4)
    const p = (t * .3) % 1, q = ease(p), f = (k) => [52 + 150 * k, 116 - 96 * Math.sin(k * 1.45)]; const pts = []; for (let i = 0; i <= 30 * q; i++) pts.push(f(i / 30)); pts.push(f(q))
    line(c, pts, A, 2.6); dot(c, ...f(q), 4.5, cr()); dot(c, ...f(0), 3, cr(.6)) },
  feewallet(c, t, A) { // drops into an isolated vessel
    c.beginPath(); c.roundRect(84, 58, 72, 66, 10); c.strokeStyle = cr(.8); c.lineWidth = 1.6; c.stroke()
    const l = .5 + .22 * Math.sin(t * .5); c.save(); c.clip(); c.beginPath(); curve((x) => 124 - 60 * l + Math.sin(x * .12 + t * 2) * 2.5, 84, 156, 24).forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.lineTo(156, 126); c.lineTo(84, 126); c.fillStyle = A; c.fill(); c.restore()
    for (let i = 0; i < 3; i++) { const p = (t * .6 + i / 3) % 1; dot(c, 120, 10 + p * 70, 3, cr(1 - p * .7)) }
    line(c, [[20, 91], [66, 91]], cr(.2), 1); line(c, [[174, 91], [220, 91]], cr(.2), 1); line(c, [[38, 85], [50, 97]], cr(.5)); line(c, [[50, 85], [38, 97]], cr(.5)); line(c, [[191, 85], [203, 97]], cr(.5)); line(c, [[203, 85], [191, 97]], cr(.5)) },
  preview(c, t, A) { // checklist
    const s = (t * .8) % 5.5; ['fields', 'logo', 'simulate', 'spent: 0'].forEach((w, i) => { const y = 24 + i * 28, on = s > i + .4; box(c, 26, y, 15, 15, 4, on ? A : cr(.14)); if (on) line(c, [[30, y + 8], [33, y + 11], [38, y + 4]], cr(), 1.8); mono(c, w.slice(0, Math.max(0, Math.floor((s - i) * 14))), 54, y + 12, cr(on ? 1 : .6), 12) }) },
  snipe(c, t, A) { // decaying tax
    const n = 30, h = ((t * .4) % 1.2) * n; for (let i = 0; i < n; i++) { const v = Math.pow(.5, i * 14 / n / 2.1), y = 108 * v; box(c, 16 + i * 7, 128 - y, 4.6, Math.max(1.5, y), 1, i < h ? (i > h - 1.5 ? cr() : A) : cr(.2)) } },
  floor(c, t, A) { // price bouncing over a floor
    const y0 = 112, f = (x) => y0 - Math.abs(Math.sin(x * .045 + t * .5) * 42 + Math.sin(x * .11 - t * .8) * 22) - 2
    c.beginPath(); curve(f, 0, W, 90).forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.lineTo(W, y0); c.lineTo(0, y0); c.fillStyle = cr(.1); c.fill(); line(c, curve(f, 0, W, 90), cr(), 1.8)
    line(c, [[0, y0], [W, y0]], A, 3); for (let i = 0; i < 16; i++) line(c, [[i * 16, y0 + 4], [i * 16 - 9, y0 + 16]], cr(.22), 1) },
  depth(c, t, A) { // hyperbola with moving trade
    const f = (x) => 2200 / (x - 4) + 12, k = 62 + Math.sin(t * .7) * 36; const pts = curve(f, 24, 220, 60)
    c.beginPath(); c.moveTo(24, 130); curve(f, 24, k, 30).forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(k, 130); c.fillStyle = A; c.globalAlpha = .8; c.fill(); c.globalAlpha = 1
    line(c, pts, cr(), 1.8); line(c, [[k, f(k)], [k, 130]], cr(.6), 1); line(c, [[24, 130], [222, 130]], cr(.3), 1); dot(c, k, f(k), 4.5, cr()) },
  pairs(c, t, A) { // orbiting assets
    ['ETH', 'USDG', 'NVDA', 'SPY', 'TSLA'].forEach((n, i) => { const a = t * .22 + i / 5 * TAU, x = 120 + Math.cos(a) * 82, y = 74 + Math.sin(a) * 46; line(c, [[120, 74], [x, y]], cr(.2), 1); box(c, x - 19, y - 9, 38, 18, 9, i === 0 ? A : '#2a3040'); mono(c, n, x, y + 3.5, cr(), 9.5, 'center') })
    dot(c, 120, 74, 13, cr()) },
  relay(c, t, A) { // pulse line
    for (let i = 0; i < 6; i++) line(c, [[0, 18 + i * 23], [W, 18 + i * 23]], cr(.07), 1)
    const f = (x) => { const p = ((x - t * 50) % 96 + 96) % 96; return 76 - (p > 40 && p < 48 ? (p - 40) * 5.5 : p >= 48 && p < 58 ? 44 - (p - 48) * 7 : p >= 58 && p < 66 ? -26 + (p - 58) * 3.2 : 0) }
    line(c, curve(f, 0, 196, 150), cr(), 1.8); dot(c, 196, f(196), 5, A); ring(c, 196, f(196), 5 + (t * 1.2 % 1) * 13, cr(.6 * (1 - t * 1.2 % 1))) },
  directory(c, t, A) { // listing rows
    const hi = Math.floor(t * .9) % 5; for (let i = 0; i < 5; i++) { const y = 26 + i * 25; if (i === hi) box(c, 14, y - 11, 212, 22, 5, A); dot(c, 28, y, 4, cr(i === hi ? 1 : .5)); box(c, 42, y - 2.5, 30 + rnd(i) * 40, 5, 2.5, cr(i === hi ? 1 : .55)); for (let x = 122; x < 176; x += 6) dot(c, x, y + 1, .8, cr(.35)); box(c, 186, y - 2.5, 28, 5, 2.5, cr(i === hi ? 1 : .35)) } },
  limits(c, t, A) { // terminator over a planet
    const r = 50, k = Math.cos(t * .35); c.save(); c.beginPath(); c.arc(120, 74, r, 0, TAU); c.clip(); c.fillStyle = '#2a3040'; c.fillRect(0, 0, W, H)
    c.beginPath(); c.arc(120, 74, r, -Math.PI / 2, Math.PI / 2); c.ellipse(120, 74, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0); c.fillStyle = cr(); c.fill(); c.restore(); ring(c, 120, 74, r + 9, A, 1.6) },
}

export function drawGlyph(canvas, id, t, accent) {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w) return
  const d = Math.min(devicePixelRatio || 1, 2), pw = Math.round(w * d), ph = Math.round(h * d)
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph }
  const c = canvas.getContext('2d'), s = Math.max(pw / W, ph / H)
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, pw, ph)
  c.setTransform(s, 0, 0, s, (pw - W * s) / 2, (ph - H * s) / 2); c.lineCap = c.lineJoin = 'round'
  GLYPHS[id](c, t, accent)
}
