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
export type Static = {
  version: string;
  champs: Record<string, [string, string]>;
  spells: Record<string, [string, string]>;
  runes: Record<string, [string, string]>;
};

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
  return 'Something went wrong';
}
