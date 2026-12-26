// Kleine Bausteine als HTML, gleiche Klassen wie im Mockup.
import { S } from './store.svelte';
import { esc, hash, clamp } from './fmt';
import type { Rank } from './api';

export const DD = 'https://ddragon.leagueoflegends.com';
const CREST = 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests/';
export const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
const TIERC = ['#7D7672', '#A97C5A', '#A3AEBD', '#CFA94F', '#55B0A4', '#45A873', '#7C9AEB', '#B77BD8', '#D46A6A', '#5FC4E8'];
export const ROLE_OF: Record<string, string> = { TOP: 'Top', JUNGLE: 'Jungle', MIDDLE: 'Mid', BOTTOM: 'Bot', UTILITY: 'Support' };
export const POS_OF: Record<string, string> = Object.fromEntries(Object.entries(ROLE_OF).map(([k, v]) => [v, k]));
/** Wer schlägt diesen Champion: [Gegner, dessen Winrate in %, Spiele], ab `min` Spielen, beste zuerst */
export function beaters(vs: [number, number, number][] | undefined, min = 5): [number, number, number][] {
  return (vs ?? []).filter(([, g]) => g >= min).map(([c, g, w]) => [c, ((g - w) / g) * 100, g] as [number, number, number]).filter((x) => x[1] > 50).sort((a, b) => b[1] - a[1]);
}
/** Winrate mit einer Nachkommastelle */
export const wr = (v: number) => v.toFixed(1) + '%';
const SHARD: Record<number, [string, string]> = {
  5008: ['AdaptiveForce', 'Adaptive force'], 5005: ['AttackSpeed', 'Attack speed'], 5007: ['CDRScaling', 'Ability haste'],
  5001: ['HealthScaling', 'Scaling health'], 5011: ['HealthPlus', 'Health'], 5013: ['Tenacity', 'Tenacity'],
  5010: ['MovementSpeed', 'Move speed'], 5002: ['Armor', 'Armor'], 5003: ['MagicRes', 'Magic resist'],
};
const QUEUES: Record<number, string> = {
  420: 'Ranked Solo', 440: 'Ranked Flex', 400: 'Normal Draft', 430: 'Normal Blind', 490: 'Quickplay', 480: 'Swiftplay',
  450: 'ARAM', 2400: 'ARAM Mayhem', 700: 'Clash', 720: 'ARAM Clash', 1700: 'Arena', 1710: 'Arena', 900: 'ARURF', 1010: 'ARURF',
  1900: 'URF', 1300: 'Nexus Blitz', 1020: 'One for All', 0: 'Custom',
  830: 'Co-op vs AI', 840: 'Co-op vs AI', 850: 'Co-op vs AI', 870: 'Co-op vs AI', 880: 'Co-op vs AI', 890: 'Co-op vs AI',
};
export const queueName = (q: number) => QUEUES[q] ?? 'Game';

const pic = (src: string, cls = '') => `<img src="${src}" class="${cls}" alt="" draggable="false">`;
const ver = () => S.dd?.version ?? '';

export const champ = (id: number) => S.dd?.champs[String(id)] ?? null;
export const champName = (id: number) => champ(id)?.[1] ?? 'Unknown';
export const champKey = (id: number) => champ(id)?.[0] ?? null;

export function ch(id: number | null, s = 34, c = '') {
  const x = id ? champ(id) : null;
  if (!x) return `<span class="ch none ${c}" style="--s:${s}px" aria-hidden="true">?</span>`;
  return `<span class="ch ${c}" style="--h:${hash(x[1]) % 360};--s:${s}px" aria-hidden="true">${esc(x[1].slice(0, 2))}${ver() ? pic(`${DD}/cdn/${ver()}/img/champion/${x[0]}.png`) : ''}</span>`;
}
export const itm = (id: number) => (id && ver() ? pic(`${DD}/cdn/${ver()}/img/item/${id}.png`, 'itm') : '<i></i>');

export function av(icon: number, name: string, s = 36, color = '#7F8DA5') {
  return `<span class="av" style="--s:${s - 4}px;--c:${color}" aria-hidden="true">${esc(name.slice(0, 1))}${icon && ver() ? pic(`${DD}/cdn/${ver()}/img/profileicon/${icon}.png`) : ''}</span>`;
}

/** Rang zum Anzeigen. Ohne Eintrag: Unranked. */
export function rank(r: Rank | null | undefined) {
  if (!r) return { t: 'Unranked', none: true, lp: 0, ti: -1, s: '' };
  const ti = TIERS.indexOf(r.tier);
  const name = r.tier.charAt(0) + r.tier.slice(1).toLowerCase();
  const apex = ti >= 7;
  return { t: apex ? name : `${name} ${r.div}`, none: false, lp: r.lp, ti, s: apex ? '' : r.div, c: TIERC[ti] ?? '#7D7672' };
}

/** Rang-Wappen von CommunityDragon, wie im Design (mockup2) */
export function crest(r: Rank | null | undefined, s = 40) {
  const t = r ? r.tier.toLowerCase() : 'unranked';
  return `<img class="crest" style="--s:${s}px;width:${s}px;height:${s}px" src="${CREST}${t}.svg" alt="" draggable="false">`;
}
/** Farbe einer Stufe */
export const tierColor = (r: Rank | null | undefined) => { const x = rank(r); return 'c' in x && x.c ? x.c : 'var(--mu)'; };

/** Logo: Tropfen auf Verlauf */
export const LOGO = `<span class="mark" aria-hidden="true"><svg viewBox="0 0 32 32"><defs><linearGradient id="lgA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9D8CFF"/><stop offset=".55" stop-color="#6E5BFF"/><stop offset="1" stop-color="#3FB8FF"/></linearGradient><linearGradient id="lgB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#E4E0FF"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#lgA)"/><path d="M16 6.5c3.8 4.6 6.6 8.2 6.6 11.6a6.6 6.6 0 0 1-13.2 0c0-3.4 2.8-7 6.6-11.6z" fill="url(#lgB)"/><path d="M12.9 18.6a3.2 3.2 0 0 0 2.9 3" stroke="#6E5BFF" stroke-width="1.7" fill="none" stroke-linecap="round" opacity=".55"/></svg></span>`;

export function emb(r: Rank | null | undefined) {
  const x = rank(r);
  const crest = x.none ? 'unranked' : r!.tier.toLowerCase();
  return `<span class="emb" aria-hidden="true"><svg viewBox="0 0 22 25" aria-hidden="true"><path d="M2 3.5 11 1l9 2.5V14c0 5-4 8.2-9 10-5-1.8-9-5-9-10z" fill="${x.none ? 'none' : x.c}" ${x.none ? 'stroke="#68758A" stroke-width="1.6" stroke-dasharray="3 2.4"' : ''}/>${x.none || !x.s ? '' : `<text x="11" y="15.6" text-anchor="middle" font-size="10" font-weight="800" fill="#0B0F16" font-family="var(--data)">${x.s}</text>`}</svg>${pic(CREST + crest + '.svg')}</span>`;
}

export function img2(src: string, t: string, s: number, c = '') {
  return `<span class="i2 ${c}" style="--s:${s}px" data-tip="${esc(t)}" role="img" aria-label="${esc(t)}">${pic(src)}</span>`;
}
export function spell(id: number, s: number) {
  const x = S.dd?.spells[String(id)];
  return x ? img2(`${DD}/cdn/${ver()}/img/spell/${x[0]}.png`, x[1], s) : `<span class="i2" style="--s:${s}px"></span>`;
}
export function rune(id: number, s: number) {
  const x = S.dd?.runes[String(id)];
  if (!x) return `<span class="rune" style="--s:${s}px"></span>`;
  return `<span class="rune" style="--s:${s}px" data-tip="${esc(x[0])}" role="img" aria-label="${esc(x[0])}">${pic(`${DD}/cdn/img/${x[1]}`)}</span>`;
}
/** Nur das Bild, für Stellen, deren Größe das CSS vorgibt */
export function runeImg(id: number) {
  const x = S.dd?.runes[String(id)], sh = SHARD[id];
  if (x) return `<img src="${DD}/cdn/img/${x[1]}" alt="${esc(x[0])}" data-tip="${esc(x[0])}" draggable="false">`;
  if (sh) return `<img src="${DD}/cdn/img/perk-images/StatMods/StatMods${sh[0]}Icon.png" alt="${esc(sh[1])}" data-tip="${esc(sh[1])}" draggable="false">`;
  return '<img alt="">';
}
export function spellIt(id: number) {
  const x = S.dd?.spells[String(id)];
  return `<span class="it">${x ? `<img src="${DD}/cdn/${ver()}/img/spell/${x[0]}.png" alt="${esc(x[1])}" data-tip="${esc(x[1])}" draggable="false">` : ''}</span>`;
}
export const runeName = (id: number) => S.dd?.runes[String(id)]?.[0] ?? '';
export function tree(id: number, s: number) {
  const x = S.dd?.runes[String(id)];
  return x ? img2(`${DD}/cdn/img/${x[1]}`, x[0], s, 'tree') : `<span class="i2 tree" style="--s:${s}px"></span>`;
}
export function shard(id: number, s: number) {
  const x = SHARD[id];
  return x ? img2(`${DD}/cdn/img/perk-images/StatMods/StatMods${x[0]}Icon.png`, x[1], s) : '';
}
/** Zauber, Schlüsselrune und Nebenbaum wie im Mockup */
export function setup(p: { spells: number[]; perks: number[]; styles: number[] }, s: number) {
  return `<span class="setup">${p.spells.map((x) => spell(x, s)).join('')}${rune(p.perks[0], s)}${tree(p.styles[1], s)}</span>`;
}

/** Stapel, das Leitmotiv */
export function stack(v: number, { n = 20, max = 100, h = 10, label = '' } = {}) {
  let o = '';
  for (let i = 0; i < n; i++) {
    const lo = (i / n) * max, hi = ((i + 1) / n) * max, f = clamp((v - lo) / (hi - lo), 0, 1);
    o += `<i style="--f:${f};--n:${i}"></i>`;
  }
  return `<span class="stk" style="--sh:${h}px" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${o}</span>`;
}

export const ticon = (s: number) => `<span class="tear" style="--s:${s}px" aria-hidden="true">${ver() ? pic(`${DD}/cdn/${ver()}/img/item/3070.png`) : 'T'}</span>`;

/** Absolute LP (400 je Stufe, 100 je Division) zurück in Rang und LP */
export function rankAbs(v: number) {
  if (v >= 2800) return { t: 'Master+', lp: v - 2800 };
  const ti = Math.floor(v / 400), d = Math.floor((v % 400) / 100);
  const n = TIERS[ti] ?? 'IRON';
  return { t: `${n.charAt(0) + n.slice(1).toLowerCase()} ${['IV', 'III', 'II', 'I'][d]}`, lp: v % 100 };
}
