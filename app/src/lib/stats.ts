// Auswertungen aus echten Matches. Nichts wird geschätzt.
import type { Match, Part } from './api';

export const meOf = (m: Match, puuid: string) => m.p.find((p) => p.puuid === puuid) ?? m.p[0];
export const res = (m: Match, me: Part): [string, string, string] =>
  m.remake ? ['d', 'Remake', 'draw'] : me.win ? ['w', 'Win', 'win'] : ['n', 'Loss', 'loss'];

/** [eigenes Team, Gegner] */
export function teams(m: Match, me: Part): [Part[], Part[]] {
  return [m.p.filter((p) => p.team === me.team), m.p.filter((p) => p.team !== me.team)];
}

/** Gegner auf derselben Position, sonst an derselben Stelle der Liste */
export function laneOpp(m: Match, me: Part) {
  const [A, E] = teams(m, me);
  return E.find((p) => p.pos && p.pos === me.pos) ?? E[A.indexOf(me)] ?? E[0];
}

export const QF: Record<string, (q: number) => boolean> = { all: () => true, solo: (q) => q === 420, flex: (q) => q === 440 };

export type ChampStat = { id: number; g: number; w: number; k: number; d: number; a: number; cs: number; min: number };
export function champStats(L: Match[], puuid: string): ChampStat[] {
  const C = new Map<number, ChampStat>();
  for (const m of L) {
    if (m.remake) continue;
    const me = meOf(m, puuid);
    const c = C.get(me.champ) ?? { id: me.champ, g: 0, w: 0, k: 0, d: 0, a: 0, cs: 0, min: 0 };
    c.g++; c.w += +me.win; c.k += me.k; c.d += me.d; c.a += me.a; c.cs += me.cs; c.min += m.dur / 60;
    C.set(me.champ, c);
  }
  return [...C.values()];
}

export type Mate = { puuid: string; name: string; tag: string; g: number; w: number };
export function playedWith(L: Match[], puuid: string): Mate[] {
  const C = new Map<string, Mate>();
  for (const m of L.slice(0, 20)) {
    if (m.remake) continue;
    const me = meOf(m, puuid);
    for (const p of teams(m, me)[0]) {
      if (p.puuid === puuid) continue;
      const c = C.get(p.puuid) ?? { puuid: p.puuid, name: p.name, tag: p.tag, g: 0, w: 0 };
      c.g++; c.w += +m.p.find((x) => x.puuid === puuid)!.win;
      C.set(p.puuid, c);
    }
  }
  return [...C.values()].filter((c) => c.g > 1).sort((x, y) => y.g - x.g).slice(0, 4);
}
