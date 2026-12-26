// Wallet connection: EIP-6963 discovery with a window.ethereum fallback. No keys pass through here.
import { el, short, copy, toast } from './ui.js'
import { chain } from './pons.js'
import { walletLink } from './links.js'
import './wallet.css'
const ID = '0x' + chain.id.toString(16), REM = 'ns-wallet', found = new Map(), subs = new Set()
export const wallet = { account: null, chainId: null, provider: null, name: '', get ready() { return !!this.account && this.chainId === chain.id } }
export const onWallet = (f) => { subs.add(f); f(wallet); return () => subs.delete(f) }
const emit = () => subs.forEach((f) => f(wallet))
const remember = (v) => { try { v ? localStorage.setItem(REM, v) : localStorage.removeItem(REM) } catch { /* storage off */ } }
const recalled = () => { try { return localStorage.getItem(REM) } catch { return null } }

let unbind = () => {}
function bind(p) {
  unbind()
  const acc = ([a]) => { wallet.account = a || null; if (!a) remember(null); emit() }, ch = (c) => { wallet.chainId = Number(c); emit() }
  p.on?.('accountsChanged', acc); p.on?.('chainChanged', ch); unbind = () => { p.removeListener?.('accountsChanged', acc); p.removeListener?.('chainChanged', ch) }
}
async function attach({ info, provider }, silent) {
  const accts = await provider.request({ method: silent ? 'eth_accounts' : 'eth_requestAccounts' }); if (!accts?.length) return false
  Object.assign(wallet, { provider, name: info.name, account: accts[0], chainId: Number(await provider.request({ method: 'eth_chainId' })) }); bind(provider); remember(info.rdns); emit(); return true
}
addEventListener('eip6963:announceProvider', (e) => { const d = e.detail; if (!d?.info?.rdns || found.has(d.info.rdns)) return; found.set(d.info.rdns, d); if (!wallet.account && recalled() === d.info.rdns) attach(d, true).catch(() => {}); if (dlg?.open) draw() })
dispatchEvent(new Event('eip6963:requestProvider'))
const options = () => found.size || !window.ethereum ? [...found.values()] : [{ info: { name: window.ethereum.isMetaMask ? 'MetaMask' : 'Browser wallet', rdns: 'injected' }, provider: window.ethereum }]
if (recalled() === 'injected') setTimeout(() => { const o = options()[0]; if (!wallet.account && o) attach(o, true).catch(() => {}) }, 300)

export async function ensureChain() {
  const p = wallet.provider; if (!p) throw new Error('Connect a wallet first.')
  if (await p.request({ method: 'eth_chainId' }) === ID) { wallet.chainId = chain.id; return }
  try { await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: ID }] }) }
  catch (e) { if (e.code !== 4902 && e?.data?.originalError?.code !== 4902) throw e; await p.request({ method: 'wallet_addEthereumChain', params: [{ chainId: ID, chainName: chain.name, nativeCurrency: chain.nativeCurrency, rpcUrls: chain.rpcUrls.default.http, blockExplorerUrls: [chain.blockExplorers.default.url] }] }) }
  if (await p.request({ method: 'eth_chainId' }) !== ID) throw new Error('Your wallet is still on another network. Switch it to Robinhood Chain and try again.')
  wallet.chainId = chain.id; emit()
}
export async function sendTx({ to, data, value = 0n }) { await ensureChain(); return wallet.provider.request({ method: 'eth_sendTransaction', params: [{ from: wallet.account, to, data, value: '0x' + BigInt(value).toString(16) }] }) }
export const declined = (e) => e?.code === 4001 || /user (rejected|denied)/i.test(e?.message || '')
export function disconnect() { wallet.provider?.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] }).catch(() => {}); unbind(); Object.assign(wallet, { account: null, provider: null, chainId: null, name: '' }); remember(null); emit() }

/* ---------- dialog ---------- */
let dlg, waiters = []
const done = (ok) => { waiters.splice(0).forEach((f) => f(ok)) }
function draw(msg) {
  const o = options(), phone = matchMedia('(pointer: coarse)').matches
  const body = wallet.account
    ? [el('h3', { id: 'wName' }, wallet.name), el('p', { class: 'w-addr' }, wallet.account), wallet.chainId !== chain.id && el('button', { class: 'w-btn main', onclick: () => ensureChain().then(() => draw(), (e) => draw(declined(e) ? 'You kept the current network.' : e.message)) }, 'Switch to Robinhood Chain'),
        el('div', { class: 'w-row' }, el('button', { class: 'w-btn', onclick: () => copy(wallet.account, 'Address') }, 'Copy address'), el('a', { class: 'w-btn', target: '_blank', rel: 'noreferrer', href: `${chain.blockExplorers.default.url}/address/${wallet.account}` }, 'View on explorer'), el('button', { class: 'w-btn', onclick() { disconnect(); dlg.close(); toast('Wallet disconnected') } }, 'Disconnect'))]
    : [el('h3', { id: 'wName' }, 'Connect a wallet'), o.length ? el('p', {}, 'zpon.cash sees your public address and asks before every transaction.') : el('p', {}, phone ? 'This browser has no wallet. Open this page inside your wallet app instead. If it is a payment, MetaMask’s link service will see the address and amount.' : 'No wallet was found in this browser. Install one, then reload the page.'),
        ...o.map((w) => el('button', { class: 'w-opt', async onclick(e) { const b = e.currentTarget; b.disabled = true; b.lastChild.textContent = 'Check your wallet'; try { if (await attach(w)) { await ensureChain().catch(() => {}); dlg.close(); toast(`Connected ${short(wallet.account)}`); done(true) } } catch (x) { draw(declined(x) ? 'You declined the connection.' : x.message) } } }, /^data:image\//.test(w.info.icon || '') ? el('img', { src: w.info.icon.trim(), alt: '', width: 30, height: 30 }) : el('i'), el('b', {}, w.info.name), el('span', {}, 'Connect'))),
        !o.length && el('div', { class: 'w-row' }, phone ? [el('a', { class: 'w-btn main', href: walletLink(location.href) }, 'Open in MetaMask'), el('button', { class: 'w-btn', onclick: () => copy(location.href, 'Link') }, 'Copy link for another wallet')] : [el('a', { class: 'w-btn', target: '_blank', rel: 'noreferrer', href: 'https://metamask.io/download' }, 'Get MetaMask'), el('a', { class: 'w-btn', target: '_blank', rel: 'noreferrer', href: 'https://rabby.io' }, 'Get Rabby')])]
  dlg.replaceChildren(el('div', { class: 'w-in' }, ...body.flat().filter(Boolean), msg && el('p', { class: 'w-err', role: 'alert' }, msg), el('button', { class: 'w-btn', onclick: () => dlg.close() }, 'Close')))
}
/** Opens the wallet dialog. Resolves true once connected. */
export function openWallet() {
  if (!dlg) { dlg = el('dialog', { class: 'w-dlg', 'aria-labelledby': 'wName' }); document.body.append(dlg); dlg.addEventListener('close', () => done(false)); dlg.addEventListener('click', (e) => e.target === dlg && dlg.close()) }
  dispatchEvent(new Event('eip6963:requestProvider')); draw(); if (!dlg.open) dlg.showModal(); return new Promise((r) => waiters.push(r))
}
export function walletButton(node) { node.addEventListener('click', () => openWallet()); onWallet((w) => { node.textContent = !w.account ? 'Connect wallet' : w.chainId !== chain.id ? 'Wrong network' : w.account.slice(0, 6) + '…' + w.account.slice(-4); node.classList.toggle('is-on', w.ready) }) }
