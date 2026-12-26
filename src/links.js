// Payment links. Everything sits after the #, which browsers never send to a server.
import { parseMeta } from './stealth.js'
import { formatEther, parseEther } from 'viem'
export function payLink(base, { to, wei, memo }) {
  parseMeta(to); const q = new URLSearchParams({ to: to.trim() }); if (wei) q.set('eth', formatEther(wei)); if (memo?.trim()) q.set('for', memo.trim().slice(0, 80)); return `${base}#pay?${q}`
}
export function readPayLink(hash) {
  const q = new URLSearchParams(hash.split('?').slice(1).join('?')), to = q.get('to') || '', eth = q.get('eth'); parseMeta(to)
  if (eth != null && (!/^\d+(\.\d{1,18})?$/.test(eth) || parseEther(eth) <= 0n)) throw new Error('The amount in this link is not valid.')
  return { to, wei: eth == null ? null : parseEther(eth), memo: (q.get('for') || '').slice(0, 80) }
}
/** The same page inside MetaMask's own browser. Its link service drops what follows a #, so the route moves into the query. The note stays behind. */
export function walletLink(href) {
  const u = new URL(href), [go, rest = ''] = u.hash.slice(1).split('?'), q = new URLSearchParams(u.search)
  if (go) { q.set('go', go); for (const [k, v] of new URLSearchParams(rest)) if (k !== 'for') q.set(k, v) }
  return `https://link.metamask.io/dapp/${u.host}${u.pathname}${q.size ? '?' + q : ''}`
}
/** Turns that query back into a route, or returns null. */
export function routeOf(search) { const q = new URLSearchParams(search), go = q.get('go'); if (!/^[a-z]+$/.test(go || '')) return null; q.delete('go'); return '#' + go + (q.size ? '?' + q : '') }
/** An equal share, rounded up to six decimals so the bill is always covered. */
export function share(total, people) { const step = 10n ** 12n, n = BigInt(people), each = (total + n - 1n) / n; return total % (n * step) === 0n ? each : (each + step - 1n) / step * step }
export const csv = (rows) => rows.map((r) => r.map((v) => { let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }).join(',')).join('\r\n')
