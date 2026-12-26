import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { logo } from '../api/logo.js'
import { decodeReceipt, encodeReceipt, deriveStealth, createIdentity } from '../src/stealth.js'

test('every asset Pons lists has a bundled logo', async () => {
  const { quote_assets } = await (await fetch('https://launchapi.ponsfamily.com/v1/quote-assets')).json()
  const missing = quote_assets.filter((a) => a.pair_token !== 'ETH' && !existsSync(`public/logos/${a.pair_token.toLowerCase()}.webp`)).map((a) => a.symbol)
  assert.deepEqual(missing, []); assert.ok(existsSync(`public/logos/0x${'0'.repeat(40)}.webp`))
})
test('a Pons token logo comes from its own contract', async () => {
  const r = await logo('0x39dbed3a2bd333467115de45665cc57f813c4571'); assert.match(r.type, /^image\//); assert.ok(r.body.length > 200)
})
test('receipts from before the rename still decode', () => {
  const r = encodeReceipt(deriveStealth(createIdentity().meta)); assert.match(r, /^zpon1:/)
  assert.deepEqual(decodeReceipt(r.replace('zpon1', 'nightside1')), decodeReceipt(r)); assert.ok(decodeReceipt(r))
})
