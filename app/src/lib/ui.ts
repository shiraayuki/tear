// Tooltips, Hinweise, Lichtkegel auf Karten und Hintergrund, wie in mockup2/app.js.
import { clamp, esc } from './fmt';
import { DD } from './parts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
export const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- Hinweise ---------- */
export function toast(t: string, act?: string, fn?: () => void) {
  const box = $('#toasts')!;
  const d = document.createElement('div');
  d.className = 'toast';
  d.innerHTML = `<span>${esc(t)}</span>${act ? `<button>${esc(act)}</button>` : ''}`;
  if (act && fn) d.querySelector('button')!.onclick = () => { fn(); d.remove(); };
  box.append(d);
  while (box.children.length > 3) box.firstChild!.remove();
  setTimeout(() => d.remove(), act ? 7000 : 4000);
}

/* ---------- Tooltips ---------- */
const tip = () => $('#tip')!;
export const hideTip = () => tip().classList.remove('on');
function showTip(e: Event) {
  const t = (e.target as Element).closest?.('[data-tip]') as HTMLElement | null;
  if (!t) return hideTip();
  const b = tip();
  b.textContent = t.dataset.tip!;
  const r = t.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight;
  let x = r.left + r.width / 2 - w / 2, y = r.top - h - 8;
  if (t.closest('#side')) { x = r.right + 10; y = r.top + r.height / 2 - h / 2; } else if (y < 56) y = r.bottom + 8;
  b.style.left = clamp(x, 8, innerWidth - w - 8) + 'px';
  b.style.top = y + 'px';
  b.classList.add('on');
}
export function initTips() {
  // Bilder, die nicht laden, verschwinden (statt Inline-onerror, das die CSP verbietet)
  document.addEventListener('error', (e) => { const t = e.target as HTMLElement; if (t?.tagName === 'IMG' && !t.closest('#wall')) t.remove(); }, true);
  document.addEventListener('pointerover', showTip);
  document.addEventListener('focusin', (e) => { if ((e.target as Element).matches(':focus-visible')) showTip(e); });
  document.addEventListener('focusout', hideTip);
  // Lichtkegel: Karten leuchten dort, wo die Maus ist
  document.addEventListener('pointermove', (e) => {
    const el = (e.target as Element).closest?.('.card,.panel,.ar,.mr,.mx,.kpi,.sg,.fact,.acct,.pf') as HTMLElement | null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', e.clientX - r.left + 'px'); el.style.setProperty('--my', e.clientY - r.top + 'px');
  }, { passive: true });
}

/* ---------- Hintergrund: Splash eines Champions, helle Bilder stärker abgedunkelt ---------- */
let wallNow = '';
function wallDim(i: HTMLImageElement) {
  try {
    const c = document.createElement('canvas'); c.width = 48; c.height = 28;
    const x = c.getContext('2d')!; x.drawImage(i, 0, 0, 48, 28);
    const d = x.getImageData(0, 0, 48, 28).data, L: number[] = [];
    for (let k = 0; k < d.length; k += 4) L.push((0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255);
    L.sort((a, b) => a - b);
    return clamp(0.41 / L[Math.floor(L.length * 0.93)], 0.36, 0.9).toFixed(2);
  } catch { return '0.45'; }
}
export function wall(k: string) {
  if (k === wallNow) return;
  wallNow = k;
  const w = $('#wall')!;
  const out = () => w.querySelectorAll('img').forEach((i) => { if (i.dataset.k !== wallNow) { i.classList.remove('on'); setTimeout(() => i.remove(), 650); } });
  if (!k) return out();
  const i = new Image();
  i.alt = ''; i.dataset.k = k; i.crossOrigin = 'anonymous';
  i.onload = () => { if (k !== wallNow) return; i.style.setProperty('--wb', wallDim(i)); w.append(i); void i.offsetWidth; i.classList.add('on'); out(); };
  i.onerror = out;
  i.src = `${DD}/cdn/img/champion/splash/${k}_0.jpg`;
}
