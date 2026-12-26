export const $ = (s, r = document) => r.querySelector(s)
export const $$ = (s, r = document) => [...r.querySelectorAll(s)]
/** Build DOM without innerHTML, so token names and API text can never inject markup. */
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) if (k.startsWith('aria-') && v != null) n.setAttribute(k, String(v)); else if (v != null && v !== false) k === 'class' ? n.className = v : k.startsWith('on') ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v === true ? '' : v)
  n.append(...kids.flat().filter((k) => k != null && k !== false)); return n
}
let tt
export function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600) }
export async function copy(s, what) { try { await navigator.clipboard.writeText(s); toast(`${what} copied`); return true } catch { toast('The browser blocked copying. Select the text instead.'); return false } }
/** Saves a file. Phones get the share sheet, where "Save to Files" is. Resolves false when that is cancelled. */
export async function save(name, obj) {
  const text = JSON.stringify(obj, null, 2), file = new File([text], name, { type: 'application/json' })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) try { await navigator.share({ files: [file] }); return true } catch (e) { if (e.name === 'AbortError') return false }
  const a = el('a', { href: URL.createObjectURL(file), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true
}
export const short = (a) => a.slice(0, 8) + '…' + a.slice(-6)
