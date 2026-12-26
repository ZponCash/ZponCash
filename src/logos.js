// Logos. Listed stocks and coins ship with the site in public/logos, named by contract address.
// Any other token uses the logo stored in its own contract, read through /api/logo.
import { el } from './ui.js'
const HERE = new Set('0000000000 03dfbbe0ac 05a3d1cd21 05b37fb53a 07c44da084 07ebb29a38 0ef754390f 116f009682 117cc2133c 12f190a9f9 156e175dd0 176cde2a6a 1b0e319c6a 1cdad396db 1d11f04969 22d8e3b004 25c288e6d8 27c99fbde9 2e0847e891 2fdaa4604f 322f0929c4 329fcaceb9 39dbed3a2b 3b14c39e89 408c14038a 411efb0e7f 41f4267525 43b07d15ce 48e39e56ac 4a0e65a3ec 4cb1967bf6 4d21483a44 4e62068525 4ea005168d 501b1b3b79 56910d4409 58ffe4a942 59818904ab 5e81213613 5fc5360d04 62fd0668e1 6330d8c317 63c1266763 677406e6d4 7066a64c24 75742c18bc 7f0abef0c0 8005d26642 822cc93ffd 84cab63bc8 86923f9630 894e1ec2d7 8b8daa9d27 92fd665271 941ae714ec 94e1c8e600 980dcf6766 999129f011 9a7842eded 9b23573b15 9b9c7ef9f0 9bff877003 9ceed53199 9d9c6684f5 9e7abd3c91 a30fa36db7 a45abdc779 aa07a0e920 ab093def65 acef2e09ad ad25ac6c84 ae517a2903 af3d76f183 b0992820e7 b1bf26c1d2 b90a19ff0a ba0cab7549 bd335aa5a1 bdfa7a0645 c0d6457c16 c72b96e0e4 c9a981fee1 ccee82fe02 cec185eb18 cef9027c7d d0601ce157 d5f3879160 d938e7a9df df0992e440 e0444ef8bf e93237c50d ec262a75e4 f0c4bf4c58 f23250dac1 f3081494b8 f53f66751b f6589f11bc fde6b5d9bb ff080c8ce2'.split(' '))
const known = new Map() // address -> source that worked, or null when every source failed
const sources = ({ address, symbol, kind }) => { const a = address.toLowerCase(); return [HERE.has(a.slice(2, 12)) && `/logos/${a}.webp`, kind === 'stock' && `https://wsrv.nl/?w=96&h=96&fit=contain&output=webp&url=${encodeURIComponent(`https://financialmodelingprep.com/image-stock/${symbol}.png`)}`, kind !== 'stock' && `/api/logo?token=${a}`].filter(Boolean) }
/** A logo tile. The first letter shows only when no source has an image. */
export function badge(a, cls = '') {
  const k = a.address.toLowerCase(), box = el('span', { class: 'lg ' + cls, 'aria-hidden': 'true' }), letter = () => { box.classList.add('none'); box.replaceChildren([...a.symbol.replace(/[^\p{L}\p{N}]/gu, '') || '?'][0].toUpperCase()) }
  const list = known.has(k) ? [known.get(k)].filter(Boolean) : sources(a); let i = 0
  const img = el('img', { alt: '', width: 32, height: 32, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onload: () => known.set(k, img.getAttribute('src')), onerror: next })
  function next() { if (i < list.length) img.src = list[i++]; else { known.set(k, null); setTimeout(() => known.delete(k), 120_000); letter() } }
  box.append(img); next(); return box
}
export const ETH_LOGO = { address: '0x' + '0'.repeat(40), symbol: 'ETH', kind: 'crypto' }
