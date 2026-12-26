import { parseEther, formatEther, bytesToHex, isAddressEqual } from 'viem'
import { secp256k1 } from '@noble/curves/secp256k1'
import { privateKeyToAddress } from 'viem/accounts'
import { createIdentity, deriveStealth, checkStealth, stealthPrivateKey, parseMeta, encodeReceipt, decodeReceipt, buildBatch, splitNotes, metaAddress } from './stealth.js'
import { pons, announcements, inspect, balanceOf, chain, rpc } from './pons.js'
import { live as LIVE } from './live.js'
import { initRoute } from './route.js'
import { wallet, openWallet, sendTx, declined } from './wallet.js'
import { readTarget, planWithdraw, sendWithdraw } from './withdraw.js'
import { $, $$, el, toast, copy, save, short } from './ui.js'

export const S = { me: null, saved: true, fee: null, feeSaved: true, notes: [], apiBusy: false }
const subs = new Set()
/** Runs f now and whenever the keys in this tab change. */
export const onKeys = (f) => { subs.add(f); f(S.me) }
const setMe = (me, saved) => { S.me = me; S.saved = saved; subs.forEach((f) => f(me)) }
export const amountOf = (t) => { const s = t.trim().replace(',', '.'); if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) throw new Error('Enter an amount in ETH, like 0.05.'); const w = parseEther(s); if (w <= 0n) throw new Error('Enter an amount above zero.'); return w }
export const field = (label, input, hint) => el('label', { class: 'field' }, el('span', {}, label), input, hint && el('small', {}, hint))
export const kv = (rows) => el('dl', { class: 'kv' }, rows.map(([k, v, c]) => el('div', {}, el('dt', {}, k), el('dd', { class: c }, v))))
export const err = (box, e) => box.replaceChildren(el('p', { class: 'err' }, e.name === 'TimeoutError' ? 'That took too long. Check your connection and try again.' : e.shortMessage || e.message))
export const link = (href, text) => el('a', { href, target: '_blank', rel: 'noreferrer' }, text)
addEventListener('beforeunload', (e) => { if (!S.saved || !S.feeSaved) e.preventDefault() })

/* ---------- Receive ---------- */
export function keyButtons() {
  const file = el('input', { type: 'file', accept: '.json,application/json', class: 'sr', tabindex: -1, 'aria-label': 'Key file', async onchange(e) {
    try {
      const j = JSON.parse(await e.target.files[0].text()), sp = secp256k1.getPublicKey(j.spendKey.slice(2), true), vp = secp256k1.getPublicKey(j.viewKey.slice(2), true)
      setMe({ spendKey: j.spendKey, viewKey: j.viewKey, meta: metaAddress(bytesToHex(sp), bytesToHex(vp)) }, true); toast('Keys loaded')
    } catch { toast('That file does not contain zpon.cash keys.') } } })
  return [el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn main', onclick: () => setMe(createIdentity(), false) }, 'Make my keys'), el('button', { type: 'button', class: 'btn soft', onclick: () => file.click() }, 'Load saved keys')), file]
}
export const saveKeys = async () => { const me = S.me; if (await save('zpon-keys.json', { note: 'Anyone with spendKey can take your funds.', ...me }) && S.me === me) setMe(me, true) }
function receive() {
  const p = $('#p-receive'), me = S.me
  const left = !me
    ? el('div', {}, el('h3', {}, 'Make a private address'), el('p', {}, 'You get one address to share. Each person who pays you with it lands on a different address on chain.'),
        ...keyButtons())
    : el('div', {}, el('h3', {}, 'Share this address'), el('p', {}, 'It is safe to post in public. It is not a normal wallet address, so senders paste it into Send here or into another ERC-5564 app.'),
        el('p', { class: 'code', id: 'meta' }, me.meta),
        el('div', { class: 'row' }, el('button', { class: 'btn main', onclick: () => copy(me.meta, 'Address') }, 'Copy address'),
          el('button', { class: 'btn soft', onclick: saveKeys }, S.saved ? 'Save keys again' : 'Save keys')),
        !S.saved && el('p', { class: 'warn' }, 'Save your keys before you share the address. Without the file, nobody can recover what is sent to it.'))
  const keys = (label, val, hint) => { const code = el('dd', { class: 'm' }, '•'.repeat(24)); let on = false
    return el('div', {}, el('dt', {}, label, el('br'), el('small', {}, hint)), el('div', {}, code, el('div', { class: 'row', style: 'margin-top:4px' }, el('button', { class: 'btn soft sm', onclick(e) { on = !on; code.textContent = on ? val : '•'.repeat(24); e.target.textContent = on ? 'Hide' : 'Show' } }, 'Show'), el('button', { class: 'btn soft sm', onclick: () => copy(val, label) }, 'Copy')))) }
  const right = me ? el('div', {}, el('h3', {}, 'Your two keys'), el('dl', { class: 'kv' }, keys('Viewing key', me.viewKey, 'Finds payments. Can be shared.'), keys('Spending key', me.spendKey, 'Moves funds. Never share it.')))
    : el('div', {}, el('h3', {}, 'What happens'), el('ol', { class: 'steps' }, el('li', {}, el('span', {}, el('b', {}, 'You share one address. '), 'It holds two public keys.')), el('li', {}, el('span', {}, el('b', {}, 'They pay a new one. '), 'Their browser derives it from your keys and a random number.')), el('li', {}, el('span', {}, el('b', {}, 'You scan and spend. '), 'Your viewing key finds it. Your spending key unlocks it.'))))
  p.replaceChildren(el('div', { class: 'duo' }, left, right))
}

/* ---------- Send ---------- */
function send() {
  const p = $('#p-send'), out = el('div', { 'aria-live': 'polite' }), side = el('div', {})
  const to = el('textarea', { class: 'in', id: 'sendTo', spellcheck: 'false', placeholder: 'st:eth:0x…' }), amt = el('input', { class: 'in mono', inputmode: 'decimal', placeholder: '0.05', autocomplete: 'off' }), split = el('input', { type: 'checkbox', id: 'split' })
  function make(e) {
    e.preventDefault(); out.replaceChildren()
    try {
      const { spendPub } = parseMeta(to.value); void spendPub
      const wei = amountOf(amt.value)
      S.notes = (split.checked ? splitNotes(wei) : [wei]).map((w) => ({ wei: w, s: deriveStealth(to.value), tx: null })); list()
    } catch (x) { err(out, x) }
  }
  function list() {
    out.replaceChildren(el('div', { style: 'margin-top:20px' }, S.notes.map((n) => payRow(n))),
      el('p', { style: 'margin-top:12px;font-size:14px' }, S.notes.length > 1 ? 'Pay these at different times. Sent together, they are easy to add back up.' : 'The receiver can find this by scanning. A receipt makes it instant.'))
  }
  p.replaceChildren(el('div', { class: 'duo' }, el('form', { onsubmit: make, novalidate: true }, el('h3', {}, 'Send privately'), field('Their zpon.cash address', to), field('Amount in ETH', amt),
    el('label', { class: 'row', for: 'split' }, split, 'Split into round notes'), el('div', { class: 'row' }, el('button', { class: 'btn main' }, 'Make one-time address'), el('button', { type: 'button', class: 'btn soft', onclick() { to.value = createIdentity().meta; amt.value ||= '1.37'; split.checked = true; make(new Event('x')); $$('.note button', out).forEach((b) => b.remove()); $$('.note .row', out).forEach((r) => r.append('Example')); to.value = '' } }, 'Show an example')), out), side))
  initRoute(side)
}
/** Checks the balance, then asks the wallet to sign one transaction for these notes. */
async function payNotes(notes) {
  if (!wallet.account && !await openWallet()) throw new Error('Connect a wallet to pay.')
  const need = notes.reduce((n, x) => n + x.wei, 0n), have = await balanceOf(wallet.account).catch(() => null)
  if (have != null && have <= need) throw new Error(`This wallet holds ${formatEther(have)} ETH on Robinhood Chain. The payment needs ${formatEther(need)} ETH plus gas.`)
  return sendTx(buildBatch(notes))
}
/** A pay button that reports what the chain says, not only that the wallet accepted it. */
export function payButton(notes, label, box, small, onPaid) {
  const done = notes.every((n) => n.tx), b = el('button', { type: 'button', class: 'btn main' + (small ? ' sm' : ''), disabled: done, async onclick() {
    b.disabled = true; b.textContent = 'Check your wallet'; box.replaceChildren(); let tx
    try { tx = await payNotes(notes) } catch (x) { b.disabled = false; b.textContent = label; return err(box, declined(x) ? new Error('You declined it in your wallet. Nothing was sent.') : x) }
    for (const n of notes) n.tx = tx
    const see = () => link(`${chain.blockExplorers.default.url}/tx/${tx}`, 'See the transaction'), tell = (c, t) => box.replaceChildren(el('p', { class: c }, t + ' ', see())); b.textContent = 'Sent'; tell('', 'Sent. Waiting for the chain to confirm it…')
    try { const { c } = await rpc(), r = await c.waitForTransactionReceipt({ hash: tx, timeout: 90_000 }); if (r.status === 'success') { b.textContent = 'Paid'; tell('good', 'Paid and confirmed on chain.'); onPaid?.(tx) } else { for (const n of notes) n.tx = null; b.disabled = false; b.textContent = label; tell('err', 'The chain rejected it, so no payment was made.') } }
    catch { tell('warn', 'It was sent, but this page could not confirm it. Check it before paying again.') } } }, done ? 'Paid' : label)
  return b
}
export function payRow(n, name) {
  const m = el('div', { style: 'grid-column:1/-1' })
  return el('div', { class: 'note' }, el('b', {}, `${formatEther(n.wei)} ETH`), el('code', { title: n.s.address }, name || n.s.address), el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn soft sm', onclick: () => copy(encodeReceipt(n.s), 'Receipt') }, 'Copy receipt'), payButton([n], 'Pay', m, true)), m)
}

/* ---------- Withdraw ---------- */
function withdrawBox(a, box, onDone) {
  const to = el('input', { class: 'in mono', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: '0x…' }), out = el('div', { 'aria-live': 'polite' })
  const review = el('button', { class: 'btn main' }, 'Review'); to.addEventListener('input', () => out.replaceChildren())
  async function plan(e) {
    e.preventDefault(); out.replaceChildren(); review.disabled = true; review.textContent = 'Checking…'
    try {
      const p = await planWithdraw(a.address, readTarget(to.value, a.address)); if (readTarget(to.value, a.address) !== p.to) return
      const go = el('button', { type: 'button', class: 'btn main', async onclick() {
        go.disabled = true; to.disabled = true; go.textContent = 'Sending…'; msg.replaceChildren(); let tx
        try { tx = await sendWithdraw(stealthPrivateKey(S.me, a), p) } catch (x) { go.disabled = to.disabled = false; go.textContent = 'Withdraw now'; return err(msg, x) }
        const tell = (c, t) => msg.replaceChildren(el('p', { class: c, style: 'margin-top:12px' }, t + ' ', link(`${chain.blockExplorers.default.url}/tx/${tx}`, 'See the transaction'))); go.textContent = 'Sent'; tell('', 'Sent. Waiting for the chain to confirm it…')
        try { const { c } = await rpc(), r = await c.waitForTransactionReceipt({ hash: tx, timeout: 90_000 }); if (r.status !== 'success') throw 0; tell('good', `${eth(p.value)} arrived.`); go.remove(); onDone?.() } catch (x) { tell('warn', x === 0 ? 'The chain rejected it. The money is still here.' : 'It was sent, but this page could not confirm it. Check it before trying again.') } } }, 'Withdraw now'), msg = el('div', {})
      const same = a.from && isAddressEqual(a.from, p.to)
      out.replaceChildren(kv([['Arrives', eth(p.value)], ['Held for gas', `Up to ${(+formatEther(p.held)).toFixed(8)} ETH`], ['To', p.to, 'm']]), el('p', { class: 'warn' }, same ? 'This wallet made the payment. Sending it back shows everyone that you two are connected.' : 'Everyone will see this one-time address pay that wallet. Use one that is not known as yours, and do not reuse it for the next payment.'), el('div', { class: 'row' }, go), msg)
    } catch (x) { err(out, x) } finally { review.disabled = false; review.textContent = 'Review' }
  }
  box.replaceChildren(el('form', { onsubmit: plan, novalidate: true }, field('Withdraw to', to, 'A normal wallet address. This payment pays its own gas.'), el('div', { class: 'row' }, review)), out); to.focus()
}

/* ---------- Scan ---------- */
/** Every payment the viewing key can find, with the amount and date read from the chain. */
export async function findPayments({ viewKey, meta }, onProgress) {
  const keys = { viewKey, spendPub: parseMeta(meta).spendPub }, r = await announcements(onProgress), mine = r.list.filter((a) => checkStealth(keys, a)), list = []
  for (let i = 0; i < mine.length; i += 8) list.push(...await Promise.all(mine.slice(i, i + 8).map(inspect)))
  return { list, checked: r.list.length, official: r.official }
}
export const eth = (w) => w == null ? 'Unknown amount' : `${(+formatEther(w)).toLocaleString('en-US', { maximumFractionDigits: 6 })} ETH`, day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
export const SHORT = 'This connection cannot reach the official Robinhood Chain node, so only the last 12 minutes could be read. For older payments, paste the receipt in Scan.'
let fillScan = () => {}
function scan() {
  const p = $('#p-scan'), out = el('div', { 'aria-live': 'polite' }), vk = el('input', { class: 'in mono', type: 'password', autocomplete: 'off', placeholder: '0x…' }), meta = el('input', { class: 'in mono', autocomplete: 'off', spellcheck: 'false', placeholder: 'st:eth:0x…' }), rec = el('textarea', { class: 'in', spellcheck: 'false', placeholder: 'zpon1:0x…' })
  fillScan = () => { if (S.me) { vk.value = S.me.viewKey; meta.value = S.me.meta } }; fillScan()
  const who = () => { const { spendPub } = parseMeta(meta.value); if (!/^0x[0-9a-f]{64}$/i.test(vk.value.trim())) throw new Error('A viewing key is 0x followed by 64 hex characters.'); return { viewKey: vk.value.trim(), spendPub } }
  function show(mine, checked, where) {
    out.replaceChildren(el('p', { class: mine.length ? 'good' : '', style: 'margin-top:16px' }, !checked ? `There are no ${where}.` : `${mine.length} of ${checked} ${where} ${mine.length === 1 ? 'is' : 'are'} yours.`), ...mine.map((a) => { const b = el('b', {}, a.at ? eth(a.wei) : '…'), k = el('div', { style: 'grid-column:1/-1' }), how = el('div', { style: 'grid-column:1/-1' })
      if (a.at) k.append(el('p', { style: 'font-size:14px' }, `${a.sure ? 'Received' : 'The sender says they paid this. Check the transaction.'} ${day(a.at)}. ${a.left ? eth(a.left) + ' is still there.' : 'Nothing is left there.'} `, link(`${chain.blockExplorers.default.url}/tx/${a.tx}`, 'See the transaction')))
      else balanceOf(a.address).then((v) => b.textContent = eth(v), () => b.textContent = 'Balance unavailable')
      return el('div', { class: 'note' }, b, el('code', { title: a.address }, a.address), el('div', { class: 'row' }, S.me?.viewKey === vk.value.trim() && a.left !== 0n && el('button', { class: 'btn main sm', type: 'button', onclick: () => withdrawBox(a, how) }, 'Withdraw'), S.me?.viewKey === vk.value.trim() && el('button', { class: 'btn soft sm', type: 'button', onclick() { try { const key = stealthPrivateKey(S.me, a); copy(key, 'Private key').then((done) => { how.replaceChildren(el('p', { style: 'font-size:14px' }, 'Import it into a wallet to spend. The balance pays its own gas.'), done ? '' : el('p', { class: 'code' }, key)) }) } catch (x) { err(how, x) } } }, 'Copy its private key')), k, how) }))
  }
  const btn = el('button', { class: 'btn main', type: 'button', async onclick() {
    try { who() } catch (x) { return err(out, x) }
    btn.disabled = true; btn.textContent = 'Scanning…'; out.replaceChildren()
    try { who(); const r = await findPayments({ viewKey: vk.value.trim(), meta: meta.value }, (f) => btn.textContent = `Scanning ${Math.round(f * 100)}%`); show(r.list, r.checked, r.official ? 'payment notices on the chain' : 'notices from the last 12 minutes')
      if (!r.official) out.append(el('p', { class: 'warn' }, SHORT)) }
    catch (x) { err(out, x) } finally { btn.disabled = false; btn.textContent = 'Scan the chain' } } }, 'Scan the chain')
  p.replaceChildren(el('div', { class: 'duo' }, el('div', {}, el('h3', {}, 'Find what is yours'), el('p', {}, 'Matching happens in this tab and the viewing key never leaves it. To show balances, the page asks an RPC server about the addresses it finds.'), field('Your zpon.cash address', meta), field('Viewing key', vk), el('div', { class: 'row' }, btn)),
    el('div', {}, el('h3', {}, 'Have a receipt?'), el('p', {}, 'Paste what the sender gave you, one per line.'), field('Receipts', rec), el('div', { class: 'row' }, el('button', { class: 'btn soft', type: 'button', onclick() { try { const L = rec.value.split('\n').filter((x) => x.trim()), d = L.map(decodeReceipt); if (!L.length) throw new Error('Paste a receipt first.'); if (d.includes(null)) throw new Error('One of these is not a zpon.cash receipt. Each starts with zpon1:0x.'); const keys = who(); show(d.filter((a) => checkStealth(keys, a)), d.length, d.length === 1 ? 'receipt' : 'receipts') } catch (x) { err(out, x) } } }, 'Check receipts')), out)))
}

/* ---------- Launch ---------- */
/** Redraw the logo at 1024 px or less. Pons does the same, and this drops photo metadata before upload. */
async function cleanImage(file) {
  let bmp; try { bmp = await createImageBitmap(file) } catch { throw new Error('That image could not be read. Use a PNG, JPEG or WebP.') }
  const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height)), c = el('canvas', { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) })
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  const png = c.toDataURL('image/png'); return png.length < 3e6 ? png : c.toDataURL('image/jpeg', .9)
}
function launch() {
  const p = $('#p-launch'), out = el('div', { 'aria-live': 'polite' }), rec = el('div', {}), fee = el('div', {}), stat = el('p', {}, 'Checking whether Pons is accepting launches…')
  const name = el('input', { class: 'in', maxlength: 32, autocomplete: 'off', oninput: record }), sym = el('input', { class: 'in mono', maxlength: 10, autocomplete: 'off', style: 'text-transform:uppercase', oninput: record }), logo = el('input', { class: 'in', type: 'file', accept: 'image/png,image/jpeg,image/webp' }), pair = el('select', { class: 'in', onchange: record }, el('option', { value: 'ETH' }, 'ETH')), tax = el('input', { class: 'in mono', inputmode: 'decimal', value: '0' }), key = el('input', { class: 'in mono', type: 'password', autocomplete: 'off', placeholder: 'pons_live_…' })
  function record() {
    rec.replaceChildren(el('h3', {}, 'What the chain will show'), kv([
      ['Token', `${name.value || 'Your token'} (${(sym.value || 'SYMBOL').toUpperCase()})`], ['Priced in', pair.selectedOptions[0].textContent],
      ['Deployed by', LIVE.status ? `A Pons wallet, such as ${short(LIVE.status.deployers[0])}` : 'A Pons wallet'], ['Gas and fee paid by', 'Pons'],
      ['Creator fees go to', S.fee ? short(S.fee.address) : 'The wallet that owns your API key'], ['Your main wallet', el('span', {}, el('span', { class: 'redact', 'aria-hidden': 'true' }, 'not recorded'), el('span', { class: 'sr' }, 'Not recorded'))]]),
      el('p', { style: 'margin-top:12px;font-size:14.5px' }, 'This holds only while the fee wallet stays separate. Move its earnings to a known wallet and the two are linked.'))
  }
  function feeBox() {
    fee.replaceChildren(S.fee ? el('div', {}, el('p', { class: 'code' }, S.fee.address), el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn soft sm', onclick: () => copy(S.fee.key, 'Private key') }, 'Copy private key'), el('button', { type: 'button', class: 'btn soft sm', async onclick() { if (await save('zpon-fee-wallet.json', { note: 'Anyone with this key can take the creator fees.', address: S.fee.address, privateKey: S.fee.key })) { S.feeSaved = true; feeBox() } } }, S.feeSaved ? 'Saved' : 'Save it')))
      : el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { type: 'button', class: 'btn soft sm', onclick() { const k = bytesToHex(secp256k1.utils.randomPrivateKey()); S.fee = { key: k, address: privateKeyToAddress(k) }; S.feeSaved = false; feeBox(); record() } }, 'Make a fee wallet')))
  }
  async function body() {
    const n = name.value.trim(), s = sym.value.trim().toUpperCase(), f = logo.files[0], t = Number(tax.value)
    if (!/^[\p{L}\p{N}]+( [\p{L}\p{N}]+)*$/u.test(n)) throw new Error('Names can use letters, digits and single spaces, up to 32 characters.')
    if (!/^[A-Z0-9]{1,10}$/.test(s)) throw new Error('Symbols can use letters and digits, up to 10 characters.')
    if (!f) throw new Error('Add a logo.'); if (f.size > 5 * 1024 * 1024) throw new Error('The logo is over 5 MB. Use a smaller one.')
    if (!(t >= 0 && t <= 10)) throw new Error('The creator tax can be 0 to 10 percent.')
    if (!/^pons_live_\S+$/.test(key.value.trim())) throw new Error('Paste your Pons API key. It starts with pons_live_.')
    const image = await cleanImage(f)
    return { name: n, symbol: s, image_base64: image, pair_token: pair.value, creator_tax_bps: Math.round(t * 100) }
  }
  const dry = el('button', { type: 'button', class: 'btn main', onclick: () => run(true) }, 'Dry run'), go = el('button', { type: 'button', class: 'btn soft', onclick: () => run(false) }, 'Launch for real')
  let armed = false, idem = null, armT
  async function run(preview) {
    if (S.apiBusy) return; out.replaceChildren(); let b; try { b = await body() } catch (x) { return err(out, x) }
    if (!preview && !armed) { armed = true; go.textContent = `Launch ${b.symbol} permanently`; clearTimeout(armT); armT = setTimeout(() => { armed = false; go.textContent = 'Launch for real' }, 8000); return out.replaceChildren(el('p', { class: 'warn' }, 'A launch is public and cannot be undone. Press again to confirm.')) }
    armed = false; clearTimeout(armT); go.textContent = 'Launch for real'; S.apiBusy = true; dry.disabled = go.disabled = true
    const k = key.value.trim(), say = (t) => out.replaceChildren(el('p', { style: 'margin-top:14px' }, t))
    try {
      if (preview) { say('Simulating…'); const r = await pons('/launches/preview', { key: k, body: b }); out.replaceChildren(el('p', { class: 'good', style: 'margin-top:14px' }, 'The dry run passed. Nothing was spent.'), r.predicted_token && kv([['Example token', r.predicted_token, 'm']])) }
      else {
        idem ??= crypto.randomUUID(); say('Sending to Pons…'); let r = await pons('/launches', { key: k, body: b, idempotency: idem })
        const end = Date.now() + 180_000
        while (!['confirmed', 'failed', 'expired'].includes(r.status) && Date.now() < end) { say(r.held_for_gas ? 'Waiting for gas to come down…' : r.status === 'submitted' ? 'Sent. Waiting for the block…' : 'In the queue…'); await new Promise((o) => setTimeout(o, Math.max(1000, r.poll_after_ms || 2000))); r = await pons(`/launches/${encodeURIComponent(r.id)}`, { key: k }) }
        if (r.status === 'confirmed') { idem = null; out.replaceChildren(el('p', { class: 'good', style: 'margin-top:14px' }, `${b.symbol} is live.`), kv([['Token', r.token, 'm'], ['Transaction', link(`${chain.blockExplorers.default.url}/tx/${r.tx_hash}`, short(r.tx_hash)), 'm']])) }
        else if (r.status === 'failed' || r.status === 'expired') { idem = null; throw new Error(`The launch ${r.status === 'expired' ? 'expired before it was sent' : 'failed' + (r.error?.message ? ': ' + r.error.message : '')}. No token was made.`) }
        else throw new Error('Still waiting after three minutes. Press Launch again to pick up the same launch, not a new one.')
      }
    } catch (x) { err(out, x) } finally { S.apiBusy = false; dry.disabled = go.disabled = false }
  }
  p.replaceChildren(el('div', { class: 'duo' }, el('div', {}, el('h3', {}, 'Launch without your wallet'), stat,
    el('div', { class: 'field' }, el('span', {}, 'Fee wallet'), el('small', {}, 'A new wallet with no history. Import it, then use it to sign in at ', link('https://ponsfamily.com', 'ponsfamily.com'), ' and create an API key.'), fee),
    field('Pons API key', key, 'Held in this tab only. It passes through this site’s server on its way to Pons.'),
    el('div', { class: 'pair' }, field('Name', name), field('Symbol', sym)), field('Logo', logo, 'PNG, JPEG or WebP, up to 5 MB'),
    el('div', { class: 'pair' }, field('Priced in', pair), field('Creator tax, %', tax)), el('div', { class: 'row' }, dry, go), out), rec))
  feeBox(); record()
  LIVE.ready.then(() => {
    const s = LIVE.status; if (s) { stat.textContent = s.accepting_launches ? `Pons is accepting launches. ${s.queue_length} in the queue.` : 'Pons is not accepting launches right now. You can still do a dry run.'; if (s.accepting_launches) stat.className = 'good' } else stat.textContent = 'Could not reach the Pons Launch API. Reload to try again.'
    if (LIVE.pairs) pair.replaceChildren(...LIVE.pairs.map((a) => el('option', { value: a.pair_token }, a.symbol === 'ETH' ? 'ETH' : `${a.symbol}, ${a.name.replace(' • Robinhood Token', '')}`)))
    record()
  })
}

export function initDesk() { onKeys(receive); send(); scan(); onKeys(() => fillScan()); launch() }
