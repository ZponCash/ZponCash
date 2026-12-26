// Withdraw from a one-time address: signing checked offline, amounts checked on live chain state. Sends nothing.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createPublicClient, http, parseTransaction, recoverTransactionAddress, parseEther } from 'viem'
import { createIdentity, deriveStealth, stealthPrivateKey } from '../src/stealth.js'
import { readTarget, planWithdraw, sendWithdraw } from '../src/withdraw.js'
const me = createIdentity(), s = deriveStealth(me.meta), key = stealthPrivateKey(me, s), to = '0x000000000000000000000000000000000000dEaD'
const fake = (balance) => ({ sent: null, getBalance: async () => balance, estimateGas: async () => 21_000n, getGasPrice: async () => 20_000_000n, getTransactionCount: async () => 0, async sendRawTransaction({ serializedTransaction }) { this.sent = serializedTransaction; return '0x' } })
test('it signs one transfer from the one-time address and never spends more than it holds', async () => {
  const c = fake(parseEther('0.001')), p = await planWithdraw(s.address, to, c); await sendWithdraw(key, p, c); const t = parseTransaction(c.sent)
  assert.equal(await recoverTransactionAddress({ serializedTransaction: c.sent }), s.address); assert.equal(t.chainId, 4663); assert.equal(t.to.toLowerCase(), to.toLowerCase()); assert.equal(t.value + t.gas * t.maxFeePerGas, parseEther('0.001')); assert.ok(t.value > parseEther('0.00099'))
})
test('it refuses dust, wrong keys and bad targets', async () => {
  await assert.rejects(planWithdraw(s.address, to, fake(1000n)), /not enough/); const c = fake(parseEther('1')); await assert.rejects(sendWithdraw(me.spendKey, await planWithdraw(s.address, to, c), c), /do not control/)
  for (const [t, re] of [[me.meta, /zpon.cash address/], ['0x12', /not a valid/], [s.address, /already on/], ['0x' + '0'.repeat(40), /lost/], ['0x5AAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', /not a valid/]]) assert.throws(() => readTarget(t, s.address), re, t)
})
test('the live chain accepts emptying a real address, as a dry run', async () => {
  const c = createPublicClient({ transport: http((process.env.TEST_SITE || 'https://zpon.cash') + '/rpc', { timeout: 12_000 }) }), { transactions } = await c.getBlock({ includeTransactions: true })
  let from; for (const t of transactions) if (await c.getBalance({ address: t.from }) > 10n ** 14n && !await c.getCode({ address: t.from })) { from = t.from; break }
  if (!from) return // a quiet block
  const p = await planWithdraw(from, to, c); console.log('would arrive', Number(p.value) / 1e18, 'held', Number(p.held) / 1e18); await c.call({ account: from, to, value: p.value, gas: p.gas, maxFeePerGas: p.maxFeePerGas, maxPriorityFeePerGas: 0n })
})
