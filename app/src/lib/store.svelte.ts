import type { Account, GameState, Me, Static } from './api';

export type View = 'accounts' | 'game' | 'profile' | 'search' | 'settings';
export const NAV: [View, string][] = [['accounts', 'Accounts'], ['game', 'Game'], ['profile', 'Profile'], ['search', 'Search'], ['settings', 'Settings']];

const saved = (() => {
  try { return JSON.parse(localStorage.getItem('tear.opt') || '{}'); } catch { return {}; }
})();

export const S = $state({
  view: 'accounts' as View,
  /** Bei Profile: "euw1/<puuid>", bei Search: Champion-ID */
  sub: '',
  /** Eigener Account aus dem League-Client (oder der zuletzt eingeloggte) */
  me: null as Me | null,
  /** Rang des eigenen Accounts für die Titelleiste */
  meRank: '' as string,
  meIcon: 0,
  dd: null as Static | null,
  opt: {
    wall: saved.wall ?? true, motion: saved.motion ?? matchMedia('(prefers-reduced-motion: reduce)').matches, tray: saved.tray ?? true, notify: saved.notify ?? true,
    update: saved.update ?? true, accept: saved.accept ?? false, login: saved.login ?? false,
    autoPick: saved.autoPick ?? false, autoBan: saved.autoBan ?? false, picks: saved.picks ?? [0, 0, 0], bans: saved.bans ?? [0, 0, 0],
    last: saved.last ?? false, runes: saved.runes ?? false,
    game: saved.game ?? 'lol', queue: saved.queue ?? 420, pos: saved.pos ?? ['MIDDLE', 'JUNGLE'],
  } as Opt,
  /** Eigene Accounts in der gespeicherten Reihenfolge */
  accounts: [] as Account[],
  /** In Accounts oben angezeigter Account */
  look: '' as string,
  /** Zustand des League-Clients */
  game: { phase: 'Closed' } as GameState,
  /** Installierte und laufende Spiele: lol, tft, val */
  games: { have: [] as string[], run: [] as string[] },
  /** Champion, für den in diesem Draft schon Runen importiert wurden */
  runesFor: 0,
  /** Wechsel läuft: Schritt 0–2 */
  switching: null as null | { to: string; step: number },
  /** Champion für den Hintergrund (Data-Dragon-ID) */
  wall: null as string | null,
  palette: false,
  /** Geladenes Update, wartet auf den Neustart */
  update: '',
  /** Riot-Daten (Schlüssel) und eigener Server vorhanden? Ohne Schlüssel (öffentliche Version, bis Riot zustimmt)
      gibt es nur Accounts, Wechsel, Queue, Draft ohne Counter und Settings. */
  caps: { riot: true, server: true },
  platform: (localStorage.getItem('tear.platform') || 'euw1') as string,
  platforms: [] as [string, string][],
});

export type Opt = {
  wall: boolean; motion: boolean; tray: boolean; notify: boolean; update: boolean; accept: boolean; login: boolean;
  /** Auto pick und Auto ban (nur eigene Builds): je 3 Champions in Reihenfolge, 0 = leer */
  autoPick: boolean; autoBan: boolean; picks: number[]; bans: number[];
  /** Erst kurz vor Ablauf der Zeit bestätigen. Runen kurz vor Spielstart importieren */
  last: boolean; runes: boolean;
  /** Zuletzt gewähltes Spiel, startet auch nach einem Account-Wechsel */
  game: string;
  /** Zuletzt gewählte Queue und Rollen für die Suche */
  queue: number; pos: string[];
};

/** Auto accept und Auto login nur in der Entwicklung, bis Riot zustimmt */
export const DEV = import.meta.env.DEV;
/** Auto accept, Auto pick, Auto ban, Dodge und Auto login: seit 26.12.2026 auf Wunsch des Users in allen Builds.
    Nur mit VITE_TEAR_PERSONAL=0 ausgeschaltet (z. B. für eine Version, die Riot prüft). */
export const PERSONAL = DEV || import.meta.env.VITE_TEAR_PERSONAL !== '0';

export const accOf = (puuid?: string | null) => S.accounts.find((a) => a.puuid === puuid);

export function saveOpt() {
  localStorage.setItem('tear.opt', JSON.stringify(S.opt));
}

export function go(h: string) {
  if (location.hash === '#' + h) route();
  else location.hash = h;
}

/** Seite braucht Riot-Daten und ist ohne Schlüssel ausgegraut */
export const off = (v: string) => !S.caps.riot && (v === 'profile' || v === 'search');

export function route() {
  const [v, ...r] = (location.hash.slice(1) || 'accounts').split('/');
  const view = (NAV.some((n) => n[0] === v) && !off(v) ? v : 'accounts') as View;
  if (off(v)) history.replaceState(null, '', '#accounts');
  S.view = view;
  S.sub = view === 'profile' || view === 'search' ? r.join('/') : '';
}

/** Profil, das Profile zeigt: das eigene, außer ein anderes ist gewählt */
export const profSub = () => (S.view === 'profile' && S.sub) || (S.me ? `${S.me.platform}/${S.me.puuid}` : '');
/** Fremde Profile gehören zu Search */
export const navOf = () => (S.view === 'profile' && S.sub && !(S.me && S.sub.endsWith('/' + S.me.puuid)) && !S.accounts.some((a) => S.sub.endsWith('/' + a.puuid)) ? 'search' : S.view);

/* Letzte 5 Suchen: Spieler und Champions */
export type RecentItem = { k: 'p'; platform: string; puuid: string; name: string; tag: string; icon: number } | { k: 'c'; id: number };
export const recentSearches = $state<RecentItem[]>((() => { try { return JSON.parse(localStorage.getItem('tear.recent') || '[]'); } catch { return []; } })());
/** Profilbild eines gemerkten Spielers nachtragen, ohne die Reihenfolge zu ändern */
export function touchRecent(puuid: string, icon: number, name: string, tag: string) {
  const x = recentSearches.find((y) => y.k === 'p' && y.puuid === puuid);
  if (!x || x.k !== 'p' || (x.icon === icon && x.name === name && x.tag === tag)) return;
  x.icon = icon; x.name = name; x.tag = tag;
  localStorage.setItem('tear.recent', JSON.stringify(recentSearches));
}
export function remember(x: RecentItem) {
  const key = (y: RecentItem) => (y.k === 'p' ? 'p' + y.puuid : 'c' + y.id);
  const L = [x, ...recentSearches.filter((y) => key(y) !== key(x))].slice(0, 5);
  recentSearches.splice(0, recentSearches.length, ...L);
  localStorage.setItem('tear.recent', JSON.stringify(L));
}

export const platLabel = (code: string) => S.platforms.find((p) => p[0] === code)?.[1] ?? code.toUpperCase();

/** Ränge anderer Spieler (Scoreboard), je PUUID */
export const RK = $state<Record<string, import('./api').Rank[]>>({});
