// Use cases, each shown as strangers see it and as you see it. All rows are examples.
import { $, $$, el } from './ui.js'
const USES = [
  { name: 'Split a bill', text: 'You want 0.03 ETH back for dinner. You do not want your friends scrolling through your savings.', go: 'split', cta: 'Split a bill',
    pub: [['Emma', 'new address', '0.03'], ['James', 'new address', '0.03']], you: [['Emma', 'you', '0.03'], ['James', 'you', '0.03'], ['You received', '0.06']],
    cap: ['Hidden: ', 'your main wallet, its balance and its history.'] },
  { name: 'Invoice clients', text: 'Put one address on every invoice. No client can look up what the others pay you, or how good your month was.', go: 'invoice', cta: 'Make an invoice',
    pub: [['Studio North', 'new address', '0.40'], ['0x71c4…09ab', 'new address', '0.25'], ['0x2e90…d711', 'new address', '1.10']], you: [['Studio North', 'you', '0.40'], ['Bright Lab', 'you', '0.25'], ['Harbor', 'you', '1.10'], ['This month', '1.75']],
    cap: ['Hidden: ', 'that these three payments went to the same person.'] },
  { name: 'Pay a team', text: 'Each person gives you one address, once. Every payday reaches them somewhere new, so a colleague cannot look up their pay.', go: 'team', cta: 'Pay a team',
    pub: [['Your company', 'new address', '0.90'], ['Your company', 'new address', '1.20'], ['Your company', 'new address', '1.20']], you: [['You', 'Sarah', '0.90'], ['You', 'Marcus', '1.20'], ['You', 'Lin', '1.20']],
    cap: ['Still public: ', 'your wallet and each amount. Someone who already knows a salary can guess which payment it was.'] },
  { name: 'Take donations', text: 'Post one address in your bio. Supporters pay it, and nobody can add up what you raised or follow where it goes next.', go: 'donate', cta: 'Make a donation link',
    pub: [['0xa1f0…77c3', 'new address', '0.01'], ['0x5d2b…e014', 'new address', '0.05'], ['0xc8e9…3a20', 'new address', '0.50']], you: [['0xa1f0…77c3', 'you', '0.01'], ['0x5d2b…e014', 'you', '0.05'], ['0xc8e9…3a20', 'you', '0.50'], ['Raised', '0.56']],
    cap: ['Watch out: ', 'if you move every donation into one known wallet, you connect them again.'] },
  { name: 'Show your accountant', text: 'Hand over your viewing key. They can check every payment you received and cannot spend any of it.', go: 'accountant', cta: 'Make a viewing file',
    pub: [['Studio North', 'new address', '0.40'], ['Bright Lab', 'new address', '0.25']], you: [['Studio North', 'you', '0.40'], ['Bright Lab', 'you', '0.25'], ['Can they spend it?', 'No']], view: 'Accountant’s view',
    cap: ['Same idea as Zcash: ', 'one key to look, another to spend.'] },
  { name: 'Launch a token', text: 'Pons deploys the token and pays the gas. Your wallet sends nothing, so there is no funding trail back to you.', go: 'launch', cta: 'Launch privately',
    pub: [['Pons wallet', 'new token', 'deploy'], ['Creator fees', 'fee wallet', 'public']], you: [['You', 'Pons', 'request'], ['Pons wallet', 'new token', 'deploy'], ['Creator fees', 'your fee wallet', 'yours']],
    cap: ['Know this: ', 'Pons knows which API key asked. The chain does not.'] },
]
export function initUses(go) {
  const list = $('#useList'), box = $('#use'); let at = 0, view = 'pub'
  const row = (r, n) => r.length === 2 ? el('li', { class: 'sum' }, el('span', {}, r[0]), el('span', {}, r[1])) : el('li', {}, el('span', {}, r[0]), el('i', { 'aria-label': 'to' }, '→'), el('span', { class: r[1] === 'new address' ? 'new' : '' }, r[1] === 'new address' ? `0x${n}… (new)` : r[1]), el('span', {}, r[2]))
  function draw() {
    const u = USES[at], seg = (v, t) => el('button', { type: 'button', 'aria-pressed': view === v, onclick() { view = v; draw(); $(`[aria-pressed=true]`, box).focus({ preventScroll: true }) } }, t)
    $$('button', list).forEach((b, i) => { b.setAttribute('aria-selected', i === at); b.tabIndex = i === at ? 0 : -1 }); box.setAttribute('aria-labelledby', 'use-' + at)
    box.replaceChildren(el('p', {}, u.text), el('div', { class: 'seg', role: 'group', 'aria-label': 'Whose view' }, seg('pub', 'What strangers see'), seg('you', u.view || 'What you see')),
      el('ul', { class: 'led' }, u[view].map((r, i) => row(r, ['9f3a', '41d7', 'c06e'][i]))), el('p', { class: 'cap' }, el('b', {}, u.cap[0]), u.cap[1], ' Names and amounts are examples.'),
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn main', onclick: () => go(u.go) }, u.cta)))
  }
  const pick = (i, focus) => { at = i; view = 'pub'; draw(); if (focus) $$('button', list)[i].focus() }
  list.append(...USES.map((u, i) => el('button', { type: 'button', role: 'tab', id: 'use-' + i, 'aria-controls': 'use', onclick: () => pick(i) }, u.name)))
  list.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); pick((at + d + USES.length) % USES.length, true) } }); draw()
}
