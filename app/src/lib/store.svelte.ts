import type { Static } from './api';

export type View = 'accounts' | 'game' | 'profile' | 'settings';
export const NAV: [View, string][] = [['accounts', 'Accounts'], ['game', 'Game'], ['profile', 'Profile'], ['settings', 'Settings']];

const saved = (() => {
  try { return JSON.parse(localStorage.getItem('tear.opt') || '{}'); } catch { return {}; }
})();

export const S = $state({
  view: 'accounts' as View,
  /** Bei Profile: "euw1/<puuid>" */
  sub: '',
  dd: null as Static | null,
  opt: { wall: saved.wall ?? true, solid: saved.solid ?? false } as { wall: boolean; solid: boolean },
  /** Champion für den Hintergrund (Data-Dragon-ID) */
  wall: null as string | null,
  palette: false,
  platform: (localStorage.getItem('tear.platform') || 'euw1') as string,
  platforms: [] as [string, string][],
});

export function saveOpt() {
  localStorage.setItem('tear.opt', JSON.stringify(S.opt));
}

export function go(h: string) {
  if (location.hash === '#' + h) route();
  else location.hash = h;
}

export function route() {
  const [v, ...r] = (location.hash.slice(1) || 'accounts').split('/');
  const view = (NAV.some((n) => n[0] === v) ? v : 'accounts') as View;
  let sub = view === 'profile' ? r.join('/') : '';
  if (view === 'profile' && !sub) sub = localStorage.getItem('tear.last') || '';
  S.view = view;
  S.sub = sub;
}

export const platLabel = (code: string) => S.platforms.find((p) => p[0] === code)?.[1] ?? code.toUpperCase();

/** Ränge anderer Spieler (Scoreboard), je PUUID */
export const RK = $state<Record<string, import('./api').Rank[]>>({});
