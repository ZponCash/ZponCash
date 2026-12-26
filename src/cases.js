// One working tool per use case. They share the same keys, payments and scanner as the basic tools.
import { formatEther } from 'viem'
import { S, onKeys, keyButtons, saveKeys, amountOf, field, kv, err, link, payButton, payRow, findPayments, eth, day, SHORT } from './desk.js'
import { deriveStealth, parseMeta, encodeReceipt } from './stealth.js'
import { payLink, readPayLink, share, csv } from './links.js'
import { chain } from './pons.js'
import { $, el, copy, save, toast } from './ui.js'

const base = () => location.origin + location.pathname, note = (t) => el('p', { style: 'font-size:14px;margin-top:12px' }, t), text = (p = {}) => el('input', { class: 'in', autocomplete: 'off', maxlength: 60, ...p }), money = (p = {}) => el('input', { class: 'in mono', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.05', ...p })
const download = (name, type, body) => { const a = el('a', { href: URL.createObjectURL(new Blob([body], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
/** Shows the key step first, and the tool once there are keys. What was typed stays. */
function withKeys(id, title, intro, tool, side) {
  const gate = el('div', {}), left = el('div', {}, el('h3', {}, title), el('p', {}, intro), gate, tool); tool.hidden = true
  $('#p-' + id).replaceChildren(el('div', { class: 'duo' }, left, side))
  onKeys((me) => { tool.hidden = !me; gate.replaceChildren(...(!me ? [el('p', { class: 'step-one' }, 'First, make an address to be paid at, or load the one you have.'), ...keyButtons()] : S.saved ? [] : [el('div', { class: 'warn' }, el('span', {}, 'Your keys are not saved. Without the file, nobody can recover this money. '), el('button', { type: 'button', class: 'btn main sm', onclick: saveKeys }, 'Save keys'))])) })
}
const linkBox = (url, label) => el('div', {}, el('p', { class: 'code' }, url), el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn main', onclick: () => copy(url, 'Link') }, label), el('a', { class: 'btn soft', href: url, target: '_blank', rel: 'noreferrer' }, 'See what they see')))
/** Scans the chain for payments to the keys in this tab and hands them to draw. */
function checker(label, draw) {
  const out = el('div', { 'aria-live': 'polite' }), b = el('button', { type: 'button', class: 'btn soft', async onclick() {
    b.disabled = true; out.replaceChildren()
    try { const r = await findPayments(S.me, (f) => b.textContent = `Scanning ${Math.round(f * 100)}%`); out.replaceChildren(...[draw(r.list.filter((x) => x.sure))].flat(), ...(r.official ? [] : [el('p', { class: 'warn' }, SHORT)])) } catch (x) { err(out, x) } finally { b.disabled = false; b.textContent = label } } }, label)
  return el('div', {}, el('div', { class: 'row' }, b), out)
}
const paidList = (L) => L.map((a) => el('div', { class: 'note' }, el('b', {}, eth(a.wei)), el('code', { title: a.address }, a.address), el('span', { style: 'font-size:14px' }, day(a.at), ' ', link(`${chain.blockExplorers.default.url}/tx/${a.tx}`, 'See it'))))
const form = (submit, ...kids) => el('form', { novalidate: true, onsubmit(e) { e.preventDefault(); submit() } }, ...kids)

/* ---------- Split a bill ---------- */
function split() {
  const what = text({ placeholder: 'Dinner' }), total = money({ placeholder: '0.09' }), n = el('input', { class: 'in mono', type: 'number', min: 2, max: 100, value: 3 }), out = el('div', { 'aria-live': 'polite' })
  const make = () => { try {
    const people = +n.value; if (!Number.isInteger(people) || people < 2 || people > 100) throw new Error('Enter 2 to 100 people, counting you.')
    const each = share(amountOf(total.value), people), others = people - 1
    out.replaceChildren(el('h3', { style: 'margin-top:24px' }, `${formatEther(each)} ETH each`), el('p', {}, others === 1 ? 'Send this link to the other person.' : `Send this one link to the other ${others} people. Each of them lands on a different address.`), linkBox(payLink(base(), { to: S.me.meta, wei: each, memo: what.value }), 'Copy link'),
      checker('Check who paid', (L) => { const got = L.filter((a) => a.wei === each); return [el('p', { class: got.length ? 'good' : '', style: 'margin-top:12px' }, `${got.length} of ${others} paid ${formatEther(each)} ETH.`), ...paidList(got), note('Payments are matched by the exact amount. Ask for a receipt if two bills share one.')] })) } catch (x) { err(out, x) } }
  withKeys('split', 'Split a bill', 'Type the total and get one link for everyone who owes you.', el('div', {}, form(make, field('What it was for', what), el('div', { class: 'pair' }, field('Total in ETH', total), field('People, with you', n)), el('div', { class: 'row' }, el('button', { class: 'btn main' }, 'Make the link'))), out),
    el('div', {}, el('h3', {}, 'What your friends learn'), kv([['The amount', 'Yes, it is their payment'], ['Your main wallet', 'No'], ['Your balance', 'No'], ['Who else paid', 'Not from the address. Each one is new.']])))
}

/* ---------- Invoice ---------- */
function invoice() {
  const from = text({ placeholder: 'Your studio' }), to = text({ placeholder: 'Harbor Ltd' }), num = text({ placeholder: '2026-014', maxlength: 24 }), what = text({ placeholder: 'Website design', maxlength: 120 }), amt = money({ placeholder: '0.4' }), due = el('input', { class: 'in', type: 'date' }), sheet = el('div', { class: 'inv-wrap' })
  const hint = () => sheet.replaceChildren(el('h3', {}, 'Your invoice'), el('p', {}, 'It appears here, ready to print or save as a PDF. The pay link inside it stays clickable.'))
  const make = () => { try {
    if (!to.value.trim()) throw new Error('Enter who the invoice is for.'); const wei = amountOf(amt.value), url = payLink(base(), { to: S.me.meta, wei, memo: `Invoice ${num.value.trim() || 'without number'}` })
    sheet.replaceChildren(el('article', { class: 'inv' }, el('header', {}, el('h3', {}, 'Invoice'), el('b', {}, num.value.trim())), kv([['From', from.value.trim() || 'Not given'], ['To', to.value.trim()], ['Date', day(Date.now())], ...(due.value ? [['Due', day(due.value + 'T12:00')]] : []), ['For', what.value.trim() || 'Not given']]), el('p', { class: 'total' }, `${formatEther(wei)} ETH`), el('p', {}, 'Pay on Robinhood Chain: ', el('a', { href: url }, 'open the payment page')), el('p', { class: 'raw' }, url)),
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn main', onclick: () => print() }, 'Print or save PDF'), el('button', { type: 'button', class: 'btn soft', onclick: () => copy(url, 'Pay link') }, 'Copy pay link')),
      checker('Check if it was paid', (L) => { const got = L.filter((a) => a.wei === wei); return got.length ? [el('p', { class: 'good', style: 'margin-top:12px' }, `A payment of exactly ${formatEther(wei)} ETH arrived.`), ...paidList(got), note('Another invoice for the same amount would match too.')] : el('p', { style: 'margin-top:12px' }, `No payment of exactly ${formatEther(wei)} ETH yet.`) }))
  } catch (x) { err(sheet, x) } }
  hint(); withKeys('invoice', 'Invoice a client', 'Every invoice can carry the same address. Clients cannot look up what the others pay you.', form(make, el('div', { class: 'pair' }, field('From', from), field('To', to)), el('div', { class: 'pair' }, field('Invoice number', num), field('Due date', due)), field('For', what), field('Amount in ETH', amt), el('div', { class: 'row' }, el('button', { class: 'btn main' }, 'Make the invoice'))), sheet)
}

/* ---------- Pay a team ---------- */
function team() {
  const rows = el('div', {}), sum = el('p', { class: 'total', role: 'status' }), out = el('div', { 'aria-live': 'polite' }); let R = []
  const total = () => { let t = 0n; for (const r of R) try { t += amountOf(r.amt.value) } catch { /* not filled in yet */ } sum.textContent = `Total ${formatEther(t)} ETH` }
  const touched = () => { total(); out.replaceChildren() } // a changed list needs new addresses
  function add(v = {}) {
    if (R.length >= 40) return toast('One payday can hold up to 40 people.')
    const r = { name: text({ value: v.name || '', placeholder: 'Name', 'aria-label': 'Name', maxlength: 40, oninput: touched }), to: el('input', { class: 'in mono', value: v.address || '', placeholder: 'st:eth:0x…', 'aria-label': 'Their zpon.cash address', spellcheck: 'false', autocomplete: 'off', oninput: touched }), amt: money({ value: v.amount || '', 'aria-label': 'Amount in ETH', oninput: touched }) }
    r.box = el('div', { class: 'mate' }, r.name, r.to, r.amt, el('button', { type: 'button', class: 'btn soft sm', 'aria-label': 'Remove this person', onclick() { R = R.filter((x) => x !== r); r.box.remove(); if (!R.length) add(); touched() } }, 'Remove')); R.push(r); rows.append(r.box); total(); return r
  }
  const file = el('input', { type: 'file', accept: '.json,application/json', class: 'sr', tabindex: -1, 'aria-label': 'Team file', async onchange(e) { try { const j = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(j.team) || !j.team.length) throw 0; R = []; rows.replaceChildren(); j.team.slice(0, 40).forEach((x) => add({ name: String(x.name || ''), address: String(x.address || ''), amount: String(x.amount || '') })); touched(); toast('Team loaded') } catch { toast('That is not a zpon.cash team file.') } e.target.value = '' } })
  const make = () => { try {
    const notes = R.map((r, i) => { const who = r.name.value.trim() || `Person ${i + 1}`; try { parseMeta(r.to.value); return { who, wei: amountOf(r.amt.value), s: deriveStealth(r.to.value), tx: null } } catch (x) { throw new Error(`${who}: ${x.message}`) } }), m = el('div', {}), after = el('div', {})
    out.replaceChildren(el('h3', { style: 'margin-top:26px' }, 'Ready to pay'), ...notes.map((x) => el('div', { class: 'note' }, el('b', {}, `${formatEther(x.wei)} ETH`), el('code', { title: x.s.address }, `${x.who}, at ${x.s.address}`))),
      el('div', { class: 'row' }, payButton(notes, notes.length === 1 ? 'Pay one person' : `Pay all ${notes.length} in one transaction`, m, false, () => after.replaceChildren(el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn soft', onclick: () => download('zpon-payday.csv', 'text/csv', csv([['name', 'eth', 'one-time address', 'transaction', 'receipt'], ...notes.map((x) => [x.who, formatEther(x.wei), x.s.address, x.tx, encodeReceipt(x.s)])])) }, 'Save receipts'))))), m, after)
  } catch (x) { err(out, x) } }
  $('#p-team').replaceChildren(el('h3', {}, 'Pay a team'), el('p', {}, 'Each person sends you their zpon.cash address once. Every payday reaches them at a new one, and you sign a single transaction.'),
    form(make, el('div', { class: 'mates' }, rows), el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn soft', onclick: () => add().name.focus() }, 'Add a person'), el('button', { type: 'button', class: 'btn soft', onclick: () => save('zpon-team.json', { team: R.map((r) => ({ name: r.name.value.trim(), address: r.to.value.trim(), amount: r.amt.value.trim() })) }) }, 'Save team'), el('button', { type: 'button', class: 'btn soft', onclick: () => file.click() }, 'Load team')), file, sum, el('div', { class: 'row' }, el('button', { class: 'btn main' }, 'Prepare payday'))), out,
    note('Your wallet and each amount stay public, and one transaction shows them side by side. Someone who already knows a salary can guess which one it was.'))
  add(); add()
}

/* ---------- Donations ---------- */
function donate() {
  const what = text({ placeholder: 'Open source fund' }), out = el('div', { 'aria-live': 'polite' })
  const make = () => { const url = payLink(base(), { to: S.me.meta, memo: what.value }), html = `<a href="${url.replace(/&/g, '&amp;')}">Donate privately</a>`
    out.replaceChildren(el('h3', { style: 'margin-top:24px' }, 'Your donation link'), el('p', {}, 'People choose the amount themselves.'), linkBox(url, 'Copy link'), el('h3', { style: 'margin-top:26px' }, 'For your website'), el('p', { class: 'code' }, html), el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn soft', onclick: () => copy(html, 'HTML') }, 'Copy HTML'))) }
  withKeys('donate', 'Take donations', 'Post one link anywhere. Nobody can add up what you raised.', el('div', {}, form(make, field('What it is for', what), el('div', { class: 'row' }, el('button', { class: 'btn main' }, 'Make the link'))), out),
    el('div', {}, el('h3', {}, 'What you raised'), el('p', {}, 'Only your viewing key can add this up. It counts every private payment these keys ever received.'), checker('Count it', (L) => [el('p', { class: 'total' }, eth(L.reduce((n, a) => n + a.wei, 0n))), el('p', {}, L.length === 1 ? 'From 1 payment.' : `From ${L.length} payments.`), ...paidList(L)]), note('If you move every donation into one known wallet, you connect them again.')))
  const count = $('#p-donate .duo > div:last-child .btn'); onKeys((me) => count.disabled = !me)
}

/* ---------- Accountant ---------- */
function accountant() {
  let view = null; const out = el('div', { 'aria-live': 'polite' }), give = el('div', {})
  onKeys((me) => give.replaceChildren(...(me ? [el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn main', onclick: () => save('zpon-viewing.json', { note: 'Read only. This shows every payment received, past and future. It cannot spend.', viewKey: me.viewKey, meta: me.meta }) }, 'Save viewing file'))] : keyButtons())))
  const run = el('button', { type: 'button', class: 'btn main', disabled: true, async onclick() {
    run.disabled = true; out.replaceChildren()
    try {
      const r = await findPayments(view, (f) => run.textContent = `Scanning ${Math.round(f * 100)}%`), L = r.list.sort((a, b) => a.at - b.at)
      out.replaceChildren(el('p', { class: 'total' }, eth(L.reduce((n, a) => n + (a.sure ? a.wei : 0n), 0n))), el('p', {}, L.length === 1 ? '1 payment received.' : `${L.length} payments received.`), ...paidList(L.filter((a) => a.sure)), L.some((a) => !a.sure) && el('p', { class: 'warn' }, `${L.filter((a) => !a.sure).length} could not be verified and are left out of the total. The CSV lists them.`) || '',
        L.length ? el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn soft', onclick: () => download('zpon-income.csv', 'text/csv', csv([['date (UTC)', 'eth received', 'verified on chain', 'address', 'transaction'], ...L.map((a) => [new Date(a.at).toISOString(), a.wei == null ? '' : formatEther(a.wei), a.sure ? 'yes' : 'no', a.address, a.tx])])) }, 'Save CSV')) : '', r.official ? '' : el('p', { class: 'warn' }, SHORT))
    } catch (x) { err(out, x) } finally { run.disabled = false; run.textContent = 'Make the report' } } }, 'Make the report')
  const name = el('p', {}), use = (v, t) => { view = v; run.disabled = false; name.textContent = t; out.replaceChildren() }
  const file = el('input', { type: 'file', accept: '.json,application/json', class: 'sr', tabindex: -1, 'aria-label': 'Viewing file', async onchange(e) { try { const j = JSON.parse(await e.target.files[0].text()); parseMeta(j.meta); if (!/^0x[0-9a-f]{64}$/i.test(j.viewKey)) throw 0; use({ viewKey: j.viewKey, meta: j.meta }, `Loaded ${j.meta.slice(0, 18)}…`) } catch { toast('That is not a zpon.cash viewing file.') } e.target.value = '' } })
  $('#p-accountant').replaceChildren(el('div', { class: 'duo' }, el('div', {}, el('h3', {}, 'Give access'), el('p', {}, 'Save a viewing file and pass it on. It shows every payment you received and cannot spend any of it.'), give, note('You cannot take it back. Whoever has the file also sees payments you receive later. For a clean start, make new keys.')),
    el('div', {}, el('h3', {}, 'Check the income'), el('p', {}, 'Open a viewing file to get every payment with its date, amount and transaction.'), el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn soft', onclick: () => file.click() }, 'Open viewing file'), run), file, name, out)))
  onKeys((me) => { if (me && !view) use(me, 'Using the keys in this tab.') })
}

/* ---------- Opening somebody's link ---------- */
export function openPay(hash) {
  const p = $('#p-pay'); let L; try { L = readPayLink(hash) } catch { return p.replaceChildren(el('h3', {}, 'This link is broken'), el('p', {}, 'Part of it may be missing. Ask for it again and copy the whole link.')) }
  const amt = money(), out = el('div', { 'aria-live': 'polite' }), show = (wei) => out.replaceChildren(payRow({ wei, s: deriveStealth(L.to), tx: null }), note('Keep the receipt. It proves which one-time address you paid.'))
  p.replaceChildren(el('div', { class: 'duo' }, el('div', {}, el('h3', {}, L.memo || 'Private payment'), L.wei ? el('p', { class: 'total' }, `${formatEther(L.wei)} ETH`) : form(() => { try { show(amountOf(amt.value)) } catch (x) { err(out, x) } }, field('Amount in ETH', amt), el('div', { class: 'row' }, el('button', { class: 'btn main' }, 'Continue'))), out),
    el('div', {}, el('h3', {}, 'Before you pay'), kv([['Pays to', el('span', { class: 'mono' }, `${L.to.slice(0, 18)}…${L.to.slice(-8)}`)], ['Network', chain.name], ['What strangers see', 'Your wallet, the amount and a new address']]), note('Anyone can write a link like this, including the text on it. Check with the person who sent it. Payments cannot be reversed.'))))
  if (L.wei) show(L.wei)
}
export function initCases() { split(); invoice(); team(); donate(); accountant() }
