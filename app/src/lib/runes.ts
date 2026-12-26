// Runenseite zu einem Champion, für den Draft, Auto runes und den Import.
import { api, type ChampStats, type Profile } from './api';
import { champName, ROLE_OF } from './parts';
import { meOf } from './stats';
import { S } from './store.svelte';

export type Page = { styles: number[]; perks: number[]; shards: number[]; spells: number[]; all: boolean };

/** Runen aus dem letzten eigenen Spiel mit dem Champion, sonst die häufigste Seite aller Spieler */
export function pageFrom(mine: Profile | null, stats: ChampStats | null, c: number): Page | null {
  if (!c) return null;
  if (mine) for (const m of mine.matches) {
    const me = meOf(m, mine.puuid);
    if (me.champ === c && me.perks.length >= 6) return { styles: me.styles, perks: me.perks, shards: me.shards, spells: me.spells, all: false };
  }
  const r = stats?.runes?.[0], sp = stats?.spells?.[0];
  return r ? { styles: r.styles, perks: r.perks, shards: r.shards, spells: sp ? [sp[0], sp[1]] : [], all: true } : null;
}

export async function importPage(p: Page, c: number) {
  await api.importRunes(champName(c), p.styles, [...p.perks.slice(0, 6), ...p.shards.slice(0, 3)]);
  S.runesFor = c;
}

/** Auto runes: gibt den Champion zurück, für den importiert wurde, null ohne passende Seite */
export async function autoRunes(c: number, pos: string): Promise<number | null> {
  const mine = S.me ? await api.cached(S.me.puuid).catch(() => null) : null;
  let p = pageFrom(mine, null, c);
  if (!p) p = pageFrom(null, await api.champStats(c, ROLE_OF[pos] ? pos : undefined).catch(() => null), c);
  if (!p) return null;
  await importPage(p, c);
  return c;
}
