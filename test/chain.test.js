// Read-only simulation against Robinhood Chain. Sends nothing.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createPublicClient, http, parseEther, decodeFunctionResult, encodeFunctionData, parseAbi } from 'viem'
import { createIdentity, deriveStealth, buildPayment, ANNOUNCER } from '../src/stealth.js'
const c = createPublicClient({ transport: http('https://robinhood.drpc.org', { timeout: 8000, retryCount: 1 }) })
const from = '0x000000000000000000000000000000000000dEaD'
test('payment + announcement simulate on chain 4663', async () => {
  assert.equal(await c.getChainId(), 4663)
  const s = deriveStealth(createIdentity().meta)
  const tx = buildPayment(s, parseEther('0.01'))
  const gas = await c.request({ method: 'eth_estimateGas', params: [{ from, ...tx }, 'latest', { [from]: { balance: '0x56bc75e2d63100000' } }] })
  console.log('gas', Number(gas)); assert.ok(Number(gas) > 50000)
  // short value must fail: the pair is atomic
  await assert.rejects(c.request({ method: 'eth_call', params: [{ from, ...tx, value: '0x1' }, 'latest', { [from]: { balance: '0x56bc75e2d63100000' } }] }))
})

test('end to end on live chain state: pay, announce, scan, spend', async () => {
  const { parseAbiItem, decodeEventLog } = await import('viem')
  const { checkStealth, stealthPrivateKey, parseMeta } = await import('../src/stealth.js')
  const { privateKeyToAccount } = await import('viem/accounts')
  const me = createIdentity(), s = deriveStealth(me.meta), wei = parseEther('0.01'), home = '0x00000000000000000000000000000000c0ffee42'
  // the stealth key must be able to sign for the one-time address
  const acct = privateKeyToAccount(stealthPrivateKey(me, s)); assert.equal(acct.address, s.address)
  const hex = (n) => '0x' + n.toString(16)
  const [blk] = await c.request({ method: 'eth_simulateV1', params: [{ blockStateCalls: [{ stateOverrides: { [from]: { balance: '0x56bc75e2d63100000' } }, calls: [
    { from, ...buildPayment(s, wei) },
    { from: acct.address, to: home, value: hex(wei / 2n) }, // spends money it only has if the first call worked
  ] }] }, 'latest'] })
  assert.deepEqual(blk.calls.map((x) => x.status), ['0x1', '0x1'])
  const log = blk.calls[0].logs.find((l) => l.address.toLowerCase() === ANNOUNCER.toLowerCase())
  const { args } = decodeEventLog({ abi: [parseAbiItem('event Announcement(uint256 indexed schemeId, address indexed stealthAddress, address indexed caller, bytes ephemeralPubKey, bytes metadata)')], ...log })
  const found = { address: args.stealthAddress, ephemeralPub: args.ephemeralPubKey, viewTag: args.metadata.slice(0, 4) }
  assert.ok(checkStealth({ viewKey: me.viewKey, spendPub: parseMeta(me.meta).spendPub }, found))
  assert.equal(BigInt('0x' + args.metadata.slice(-64)), wei)
  assert.equal(stealthPrivateKey(me, found), stealthPrivateKey(me, s))
})
