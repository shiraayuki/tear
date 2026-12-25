// Zahlen und Zeiten, wie im Mockup.
export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const nf = (x: number, d = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const sg = (x: number, d = 0) => (x > 0 ? '+' : x < 0 ? '−' : '±') + nf(Math.abs(x), d);
export const pct = (w: number, g: number) => (g ? Math.round((w / g) * 100) : 0);
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const mmss = (m: number, s: number) => `${m}:${String(s).padStart(2, '0')}`;
export const kr = (k: number, d: number, a: number) => (d ? nf((k + a) / d, 1) : 'Perfect');
export const kpt = (x: number) => (x >= 1e6 ? nf(x / 1e6, 1) + 'M' : x >= 1000 ? Math.round(x / 1000) + 'K' : String(x));
export const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
export const last = <T>(a: T[]) => a[a.length - 1];

const DAY = 864e5;
export const dfmt = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export function ago(t: number) {
  if (!t) return 'Never played';
  const d0 = new Date(t);
  const h = String(d0.getHours()).padStart(2, '0') + ':' + String(d0.getMinutes()).padStart(2, '0');
  const a = new Date().setHours(0, 0, 0, 0), b = new Date(t).setHours(0, 0, 0, 0), d = Math.round((a - b) / DAY);
  return d === 0 ? `Today, ${h}` : d === 1 ? `Yesterday, ${h}` : d < 14 ? `${d} days ago` : dfmt(t);
}
/** "Updated 4 min ago" */
export function since(t: number, now = Date.now()) {
  const s = Math.max(0, (now - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
