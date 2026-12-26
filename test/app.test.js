// The app's own logic, plus a payday and an accountant's report simulated on live chain state. Sends nothing.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createPublicClient, http, parseEther, parseAbiItem, decodeEventLog } from 'viem'
import { createIdentity, deriveStealth, buildBatch, checkStealth, claimed, paidIn, parseMeta, ANNOUNCER, MULTICALL3 } from '../src/stealth.js'
import { payLink, readPayLink, share, csv } from '../src/links.js'
import { announcements, inspect } from '../src/pons.js'
import gecko from '../api/gecko.js'
globalThis.location = { origin: process.env.TEST_SITE || 'https://zpon.cash' } // read the chain the way a visitor does
const me = createIdentity()
test('pay links round-trip and refuse damage', () => {
  const u = payLink('https://x.test/app', { to: me.meta, wei: parseEther('0.03'), memo: 'Dinner & <b>wine</b> #1?' }), r = readPayLink(new URL(u).hash)
  assert.equal(r.to, me.meta); assert.equal(r.wei, parseEther('0.03')); assert.equal(r.memo, 'Dinner & <b>wine</b> #1?')
  assert.equal(readPayLink(new URL(payLink('https://x.test/app', { to: me.meta })).hash).wei, null)
  for (const bad of ['#pay', '#pay?to=st:eth:0x12', `#pay?to=${me.meta}&eth=-1`, `#pay?to=${me.meta}&eth=0`, `#pay?to=${me.meta}&eth=1e3`, `#pay?to=${me.meta.slice(0, -2)}`]) assert.throws(() => readPayLink(bad), bad)
})
test('shares always cover the bill', () => {
  for (const [t, n] of [['0.09', 3], ['0.1', 3], ['1', 7], ['0.000001', 100]]) { const s = share(parseEther(t), n); assert.ok(s * BigInt(n) >= parseEther(t)); assert.ok(s * BigInt(n) - parseEther(t) < BigInt(n) * 10n ** 12n) }
  assert.equal(share(parseEther('0.09'), 3), parseEther('0.03'))
})
test('CSV cells cannot run as formulas', () => assert.equal(csv([['=1+1', 'a,b', 'say "hi"']]), `'=1+1,"a,b","say ""hi"""`))
test('a payday pays everyone in one transaction and each finds only their own', async () => {
  const c = createPublicClient({ transport: http('https://robinhood.drpc.org', { timeout: 8000, retryCount: 1 }) }), from = '0x000000000000000000000000000000000000dEaD'
  const team = Array.from({ length: 8 }, (_, i) => ({ id: createIdentity(), wei: parseEther('0.0' + (i + 1)) })), notes = team.map((t) => ({ wei: t.wei, s: deriveStealth(t.id.meta) })), tx = buildBatch(notes)
  const [b] = await c.request({ method: 'eth_simulateV1', params: [{ blockStateCalls: [{ stateOverrides: { [from]: { balance: '0x56bc75e2d63100000' } }, calls: [{ from, ...tx }, ...notes.map((n) => ({ from: n.s.address, to: from, value: '0x' + (n.wei * 9n / 10n).toString(16) }))] }] }, 'latest'] })
  assert.ok(b.calls.every((x) => x.status === '0x1'), 'the payday and every later spend succeed')
  const ev = parseAbiItem('event Announcement(uint256 indexed schemeId, address indexed stealthAddress, address indexed caller, bytes ephemeralPubKey, bytes metadata)')
  const seen = b.calls[0].logs.filter((l) => l.address.toLowerCase() === ANNOUNCER.toLowerCase()).map((l) => decodeEventLog({ abi: [ev], ...l }).args); assert.equal(seen.length, 8)
  for (const t of team) {
    const mine = seen.filter((a) => checkStealth({ viewKey: t.id.viewKey, spendPub: parseMeta(t.id.meta).spendPub }, { address: a.stealthAddress, ephemeralPub: a.ephemeralPubKey, viewTag: a.metadata.slice(0, 4) }))
    assert.equal(mine.length, 1); assert.equal(claimed(mine[0].metadata), t.wei); assert.equal(paidIn({ to: MULTICALL3, input: tx.data, value: 0n }, mine[0].stealthAddress), t.wei)
  }
})
test('a lying announcement is not counted as money', () => {
  const s = deriveStealth(me.meta); assert.equal(paidIn({ to: ANNOUNCER, input: '0x', value: 0n }, s.address), null)
  assert.equal(paidIn({ to: MULTICALL3, input: buildBatch([{ s: deriveStealth(me.meta), wei: 5n }]).data, value: 5n }, s.address), 0n)
})
test('the scanner reads the whole history and dates each payment', async () => {
  const r = await announcements(); assert.equal(r.official, true); assert.ok(r.list.length >= 2, String(r.list.length))
  const one = await inspect(r.list[0]); assert.ok(one.at > Date.parse('2026-04-30') && one.at < Date.now() + 6e4); console.log('notices', r.list.length, 'newest', new Date(one.at).toISOString(), 'verified', one.sure)
})
test('the chart backup passes known paths only', async () => {
  const get = async (url) => { const o = { headers: {}, setHeader(k, v) { this.headers[k] = v }, end(b) { this.body = b } }; o.statusCode = 200; await gecko({ url }, o); return o }
  for (const p of ['/api/gecko?path=../../secret', '/api/gecko?path=pools/0x12/trades', '/gecko/search/pools']) assert.equal((await get(p)).statusCode, 400)
  const r = await get('/api/gecko?path=pools/0x10cc6bd38112cac182db90b6a71d8bb5939526ba/ohlcv/minute&aggregate=15&limit=5'); assert.equal(r.statusCode, 200); assert.equal(JSON.parse(r.body).data.attributes.ohlcv_list.length, 5)
})
