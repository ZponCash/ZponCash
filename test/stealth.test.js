import test from 'node:test'
import assert from 'node:assert/strict'
import { privateKeyToAddress } from 'viem/accounts'
import { createIdentity, deriveStealth, checkStealth, stealthPrivateKey, parseMeta, encodeReceipt, decodeReceipt, splitNotes } from '../src/stealth.js'

test('receiver can always find and spend what a sender derives', () => {
  for (let i = 0; i < 150; i++) {
    const me = createIdentity(), s = deriveStealth(me.meta)
    const { spendPub } = parseMeta(me.meta)
    assert.ok(checkStealth({ viewKey: me.viewKey, spendPub }, s))
    assert.equal(privateKeyToAddress(stealthPrivateKey(me, s)), s.address)
  }
})
test('someone else cannot see or spend it, with or without the view tag', () => {
  const me = createIdentity(), other = createIdentity(), s = deriveStealth(me.meta)
  const o = { viewKey: other.viewKey, spendPub: parseMeta(other.meta).spendPub }
  assert.equal(checkStealth(o, s), false)
  assert.equal(checkStealth(o, { ...s, viewTag: null }), false)
  assert.throws(() => stealthPrivateKey(other, s))
})
test('every payment gets a different address', () => {
  const me = createIdentity()
  assert.equal(new Set(Array.from({ length: 50 }, () => deriveStealth(me.meta).address)).size, 50)
})
test('receipts round-trip and bad input is refused', () => {
  const s = deriveStealth(createIdentity().meta)
  assert.deepEqual(decodeReceipt(encodeReceipt(s)), s)
  assert.equal(decodeReceipt('nope'), null)
  assert.throws(() => parseMeta('0x1234'))
  assert.throws(() => parseMeta('st:eth:0x' + 'ff'.repeat(66)))
})
test('notes always add up to the amount', () => {
  for (const w of [1n, 10n ** 18n, 1370000000000000000n, 123456789012345678n, 987654321n * 10n ** 12n]) {
    const n = splitNotes(w)
    assert.equal(n.reduce((a, b) => a + b, 0n), w); assert.ok(n.length <= 6)
  }
})
