import { initDesk } from './desk.js'
import { initCases, openPay } from './cases.js'
import { walletButton } from './wallet.js'
import { rpc } from './pons.js'
import { $, $$ } from './ui.js'
import { routeOf } from './links.js'
import './zpon.js'
const from = routeOf(location.search); if (from) history.replaceState(null, '', location.pathname + from) // opened from a wallet's own browser
walletButton($('#wallet')); initDesk(); initCases()
const names = Object.fromEntries($$('.side a').map((a) => [a.hash.slice(1), a.textContent]))
// on a phone the tools sit in a bar at the bottom, with the use cases in a menu above it
const menu = (open) => { $('#tools').setAttribute('aria-expanded', open); $('.side').classList.toggle('open', open) }
$('#tools').addEventListener('click', () => menu($('#tools').getAttribute('aria-expanded') !== 'true')); $('#cases').addEventListener('click', () => menu(false))
addEventListener('pointerdown', (e) => e.target.closest('.side') || menu(false)); addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('.side.open')) { menu(false); $('#tools').focus() } })
function show(moved) {
  let id = location.hash.slice(1).split('?')[0]; if (id === 'pay') openPay(location.hash); else if (!names[id]) id = 'split'
  $$('.sheet > section').forEach((p) => p.hidden = p.id !== 'p-' + id); document.body.dataset.view = id; document.title = `${names[id] || 'Pay'} | zpon.cash app`
  $$('.side a').forEach((a) => { const on = a.hash === '#' + id; on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current') }); const inCases = !!$('#cases [aria-current]'); $('#tools').classList.toggle('on', inCases); menu(false)
  if (moved) { scrollTo(0, 0); $('.sheet').focus({ preventScroll: true }) }
}
addEventListener('hashchange', () => show(true)); show(); setTimeout(rpc, 1200) // find a working node before it is needed
