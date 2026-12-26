// The $ZPON plate in every header. Until the contract exists it says exactly that.
import { el, $$, copy } from './ui.js'
import { ZPON, X_URL } from './site.js'
import './zpon.css'
let dlg
function open() {
  if (!dlg) {
    dlg = el('dialog', { class: 'z-dlg', 'aria-labelledby': 'zName' }); document.body.append(dlg); dlg.addEventListener('click', (e) => e.target === dlg && dlg.close())
    const close = el('button', { class: 'z-btn', onclick: () => dlg.close() }, 'Close')
    dlg.append(el('div', { class: 'z-in' }, el('p', { class: 'zpon big', id: 'zName' }, el('span', {}, '$ZPON')), ...(ZPON
      ? [el('p', {}, 'This is the only official contract, on Robinhood Chain.'), el('p', { class: 'z-code' }, ZPON), el('div', { class: 'z-row' }, el('a', { class: 'z-btn main', href: `/terminal.html?t=${ZPON}` }, 'Open in the terminal'), el('button', { class: 'z-btn', onclick: () => copy(ZPON, 'Contract') }, 'Copy contract'), close)]
      : [el('p', {}, el('b', {}, 'There is no $ZPON contract yet.')), el('p', {}, 'When there is, its address will appear here. Until then, any token with this name is somebody else’s.'), el('div', { class: 'z-row' }, el('a', { class: 'z-btn main', href: X_URL, target: '_blank', rel: 'noreferrer' }, 'Follow on X'), close)])))
  }
  dlg.showModal()
}
$$('[data-zpon]').forEach((b) => b.addEventListener('click', open))
