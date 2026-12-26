// ERC-5564 stealth addresses, scheme 1 (secp256k1 with view tags).
// Everything here runs locally. Nothing in this file touches the network.
import { secp256k1 } from '@noble/curves/secp256k1'
import { keccak256, toHex, hexToBytes, bytesToHex, encodeFunctionData, decodeFunctionData, parseAbi, concatHex, numberToHex, pad, getAddress, isAddressEqual } from 'viem'
import { publicKeyToAddress, privateKeyToAddress } from 'viem/accounts'

const P = secp256k1.ProjectivePoint ?? secp256k1.Point
const N = secp256k1.CURVE.n
export const ANNOUNCER = '0x55649E01B5Df198D18D95b5cc5051630cfD45564'
export const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11'
export const SCHEME_ID = 1n

const randomKey = () => bytesToHex(secp256k1.utils.randomPrivateKey())
const pub = (priv) => bytesToHex(secp256k1.getPublicKey(hexToBytes(priv), true))
const pointAddress = (pt) => publicKeyToAddress(bytesToHex(pt.toRawBytes(false)))

export function createIdentity() {
  const spendKey = randomKey(), viewKey = randomKey()
  return { spendKey, viewKey, meta: metaAddress(pub(spendKey), pub(viewKey)) }
}
export const metaAddress = (spendPub, viewPub) => `st:eth:0x${spendPub.slice(2)}${viewPub.slice(2)}`

export function parseMeta(text) {
  const m = /^(?:st:[a-z0-9-]+:)?0x([0-9a-f]{66})([0-9a-f]{66})$/i.exec(text.trim())
  if (!m) throw new Error('That is not a stealth meta-address. It starts with st:eth:0x and has 132 hex characters after it.')
  for (const h of [m[1], m[2]]) {
    try { P.fromHex(h).assertValidity() } catch { throw new Error('This meta-address contains an invalid public key. Copy it again.') }
  }
  return { spendPub: `0x${m[1].toLowerCase()}`, viewPub: `0x${m[2].toLowerCase()}` }
}

// keccak256 of the compressed ECDH point
const sharedHash = (priv, pubHex) => keccak256(bytesToHex(secp256k1.getSharedSecret(hexToBytes(priv), pubHex.slice(2), true)))
const stealthPoint = (spendPub, hash) => P.fromHex(spendPub.slice(2)).add(P.BASE.multiply(BigInt(hash) % N))

/** Sender side: derive a one-time address only the receiver can spend from. */
export function deriveStealth(meta, ephemeralKey = randomKey()) {
  const { spendPub, viewPub } = parseMeta(meta)
  const hash = sharedHash(ephemeralKey, viewPub)
  return { address: pointAddress(stealthPoint(spendPub, hash)), ephemeralPub: pub(ephemeralKey), viewTag: hash.slice(0, 4) }
}

/** Receiver side, viewing key only: is this payment mine? */
export function checkStealth({ viewKey, spendPub }, { address, ephemeralPub, viewTag }) {
  let hash
  try { hash = sharedHash(viewKey, ephemeralPub) } catch { return false }
  if (viewTag && hash.slice(0, 4) !== viewTag.toLowerCase()) return false
  return isAddressEqual(pointAddress(stealthPoint(spendPub, hash)), address)
}

/** Receiver side, spending key required: private key of the one-time address. */
export function stealthPrivateKey({ viewKey, spendKey }, { address, ephemeralPub }) {
  const h = BigInt(sharedHash(viewKey, ephemeralPub)) % N
  const key = pad(numberToHex((BigInt(spendKey) + h) % N), { size: 32 })
  if (!isAddressEqual(privateKeyToAddress(key), address)) throw new Error('These keys do not control that address.')
  return key
}

/* Receipt: what the sender hands over when the chain cannot be scanned.
   Receipts made before the rename start with nightside1 and still work. */
export const encodeReceipt = (s) => `zpon1:${s.address}:${s.ephemeralPub}:${s.viewTag}`
export function decodeReceipt(line) {
  const m = /^(?:zpon1|nightside1):(0x[0-9a-f]{40}):(0x[0-9a-f]{66}):(0x[0-9a-f]{2})$/i.exec(line.trim())
  return m && { address: getAddress(m[1]), ephemeralPub: m[2].toLowerCase(), viewTag: m[3].toLowerCase() }
}

const announcerAbi = parseAbi(['function announce(uint256 schemeId, address stealthAddress, bytes ephemeralPubKey, bytes metadata)'])
const multicallAbi = parseAbi(['struct C { address target; bool allowFailure; uint256 value; bytes callData; }', 'function aggregate3Value(C[] calls) payable'])

// ERC-5564 metadata for native currency: view tag, 0xeeeeeeee, 0xEeee…EEeE, amount
const NATIVE = 'eeeeeeee' + 'ee'.repeat(20)
/** One transaction that pays and announces any number of one-time addresses. All of it happens or none does. */
export function buildBatch(notes) {
  const calls = notes.flatMap(({ s, wei }) => [
    { target: s.address, allowFailure: false, value: wei, callData: '0x' },
    { target: ANNOUNCER, allowFailure: false, value: 0n, callData: encodeFunctionData({ abi: announcerAbi, functionName: 'announce', args: [SCHEME_ID, s.address, s.ephemeralPub, concatHex([s.viewTag, '0x' + NATIVE, numberToHex(wei, { size: 32 })])] }) },
  ])
  return { to: MULTICALL3, value: toHex(notes.reduce((n, x) => n + x.wei, 0n)), data: encodeFunctionData({ abi: multicallAbi, functionName: 'aggregate3Value', args: [calls] }) }
}
export const buildPayment = (s, wei) => buildBatch([{ s, wei }])

/** The amount an announcement claims, or null when it is not about ETH. The sender writes it, so check it with paidIn. */
export const claimed = (metadata) => metadata.length === 116 && metadata.slice(4, 52).toLowerCase() === NATIVE ? BigInt('0x' + metadata.slice(52)) : null
/** ETH that a transaction really sent to an address, or null when this page cannot tell. */
export function paidIn(tx, address) {
  if (tx.to && isAddressEqual(tx.to, address)) return tx.value
  if (!tx.to || !isAddressEqual(tx.to, MULTICALL3)) return null
  try { return decodeFunctionData({ abi: multicallAbi, data: tx.input }).args[0].filter((c) => !c.allowFailure && isAddressEqual(c.target, address)).reduce((n, c) => n + c.value, 0n) } catch { return null }
}

/** Break an amount into round 1-2-5 notes so the total is not one recognisable number. */
export function splitNotes(wei, max = 6) {
  const notes = []
  let left = wei
  const steps = []
  for (let e = 20; e >= 14; e--) for (const k of [5n, 2n, 1n]) steps.push(k * 10n ** BigInt(e))
  for (const s of steps) while (left >= s && notes.length < max - 1) { notes.push(s); left -= s }
  if (left > 0n) notes.push(left)
  return notes
}
