// Tooltips, Hinweise, Glas-Linse und Hintergrund, übernommen aus mockup/src/app3.js.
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
  if (t.closest('#nav')) { x = r.right + 8; y = r.top + r.height / 2 - h / 2; } else if (y < 40) y = r.bottom + 8;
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
  document.addEventListener('pointermove', (e) => {
    const l = (e.target as Element).closest?.('.lens') as HTMLElement | null, fr = !!l && (l.id === 'bar' || l.id === 'nav');
    // Titelleiste und Seitenleiste teilen sich einen Lichtfleck
    document.documentElement.classList.toggle('lit', fr);
    if (fr) { for (const x of [$('#bar'), $('#nav')]) { if (!x) continue; const r = x.getBoundingClientRect(); x.style.setProperty('--mx', e.clientX - r.left + 'px'); x.style.setProperty('--my', e.clientY - r.top + 'px'); } return; }
    if (l) { const r = l.getBoundingClientRect(); l.style.setProperty('--mx', e.clientX - r.left + 'px'); l.style.setProperty('--my', e.clientY - r.top + 'px'); }
  }, { passive: true });
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) document.documentElement.classList.remove('lit'); });
}

/* ---------- Linse: Randbrechung wie dickes Glas (WebView2 kann das) ---------- */
export const LENS = CSS.supports('backdrop-filter', 'url(#a) blur(1px)');
document.documentElement.classList.toggle('nolens', !LENS);
const lensC: Record<string, string> = {};
const lensRO = new ResizeObserver((L) => L.forEach(({ target: t }) => { const el = t as HTMLElement; if (el.isConnected && el.offsetWidth) lens(el, el.dataset.lens!, true); }));
export function lens(el: HTMLElement | null, id: string, again = false) {
  if (!LENS || !el || document.documentElement.classList.contains('solid')) return;
  const w = el.offsetWidth, h = el.offsetHeight;
  if (!w || !h) return;
  const r = Math.min(parseFloat(getComputedStyle(el).borderRadius) || 0, w / 2, h / 2), key = [w, h, r].join();
  if (lensC[id] !== key) {
    lensC[id] = key;
    const q = 2, cw = Math.ceil(w / q), ck = Math.ceil(h / q), c = document.createElement('canvas');
    c.width = cw; c.height = ck;
    const x = c.getContext('2d')!, im = x.createImageData(cw, ck), band = Math.min(20, h / 2.4);
    for (let j = 0; j < ck; j++) for (let i = 0; i < cw; i++) {
      const px = (i + 0.5) * q - w / 2, py = (j + 0.5) * q - h / 2, ax = Math.abs(px) - (w / 2 - r), ay = Math.abs(py) - (h / 2 - r);
      let nx = 0, ny = 0, d: number;
      if (ax > 0 && ay > 0) { const l = Math.hypot(ax, ay); d = r - l; nx = ax / l; ny = ay / l; } else if (ax > ay) { d = r - ax; nx = 1; } else { d = r - ay; ny = 1; }
      const t = clamp(1 - d / band, 0, 1), m = t * t * (d < -1 ? 0 : 1), o = (j * cw + i) * 4;
      im.data[o] = 128 - Math.sign(px) * nx * m * 127; im.data[o + 1] = 128 - Math.sign(py) * ny * m * 127; im.data[o + 2] = 128; im.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    let f = document.getElementById('lens-' + id) as Element | null;
    if (!f) { f = document.createElementNS('http://www.w3.org/2000/svg', 'filter'); f.id = 'lens-' + id; $('#lenses')!.append(f); }
    const fl = f;
    for (const [k, v] of Object.entries({ x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) fl.setAttribute(k, String(v));
    fl.innerHTML = `<feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="58" xChannelSelector="R" yChannelSelector="G"/>`;
  }
  if (!again && el.dataset.lens !== id) { el.dataset.lens = id; lensRO.observe(el); }
  el.style.setProperty('--lens', `blur(${el.id === 'bar' || el.id === 'nav' ? 16 : 14}px) url(#lens-${id})`);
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
