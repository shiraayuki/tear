// Alle Aufrufe in den Rust-Teil. Die Oberfläche spricht nie selbst mit Riot.
import { invoke } from '@tauri-apps/api/core';

export type Rank = { q: 'solo' | 'flex'; tier: string; div: string; lp: number; w: number; l: number };
/** [championId, level, points, lastPlay] */
export type Mastery = [number, number, number, number];
export type Part = {
  puuid: string; name: string; tag: string; champ: number; team: number; pos: string; win: boolean;
  k: number; d: number; a: number; cs: number; lv: number; items: number[]; spells: number[];
  perks: number[]; styles: number[]; shards: number[]; dmg: number; vis: number; gold: number; kp: number;
};
export type Match = { id: string; queue: number; start: number; dur: number; remake: boolean; p: Part[] };
export type Profile = {
  puuid: string; platform: string; name: string; tag: string; icon: number; level: number;
  ranks: Rank[]; mastery: Mastery[]; matches: Match[]; more: boolean; updated: number;
};
export type Timeline = {
  pids: string[]; gold: number[][]; cs: number[][];
  /** [participant, ms, itemId, 0 purchase | 1 sold | 2 undo] */
  items: [number, number, number, number][];
  /** [participant, slot 1-4] */
  skills: [number, number][];
  /** [ms, killer, victim, assists] */
  kills: [number, number, number, number[]][];
};
export type Recent = { puuid: string; platform: string; name: string; tag: string; icon: number; ranks: Rank[] | null };
export type Me = { puuid: string; platform: string; name: string; tag: string; live: boolean };
/** Eigener Account. solo/flex: LP-Verlauf [Zeit, absolute LP], lp: LP-Änderung je Match */
export type Account = {
  puuid: string; platform: string; name: string; tag: string; expired: boolean; login: boolean;
  icon: number; level: number; ranks: Rank[]; solo: [number, number][]; flex: [number, number][]; lp: Record<string, number>;
  /** Platzierungsspiele [gespielt, nötig], aus dem League-Client gemerkt */
  prov: [number, number] | null;
};
export type RcState = { running: boolean; puuid?: string; name?: string; tag?: string; platform?: string; persist?: boolean; saved?: boolean };
export type CsPlayer = { cell: number; champ: number; intent: number; pos: string; name?: string; tag?: string };
export type ChampSelect = { me: number; left: number; at: number; tphase: string; my: CsPlayer[]; their: CsPlayer[]; bansA: number[]; bansE: number[] };
export type GameState = { phase: string; queue?: number; qname?: string; inq?: number; est?: number; rc?: string; rct?: number; cs?: ChampSelect };
export type LivePart = { puuid: string | null; name: string; tag: string; team: number; champ: number; spells: number[]; icon: number; perks: number[]; styles: number[] };
export type LiveGame = { id: number; queue: number; start: number; p: LivePart[] };
export type LiveStats = { ranks: Rank[]; mastery: [number, number]; roles?: Record<string, number>; games?: number; champ?: [number, number]; kda?: [number, number, number]; form?: boolean[];
  /** K, D, A aller letzten Spiele zusammen, Runen aus dem letzten Spiel mit dem Champion */
  all?: [number, number, number]; page?: { perks: number[]; styles: number[]; shards: number[] } | null };
/** Laufendes Spiel auf diesem PC (Riots Live Client Data API): Spielzeit, Rollen und die eigene Runenseite */
export type LiveClient = { t: number; p: { champ: string; pos?: string }[]; perks: number[]; shards: number[] };
/** Werte aller Spieler vom eigenen Server. vs: [Gegner, Spiele, Siege des Champions] */
export type RunePage = { styles: number[]; perks: number[]; shards: number[]; g: number; w: number };
export type ChampStats = {
  patch?: string; matches: number; g: number; roles?: [string, number, number][]; pos?: string; pg?: number; pw?: number;
  pick?: number; ban?: number; vs?: [number, number, number][]; runes?: RunePage[]; items?: [number, number, number][]; spells?: [number, number, number, number][];
};
export type Counter = { pos: string; g: number; w: number; vs: [number, number, number][] } | null;
export type Static = {
  version: string;
  /** id → [key, name, attack, magic, defense, tags] */
  champs: Record<string, [string, string, number?, number?, number?, string[]?]>;
  spells: Record<string, [string, string]>;
  runes: Record<string, [string, string]>;
};

/** Steuerung vom Handy. host fehlt ohne Netzwerk, qr ist ein fertiges SVG aus Rust */
export type Phone = { on: boolean; host?: string; qr?: string };

export const api = {
  platforms: () => invoke<[string, string][]>('platforms'),
  lookup: (name: string, tag: string, platform: string) => invoke<string>('lookup', { name, tag, platform }),
  cached: (puuid: string) => invoke<Profile | null>('profile_cached', { puuid }),
  refresh: (puuid: string, platform: string, force: boolean) => invoke<Profile>('profile_refresh', { puuid, platform, force }),
  more: (puuid: string, platform: string) => invoke<{ matches: Match[]; more: boolean }>('profile_more', { puuid, platform }),
  timeline: (id: string, platform: string) => invoke<Timeline>('timeline', { id, platform }),
  ranks: (puuids: string[], platform: string) => invoke<Record<string, Rank[]>>('ranks', { puuids, platform }),
  recent: () => invoke<Recent[]>('recent'),
  me: () => invoke<Me | null>('me'),
  staticData: (net: boolean) => invoke<Static | null>('static_data', { net }),
  ready: () => invoke<number>('app_ready'),
  accounts: () => invoke<Account[]>('accounts'),
  rcState: () => invoke<RcState>('rc_state'),
  addBegin: (game: string) => invoke<RcState>('account_add_begin', { game }),
  addSave: () => invoke<RcState>('account_add_save'),
  remove: (puuid: string) => invoke('account_remove', { puuid }),
  reorder: (ids: string[]) => invoke('account_reorder', { ids }),
  switchTo: (puuid: string, game: string) => invoke('account_switch', { puuid, game }),
  recordLp: (puuid: string, platform: string) => invoke('record_lp', { puuid, platform }).catch(() => {}),
  game: () => invoke<GameState>('game_state'),
  accept: () => invoke<boolean>('ready_accept'),
  lobby: () => invoke<{ queue: number; members: number; leader: boolean; pos: string[] } | null>('lobby'),
  queueStart: (queue: number, pos: string[]) => invoke('queue_start', { queue, pos }),
  queueStop: () => invoke<boolean>('queue_stop'),
  dodge: () => invoke<boolean>('cs_dodge'),
  /** kind „off“: Auto pick setzt aus, weil du nicht deine Hauptrolle (main) hast */
  csAuto: (picks: number[], bans: number[], last: boolean, main: string) => invoke<{ kind: 'pick' | 'ban'; champ: number } | { kind: 'off'; pos: string } | null>('cs_auto', { picks, bans, last, main }),
  importRunes: (name: string, styles: number[], perks: number[]) => invoke('import_runes', { name, styles, perks }),
  copySettings: (targets: string[], what: string[]) => invoke('copy_settings', { targets, what }),
  copyCancel: (targets: string[]) => invoke('copy_cancel', { targets }),
  caps: () => invoke<{ riot: boolean; server: boolean }>('caps'),
  copyAuto: () => invoke<string | null>('copy_auto'),
  copyAutoSet: (main: string | null) => invoke('copy_auto_set', { main }),
  live: (puuid: string, platform: string) => invoke<LiveGame | null>('live_game', { puuid, platform }),
  champStats: (id: number, pos?: string) => invoke<ChampStats>('champ_stats', { id, pos: pos || null }),
  counters: (list: string) => invoke<Record<string, Counter>>('counters', { list }),
  livePlayer: (puuid: string, platform: string, champ: number, deep: boolean) => invoke<LiveStats>('live_player', { puuid, platform, champ, deep }),
  liveClient: () => invoke<LiveClient>('live_client'),
  clientStart: (game: string) => invoke<boolean>('client_start', { game }),
  games: () => invoke<{ have: string[]; run: string[] }>('games'),
  phone: () => invoke<Phone>('phone_state'),
  phoneSet: (on: boolean, fresh = false) => invoke<Phone>('phone_set', { on, fresh }),
  clientPath: () => invoke<string | null>('client_path'),
  trayUpdate: (keep: boolean) => invoke('tray_update', { keep }),
  metric: (name: string, ms: number) => invoke('metric', { name, ms }).catch(() => {}),
};

/** Fehlercodes aus Rust in kurze Meldungen. */
export function errText(e: unknown) {
  const c = String(e);
  if (c === 'not_found') return 'Player not found';
  if (c === 'no_source') return 'No Riot data available';
  if (c === 'forbidden') return 'Riot key expired';
  if (c === 'network') return 'No connection to Riot';
  if (c.startsWith('http_5')) return 'Riot API is down';
  if (c === 'no_client') return 'Client is not running';
  if (c === 'party') return 'In a party, change the queue in the client';
  if (c === 'no_lobby' || c === 'no_search') return 'The client did not start the search';
  if (c === 'no_server' || c === 'server_down') return 'Tear server is not reachable';
  if (c === 'no_login') return 'Nobody is logged in';
  if (c === 'no_persist') return 'Tick “Stay signed in” and log in again';
  if (c === 'expired') return 'Login expired';
  if (c === 'timeout') return 'Riot Client did not respond';
  return 'Something went wrong';
}
