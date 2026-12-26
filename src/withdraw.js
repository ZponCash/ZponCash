// Empties a one-time address into a normal wallet. It is signed here, so the key never leaves the tab.
import { isAddress, isAddressEqual, getAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { rpc, chain } from './pons.js'

export function readTarget(text, from) {
  const t = text.trim(); if (/^st:/i.test(t)) throw new Error('That is a zpon.cash address. Withdraw to a normal wallet address, which is 0x and 40 characters.')
  if (!isAddress(t)) throw new Error('That is not a valid wallet address. Copy it again.')
  if (isAddressEqual(t, from)) throw new Error('That is the address the money is already on.')
  if (/^0x0{40}$/.test(t)) throw new Error('Money sent to that address is lost.'); return getAddress(t)
}
/** What would arrive. A little is held back for gas, and what gas does not use stays on the old address. */
export async function planWithdraw(from, to, c) {
  c ??= (await rpc()).c
  const [balance, units, price] = await Promise.all([c.getBalance({ address: from }), c.estimateGas({ account: from, to, value: 1n }).catch(() => { throw new Error('That address does not accept a plain ETH payment, or this one is empty.') }), c.getGasPrice()])
  const gas = units * 13n / 10n, maxFeePerGas = price * 2n, held = gas * maxFeePerGas, value = balance - held
  if (value <= 0n) throw new Error('There is not enough here to pay for gas.')
  return { from, to, value, held, gas, maxFeePerGas }
}
export async function sendWithdraw(key, p, c) {
  c ??= (await rpc()).c; const a = privateKeyToAccount(key); if (!isAddressEqual(a.address, p.from)) throw new Error('These keys do not control that address.')
  const nonce = await c.getTransactionCount({ address: p.from, blockTag: 'pending' })
  return c.sendRawTransaction({ serializedTransaction: await a.signTransaction({ type: 'eip1559', chainId: chain.id, to: p.to, value: p.value, gas: p.gas, maxFeePerGas: p.maxFeePerGas, maxPriorityFeePerGas: 0n, nonce }) })
}
