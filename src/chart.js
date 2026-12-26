// Candle chart on canvas with the overlays the board cycles through.
export const fmtPrice = (n) => !n ? '0' : n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : n >= .001 ? n.toFixed(5) : n.toLocaleString('en-US', { maximumSignificantDigits: 4, maximumFractionDigits: 14 })
export const fmtUsd = (n) => '$' + (n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : n.toFixed(0))
const INK = '#191d29', mix = (a) => `rgba(25,29,41,${a})`

export class Chart {
  constructor(canvas, { compact = false, onHover } = {}) {
    Object.assign(this, { canvas, compact, onHover, data: [], mode: 'plain', since: 0, accent: '#2859c2', hover: -1 })
    canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); this.hover = Math.floor((e.clientX - r.left - this.x0) / this.step); this.emit() })
    canvas.addEventListener('pointerleave', () => { this.hover = -1; this.emit() })
  }
  x0 = 8; step = 8
  set(data) { this.data = data; this.hover = -1; this.emit() }
  setMode(mode, now) { if (mode !== this.mode) { this.mode = mode; this.since = now } }
  emit() { const d = this.data; if (d.length) this.onHover?.(d[this.hover] ?? d.at(-1), this.hover in d) }
  draw(now) {
    const { canvas, data } = this, w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !data.length) return
    const dpr = Math.min(devicePixelRatio || 1, 2); if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr) }
    const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h)
    const axis = this.compact ? 88 : 82, foot = 22, tail = this.compact ? 14 : Math.min(110, w * .11), n = w < 560 ? Math.min(48, data.length) : data.length, D = data.slice(-n)
    this.data.length !== n && this.hover >= n && (this.hover = -1)
    const x1 = w - axis - tail, step = (x1 - this.x0) / n, volH = h * .14, y1 = h - foot - volH - 6, y0 = 14
    this.step = step
    let lo = Math.min(...D.map((d) => d.l)), hi = Math.max(...D.map((d) => d.h)); const padY = (hi - lo) * .06 || hi * .02; lo -= padY; hi += padY
    const Y = (p) => y1 - (p - lo) / (hi - lo) * (y1 - y0), X = (i) => this.x0 + (i + .5) * step, vm = Math.max(...D.map((d) => d.v)) || 1
    const k = Math.min(1, (now - this.since) / 900), e = 1 - Math.pow(1 - k, 3), A = this.accent
    c.font = '500 11px "Geist Mono Variable",monospace'; c.textBaseline = 'middle'; c.lineWidth = 1
    for (let i = 0; i <= 4; i++) { const p = lo + (hi - lo) * (i + .5) / 5, y = Y(p); c.strokeStyle = mix(.07); c.beginPath(); c.moveTo(0, y); c.lineTo(w - axis, y); c.stroke(); if (Math.abs(y - Y(D.at(-1).c)) < 17) continue; c.fillStyle = mix(.62); c.textAlign = 'left'; c.fillText(fmtPrice(p), w - axis + 8, y) }
    const every = Math.ceil(76 / step); c.textAlign = 'center'
    for (let i = Math.floor(every / 2); i < n; i += every) { const d = new Date(D[i].t * 1000); c.fillStyle = mix(.62); c.fillText(d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), X(i), h - foot / 2) }
    const m = this.mode
    if (m === 'range') { // high and low bands
      const a = Math.max(...D.map((d) => d.h)), b = Math.min(...D.map((d) => d.l)), bh = (y1 - y0) * .09
      c.globalAlpha = .16 * e; c.fillStyle = A; c.fillRect(0, Y(a), (w - axis) * e, bh); c.fillRect(0, Y(b) - bh, (w - axis) * e, bh); c.globalAlpha = 1
      c.setLineDash([5, 4]); c.strokeStyle = A; for (const p of [a, b]) { c.beginPath(); c.moveTo(0, Y(p)); c.lineTo((w - axis) * e, Y(p)); c.stroke() } c.setLineDash([])
    }
    const bw = Math.max(1.5, step * .66)
    D.forEach((d, i) => {
      const x = X(i), up = d.c >= d.o, col = up ? '#2859c2' : INK, hid = m === 'shield' && i > n * (1 - .62 * e)
      c.globalAlpha = .22; c.fillStyle = col; const vh = d.v / vm * volH; c.fillRect(x - bw / 2, h - foot - vh, bw, vh); c.globalAlpha = 1
      if (hid) { // shielded: same position, no information
        const mid = (y0 + y1) / 2, hh = (y1 - y0) * .32; c.fillStyle = A; c.globalAlpha = .16 + .14 * Math.sin(i * 1.7 + now / 500); c.beginPath(); c.roundRect(x - bw / 2, mid - hh / 2, bw, hh, 2); c.fill(); c.globalAlpha = 1; return
      }
      c.strokeStyle = c.fillStyle = col; c.beginPath(); c.moveTo(x, Y(d.h)); c.lineTo(x, Y(d.l)); c.stroke(); const a = Y(Math.max(d.o, d.c)), b = Y(Math.min(d.o, d.c)); c.fillRect(x - bw / 2, a, bw, Math.max(1.2, b - a))
    })
    if (m === 'mean') for (const [len, col] of [[24, mix(.4)], [8, A]]) { c.beginPath(); let s = 0; D.forEach((d, i) => { s += d.c; if (i >= len) s -= D[i - len].c; if (i > n * e) return; const y = Y(s / Math.min(len, i + 1)); i ? c.lineTo(X(i), y) : c.moveTo(X(i), y) }); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); c.lineWidth = 1 }
    if (m === 'sweep') { const x = (this.x0 + (x1 - this.x0) * ((now - this.since) / 2400 % 1)), g = c.createLinearGradient(x - 130, 0, x, 0); g.addColorStop(0, 'rgba(40,89,194,0)'); g.addColorStop(1, 'rgba(40,89,194,.26)'); c.fillStyle = g; c.fillRect(Math.max(0, x - 130), 0, Math.min(130, x), h - foot); c.strokeStyle = INK; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h - foot); c.stroke() }
    const last = D.at(-1), yl = Y(last.c)
    c.setLineDash([2, 3]); c.strokeStyle = A; c.beginPath(); c.moveTo(0, yl); c.lineTo(w - axis, yl); c.stroke(); c.setLineDash([])
    c.fillStyle = A; c.beginPath(); c.roundRect(w - axis + 2, yl - 10, axis - 4, 20, 4); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(fmtPrice(last.c), w - axis + 8, yl + .5)
    if (!this.compact) this.orb(c, x1 + 26, yl, 13, now)
    if (this.hover >= 0 && this.hover < n) { const x = X(this.hover); c.strokeStyle = mix(.45); c.setLineDash([3, 3]); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h - foot); c.stroke(); c.setLineDash([]) }
  }
  orb(c, x, y, r, now) { // a planet, lit from one side
    c.globalAlpha = .16; c.fillStyle = this.accent; c.beginPath(); c.arc(x, y, r + 5 + Math.sin(now / 420) * 2, 0, 7); c.fill(); c.globalAlpha = 1
    const a = now / 2600, g = c.createRadialGradient(x + Math.cos(a) * r * .7, y + Math.sin(a) * r * .7, 0, x, y, r * 1.5); g.addColorStop(0, '#e8eae5'); g.addColorStop(.3, '#4c7edc'); g.addColorStop(.62, '#183687'); g.addColorStop(1, '#191d29'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
  }
}
