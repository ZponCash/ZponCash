// Runs real quotes against live chain state with eth_simulateV1. Sends nothing.
import test from 'node:test'
import assert from 'node:assert/strict'
import { quotes, approveData, erc20, ETH, USDG } from '../src/trade.js'
import { encodeFunctionData, parseEther } from 'viem'
const RPC = 'https://robinhood.drpc.org', user = '0x00000000000000000000000000000000c0ffee42', hex = (n) => '0x' + n.toString(16)
const NVDA = '0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC', TSLA = process.env.TSLA
const sim = async (calls) => { const j = await (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_simulateV1', params: [{ blockStateCalls: [{ stateOverrides: { [user]: { balance: hex(parseEther('10')) } }, calls }] }, 'latest'] }) })).json(); if (j.error) throw new Error(j.error.message); return j.result[0].calls }
const bal = (t) => ({ from: user, to: t, data: encodeFunctionData({ abi: erc20, functionName: 'balanceOf', args: [user] }) })
for (const [name, token] of [['NVDA', NVDA], ['USDG', USDG]]) test(`buy ${name} with ETH, then sell it back`, async () => {
  const buys = await quotes({ from: ETH, to: token, amount: parseEther('0.01'), user, slippageBps: 100 })
  console.log(name, buys.map((q) => `${q.via} out=${q.out} usd=${q.outUsd} via ${q.steps}`))
  for (const q of buys) {
    const b = await q.build(), [swap, after] = await sim([{ from: user, to: b.to, data: b.data, value: hex(b.value) }, bal(token)])
    assert.equal(swap.status, '0x1', q.via + ' buy: ' + JSON.stringify(swap.error)); assert.ok(BigInt(after.returnData) >= q.minOut, q.via + ' delivered at least the minimum')
  }
  const b = await buys[0].build(), amount = buys[0].minOut
  for (const s of await quotes({ from: token, to: ETH, amount, user, slippageBps: 100 })) {
    const x = await s.build(), r = await sim([{ from: user, to: b.to, data: b.data, value: hex(b.value) }, { from: user, to: token, data: approveData(x.spender, amount) }, { from: user, to: x.to, data: x.data, value: hex(x.value) }])
    console.log(' sell', s.via, r.map((c) => c.status), r[2].error?.message ?? ''); assert.equal(r[2].status, '0x1', s.via)
  }
})
