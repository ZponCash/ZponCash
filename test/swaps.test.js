// The trade tape is decoded from pool events. Compare it with an independent source.
import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.location = { origin: process.env.TEST_SITE || 'https://zpon.cash' }
const { book, detail, refreshPrices, swapsOf, session, launches } = await import('../src/markets.js')
test('stock swaps decoded from the chain sit near the market price', async (t) => {
  book.set('0xd0601ce157db5bdc3162bbac2a2c8af5320d9eec', { address: '0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC', symbol: 'NVDA', kind: 'stock', decimals: 18, price: 0 })
  await refreshPrices(); { const k = '0xd0601ce157db5bdc3162bbac2a2c8af5320d9eec'; const a = await detail(book.get(k)), s = await swapsOf(a); if (!s) { t.skip('official RPC not reachable from here'); return } console.log(a.symbol, a.price, s.length, s[0]); assert.ok(s.length > 5); for (const r of s.filter((r) => r.usd > 5)) assert.ok(Math.abs(r.price / a.price - 1) < .03, `${r.price} vs ${a.price}`) }
})
test('US session clock knows weekends, holidays and hours', () => {
  assert.equal(session(new Date('2026-12-28T15:00:00Z')).open, true); assert.equal(session(new Date('2026-12-28T14:29:00Z')).open, false); assert.equal(session(new Date('2026-12-28T21:00:00Z')).open, false)
  assert.equal(session(new Date('2026-12-26T16:00:00Z')).open, false); assert.equal(session(new Date('2027-01-01T16:00:00Z')).open, false); assert.equal(session(new Date('2026-07-15T14:00:00Z')).open, true)
})
test('launch feed reads the factory and survives quick polling', async () => {
  const a = await launches(), n = a.length; const [b, c] = [await launches(), await launches()]; console.log(n, a[0]); assert.ok(n > 0 && b.length >= n && c.length >= n)
  assert.equal(new Set(c.map((x) => x.token)).size, c.length)
})

test('overlapping reads never list a launch twice', { timeout: 60_000 }, async () => {
  const { launches } = await import('../src/markets.js'); await Promise.all([launches(), launches(), launches()])
  const t = (await launches()).map((x) => x.token); assert.ok(t.length); assert.equal(new Set(t).size, t.length)
})
