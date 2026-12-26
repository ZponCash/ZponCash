// Interactive candle chart for the terminal: zoom, pan, crosshair, moving averages, volume.
import { fmtPrice as small, fmtUsd } from './chart.js'
const fmtPrice = (v) => v >= 1 ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : small(v)
const INK = (a) => `rgba(232,234,229,${a})`, UP = '#5b8def', DN = '#d9785f', AX = 84, FT = 24
export class TermChart {
  constructor(cv, onHover) {
    Object.assign(this, { cv, onHover, data: [], n: 120, off: 0, ma: true, line: false, hx: -1, hy: -1, dirty: true, day: false })
    let drag = null
    cv.addEventListener('wheel', (e) => { e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.pan(-e.deltaX / this.step()); else this.zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12) }, { passive: false })
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, off: this.off }; cv.setPointerCapture(e.pointerId) })
    cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); this.hx = e.clientX - r.left; this.hy = e.clientY - r.top; if (drag) this.setOff(drag.off + (e.clientX - drag.x) / this.step()); this.dirty = true; this.emit() })
    const up = () => drag = null; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up)
    cv.addEventListener('pointerleave', () => { this.hx = -1; this.dirty = true; this.emit() })
    cv.addEventListener('keydown', (e) => { const f = { ArrowLeft: () => this.pan(8), ArrowRight: () => this.pan(-8), '+': () => this.zoom(.8), '=': () => this.zoom(.8), '-': () => this.zoom(1.25) }[e.key]; if (f) { e.preventDefault(); f() } })
    new ResizeObserver(() => { this.dirty = true }).observe(cv)
  }
  step() { return (this.cv.clientWidth - AX) / this.n }
  setOff(o) { this.off = Math.max(0, Math.min(Math.max(0, this.data.length - 20), Math.round(o))); this.dirty = true }
  pan(k) { this.setOff(this.off + k) }
  zoom(k) { this.n = Math.max(20, Math.min(Math.max(30, this.data.length), Math.round(this.n * k))); this.dirty = true }
  set(d, reset) { this.data = d; if (reset) { this.off = 0; this.n = Math.min(this.cv.clientWidth < 600 ? 60 : 120, Math.max(30, d.length)) } this.dirty = true; this.emit() }
  view() { const e = this.data.length - this.off; return this.data.slice(Math.max(0, e - this.n), e) }
  at() { const v = this.view(), pad = this.n - v.length, i = Math.floor(this.hx / this.step()) - pad; return this.hx >= 0 ? v[i] : null }
  emit() { const d = this.at() || this.data.at(-1); if (d) this.onHover(d) }
  draw() {
    if (!this.dirty) return; const { cv } = this, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; this.dirty = false
    const r = Math.min(devicePixelRatio || 1, 2); if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r) }
    const c = cv.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h); const V = this.view(); if (!V.length) return
    const st = this.step(), pad = this.n - V.length, X = (i) => (i + pad + .5) * st, vh = (h - FT) * .17, y1 = h - FT - vh - 8, y0 = 12
    let lo = Math.min(...V.map((d) => d.l)), hi = Math.max(...V.map((d) => d.h)); const m = (hi - lo) * .07 || hi * .02; lo -= m; hi += m
    const Y = (p) => y1 - (p - lo) / (hi - lo) * (y1 - y0), P = (y) => lo + (y1 - y) / (y1 - y0) * (hi - lo), last = this.data.at(-1), yl = Y(last.c)
    c.font = '500 11.5px "Geist Mono Variable",monospace'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.lineWidth = 1
    const raw = (hi - lo) / Math.max(3, (y1 - y0) / 58), mag = 10 ** Math.floor(Math.log10(raw)), tick = [1, 2, 5, 10].find((k) => k * mag >= raw) * mag
    for (let p = Math.ceil(lo / tick) * tick; p < hi; p += tick) { const y = Y(p); c.strokeStyle = INK(.07); c.beginPath(); c.moveTo(0, y); c.lineTo(w - AX, y); c.stroke(); if (Math.abs(y - yl) > 16) { c.fillStyle = INK(.68); c.fillText(fmtPrice(p), w - AX + 7, y) } }
    c.textAlign = 'center'; const ev = Math.ceil(88 / st); for (let i = V.length - 1 - Math.floor(ev / 2); i >= 0; i -= ev) { const d = new Date(V[i].t * 1000), x = X(i); if (x < 30) break; c.fillStyle = INK(.68); c.fillText(this.day ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : d.toLocaleString('en-GB', this.wide ? { day: 'numeric', month: 'short', hour: '2-digit' } : { hour: '2-digit', minute: '2-digit' }), x, h - FT / 2) }
    c.save(); c.beginPath(); c.rect(0, 0, w - AX, h - FT); c.clip()
    const vm = Math.max(...V.map((d) => d.v)) || 1, bw = Math.max(1, Math.min(st - (st > 5 ? 2 : .6), 14))
    V.forEach((d, i) => { const x = X(i), col = d.c >= d.o ? UP : DN; c.fillStyle = col; c.globalAlpha = .35; const v = d.v / vm * vh; c.fillRect(x - bw / 2, h - FT - v, bw, v); c.globalAlpha = 1; if (this.line) return; c.strokeStyle = col; c.beginPath(); c.moveTo(x, Y(d.h)); c.lineTo(x, Y(d.l)); c.stroke(); const a = Y(Math.max(d.o, d.c)); c.fillRect(x - bw / 2, a, bw, Math.max(1, Y(Math.min(d.o, d.c)) - a)) })
    const path = (f, col, lw) => { c.beginPath(); let on = 0; V.forEach((d, i) => { const v = f(i); if (v == null) return; on++ ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)) }); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); c.lineWidth = 1 }
    if (this.line) { path((i) => V[i].c, UP, 2); c.lineTo(X(V.length - 1), y1); c.lineTo(X(0), y1); c.fillStyle = 'rgba(91,141,239,.1)'; c.fill() }
    const s0 = this.data.length - this.off - V.length; if (this.ma) for (const [n, col] of [[20, '#e8eae5'], [50, '#8a93a8']]) path((i) => { const e = s0 + i + 1; if (e < n) return null; let s = 0; for (let k = e - n; k < e; k++) s += this.data[k].c; return s / n }, col, 1.5)
    c.restore()
    if (yl > 0 && yl < y1 + 8) { const col = last.c >= last.o ? '#2859c2' : '#a34b36'; c.setLineDash([2, 3]); c.strokeStyle = last.c >= last.o ? UP : DN; c.beginPath(); c.moveTo(0, yl); c.lineTo(w - AX, yl); c.stroke(); c.setLineDash([]); c.fillStyle = col; c.beginPath(); c.roundRect(w - AX + 1, yl - 10, AX - 3, 20, 4); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(fmtPrice(last.c), w - AX + 7, yl + .5) }
    if (this.ma) { c.textAlign = 'left'; c.fillStyle = '#e8eae5'; c.fillText('20 avg', 12, 14); c.fillStyle = '#8a93a8'; c.fillText('50 avg', 68, 14) }
    if (this.hx >= 0 && this.hx < w - AX) { const i = Math.floor(this.hx / st) - pad, d = V[i]; if (d) { const x = X(i); c.strokeStyle = INK(.45); c.setLineDash([3, 3]); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h - FT); if (this.hy < y1) { c.moveTo(0, this.hy); c.lineTo(w - AX, this.hy) } c.stroke(); c.setLineDash([])
      const tag = (t, x, y, W) => { c.fillStyle = '#e8eae5'; c.beginPath(); c.roundRect(x, y - 10, W, 20, 4); c.fill(); c.fillStyle = '#191d29'; c.textAlign = 'center'; c.fillText(t, x + W / 2, y + .5) }
      if (this.hy < y1) tag(fmtPrice(P(this.hy)), w - AX + 1, this.hy, AX - 3); tag(new Date(d.t * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), Math.max(0, Math.min(w - AX - 112, x - 56)), h - FT / 2, 112) } }
  }
}
export { fmtPrice, fmtUsd }
