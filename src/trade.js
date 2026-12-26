// Swap quotes from two aggregators. Neither needs a key. The user's wallet signs; nothing here can move funds.
import { encodeFunctionData, parseAbi, getAddress, isAddressEqual } from 'viem'
export const ETH = '0x0000000000000000000000000000000000000000'
export const USDG = '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168'
export const WETH = '0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73'
const KYBER = 'https://aggregator-api.kyberswap.com/robinhood/api/v1', KNATIVE = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE'
const LIFI = 'https://li.quest/v1'
// Contracts each aggregator is allowed to send the user to. Anything else is refused.
export const ROUTERS = { KyberSwap: '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5', 'LI.FI': null }
export const erc20 = parseAbi(['function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)', 'function approve(address,uint256) returns (bool)', 'function decimals() view returns (uint8)', 'function symbol() view returns (string)', 'function name() view returns (string)'])
const get = async (url, opt) => { const r = await fetch(url, { signal: AbortSignal.timeout(12_000), ...opt }), j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error(j?.message || `The quote service answered ${r.status}.`); return j }

async function kyber({ from, to, amount, user, slippageBps }) {
  const a = (t) => isAddressEqual(t, ETH) ? KNATIVE : t
  const r = await get(`${KYBER}/routes?tokenIn=${a(from)}&tokenOut=${a(to)}&amountIn=${amount}`), s = r.data?.routeSummary
  if (!s) throw new Error(r.message || 'No route found.')
  return { via: 'KyberSwap', out: BigInt(s.amountOut), minOut: BigInt(s.amountOut) * BigInt(10000 - slippageBps) / 10000n, inUsd: +s.amountInUsd, outUsd: +s.amountOutUsd, gasUsd: +s.gasUsd, steps: s.route.flat().map((x) => x.exchange),
    async build() {
      if (!user) throw new Error('Connect a wallet first.')
      const b = (await get(`${KYBER}/route/build`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ routeSummary: s, sender: user, recipient: user, slippageTolerance: slippageBps, deadline: Math.floor(Date.now() / 1000) + 600 }) })).data
      if (!isAddressEqual(b.routerAddress, ROUTERS.KyberSwap)) throw new Error('KyberSwap returned an unexpected contract, so this was stopped.')
      return { to: getAddress(b.routerAddress), data: b.data, value: isAddressEqual(from, ETH) ? BigInt(amount) : 0n, spender: getAddress(b.routerAddress) }
    } }
}
async function lifi({ from, to, amount, user, slippageBps }) {
  const q = await get(`${LIFI}/quote?fromChain=4663&toChain=4663&fromToken=${from}&toToken=${to}&fromAmount=${amount}&fromAddress=${user || '0x000000000000000000000000000000000000dEaD'}&slippage=${slippageBps / 1e4}`), e = q.estimate
  return { via: 'LI.FI', out: BigInt(e.toAmount), minOut: BigInt(e.toAmountMin), inUsd: +e.fromAmountUSD, outUsd: +e.toAmountUSD, gasUsd: (e.gasCosts || []).reduce((n, g) => n + +g.amountUSD, 0), steps: [q.toolDetails?.name || q.tool],
    async build() {
      if (!user) throw new Error('Connect a wallet first.')
      const t = q.transactionRequest; if (+t.chainId !== 4663) throw new Error('LI.FI returned another network, so this was stopped.')
      if (!isAddressEqual(t.to, e.approvalAddress)) throw new Error('LI.FI returned an unexpected contract, so this was stopped.')
      const value = BigInt(t.value || 0); if (value > (isAddressEqual(from, ETH) ? BigInt(amount) : 0n)) throw new Error('LI.FI asked for more ETH than you entered, so this was stopped.')
      return { to: getAddress(t.to), data: t.data, value, spender: getAddress(e.approvalAddress) }
    } }
}
/** Quotes from both, best output first. */
export async function quotes(p) {
  const r = await Promise.allSettled([kyber(p), lifi(p)]), ok = r.filter((x) => x.status === 'fulfilled').map((x) => x.value).filter((q) => q.out > 0n).sort((a, b) => (a.minOut < b.minOut ? 1 : -1))
  if (!ok.length) throw new Error('No route for this pair and amount. Try a smaller amount or another token.')
  return ok
}
export const approveData = (spender, amount) => encodeFunctionData({ abi: erc20, functionName: 'approve', args: [spender, amount] })
