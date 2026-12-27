// Nur Entwicklung: simuliertes Spiel im Browser, ohne League und ohne Riot-Daten. Alles erfunden.
// npm run dev, dann http://localhost:1420/?sim=live#game 
// Andere Zustände: sim=closed, idle, queue, found, pick, draft (letzte Sekunden, danach live). &public: ohne Riot-Schlüssel, &update: neues Update, &val: VALORANT läuft, &off: Auto pick setzt aus
import { mockIPC, mockWindows } from '@tauri-apps/api/mocks';

const DD = 'https://ddragon.leagueoflegends.com';
const get = (u: string) => fetch(u).then((r) => r.json());
const ver = (await get(`${DD}/api/versions.json`))[0];
const [C, SP, RU] = await Promise.all(['champion', 'summoner', 'runesReforged'].map((f) => get(`${DD}/cdn/${ver}/data/en_US/${f}.json`)));
const champs: Record<string, unknown[]> = {}, spells: Record<string, string[]> = {}, runes: Record<string, string[]> = {}, id: Record<string, number> = {};
for (const c of Object.values<any>(C.data)) { champs[c.key] = [c.id, c.name, c.info.attack, c.info.magic, c.info.defense, c.tags]; id[c.id] = +c.key; }
for (const s of Object.values<any>(SP.data)) spells[s.key] = [s.id, s.name];
for (const t of RU) { runes[t.id] = [t.name, t.icon]; for (const s of t.slots) for (const r of s.runes) runes[r.id] = [r.name, r.icon]; }

/** Vollständige Seite: Keystone, drei Runen aus dem Baum, zwei aus dem Nebenbaum */
function page(key: number, main: number, sub: number, n: number) {
  const tree = (t: number) => RU.find((x: any) => x.id === t).slots;
  const at = (s: any) => s.runes[n % s.runes.length].id as number;
  const a = tree(main), b = tree(sub);
  return { perks: [key, at(a[1]), at(a[2]), at(a[3]), at(b[1]), at(b[2])], styles: [main, sub], shards: [5008, 5008, 5001] };
}
type Row = [champ: string, name: string, pos: string, tier: string, div: string, lp: number, w: number, l: number, key: number, main: number, sub: number, spells: [number, number]];
const ROWS: Row[] = [
  ['Aatrox', 'Rivenfall', 'TOP', 'EMERALD', 'II', 54, 112, 104, 8010, 8000, 8400, [4, 12]],
  ['Viego', 'Kairo', 'JUNGLE', 'PLATINUM', 'I', 51, 88, 81, 8010, 8000, 8100, [4, 11]],
  ['Ahri', 'Nightshift', 'MIDDLE', 'DIAMOND', 'III', 61, 168, 144, 8112, 8100, 8200, [4, 14]],
  ['Jinx', 'Sunbreak', 'BOTTOM', 'EMERALD', 'IV', 12, 203, 211, 8008, 8000, 8200, [4, 7]],
  ['Nautilus', 'Velvet', 'UTILITY', 'DIAMOND', 'IV', 0, 141, 122, 8439, 8400, 8300, [4, 14]],
  ['Garen', 'Hollow', 'TOP', 'MASTER', 'I', 147, 310, 287, 8010, 8000, 8400, [4, 14]],
  ['Sejuani', '', 'JUNGLE', '', '', 0, 0, 0, 8439, 8400, 8000, [4, 11]],
  ['Talon', 'Ember', 'MIDDLE', 'DIAMOND', 'II', 88, 132, 84, 8112, 8100, 8000, [4, 14]],
  ['Kaisa', 'A very long name', 'BOTTOM', 'EMERALD', 'I', 77, 77, 71, 8008, 8000, 8300, [4, 7]],
  ['Lulu', 'Lumen', 'UTILITY', '', '', 0, 0, 0, 8214, 8200, 8400, [4, 3]],
];
const P = ROWS.map((r, i) => ({ r, i, team: i < 5 ? 100 : 200, puuid: r[1] ? `sim-${i}` : null, champ: id[r[0]], page: page(r[8], r[9], r[10], i) }));
const ME = P[2], ME_ID = 'sim-2', start = Date.now() - 95_000;
const me = { puuid: ME_ID, platform: 'euw1', name: 'Nightshift', tag: 'EUW', live: true };
const ranksOf = (r: Row) => (r[3] ? [{ q: 'solo', tier: r[3], div: r[4], lp: r[5], w: r[6], l: r[7] }] : []);
const profile = { puuid: ME_ID, platform: 'euw1', name: me.name, tag: me.tag, icon: 4568, level: 412, ranks: ranksOf(ME.r), mastery: [[ME.champ, 7, 200000, 0]], more: false, updated: Date.now(),
  matches: Array.from({ length: 12 }, (_, n) => ({ id: `SIM_${n}`, queue: n % 4 ? 420 : 440, start: Date.now() - (n * 5 + 2) * 36e5, dur: 1500 + n * 60, remake: false, p: P.map((q, i) => {
    const c = i === 2 ? [ME.champ, id.Orianna, ME.champ, id.Syndra][n % 4] : q.champ, blue = i < 5;
    return { puuid: q.puuid ?? `x${i}`, name: q.r[1] || 'Someone', tag: 'EUW', champ: c, team: q.team, pos: q.r[2], win: blue === n % 5 > 1, k: (n * 3 + i) % 12, d: (n + i) % 8, a: (n * 5 + i) % 14, cs: 150 + i * 9, lv: 16, items: [3157, 3020, 4645, 3089, 0, 0, 3363], spells: q.r[11], ...q.page, dmg: 18000 + i * 900, vis: 20 + i, gold: 11000 + i * 200, kp: 40 + n };
  }) })) };

function player(puuid: string, deep: boolean) {
  const p = P.find((x) => x.puuid === puuid)!, i = p.i, o: any = { ranks: ranksOf(p.r), mastery: [5, 50000] };
  if (!deep) return o;
  const form = Array.from({ length: 10 }, (_, j) => (i * 7 + j * j * 3 + (j >> 1)) % 5 > 1), g = i === 3 ? 0 : 1 + (i * 3) % 7, w = Math.min(g, Math.ceil(g * 0.6));
  return { ...o, games: 10, form, all: [52 + i * 3, 48 - i, 71], champ: [g, w], kda: [6 * g, 4 * g, 8 * g], roles: { [p.r[2]]: 7, [p.r[2] === 'TOP' ? 'JUNGLE' : 'TOP']: 3 },
    // Spieler 7 hatte zuletzt einen anderen Keystone: dann bleibt es beim Keystone aus diesem Spiel
    page: g ? (i === 7 ? { ...p.page, perks: [8128, ...p.page.perks.slice(1)] } : p.page) : null };
}
const T0 = Date.now(), draft = new URLSearchParams(location.search).get('sim') === 'draft', LEN = 15;
const cell = (p: (typeof P)[number]) => ({ cell: p.i, champ: p.champ, intent: 0, pos: p.team === 100 ? p.r[2].toLowerCase() : '', name: p.team === 100 ? p.r[1] : undefined });
const Q = new URLSearchParams(location.search), pub = Q.has('public');
const team = (L: (typeof P)[number][], hide = 0) => L.map((p, i) => ({ ...cell(p), champ: i >= 5 - hide ? 0 : p.champ }));
function game() {
  const left = LEN - (Date.now() - T0) / 1000, sec = (Date.now() - T0) / 1000, q = { queue: 420, qname: 'Ranked Solo/Duo' };
  const cs = { me: 2, at: Date.now(), bansA: [id.Zed, id.Yasuo, id.Vayne, id.Teemo, id.Yone], bansE: [id.Thresh, id.Akali, id.Syndra, id.Vi, id.Ornn] };
  switch (Q.get('sim')) {
    case 'closed': return { phase: 'Closed' };
    case 'idle': return { phase: 'None' };
    case 'queue': return { phase: 'Matchmaking', ...q, inq: 42 + sec, est: 105 };
    case 'found': return { phase: 'ReadyCheck', ...q, inq: 42, rc: 'None', rct: 1 };
    case 'pick': return { phase: 'ChampSelect', ...q, cs: { ...cs, left: Math.max(1, Math.ceil(27 - sec)), tphase: 'BAN_PICK', my: team(P.slice(0, 5), 1), their: team(P.slice(5), 2) } };
  }
  if (!draft || left <= 0) return { phase: 'InProgress', queue: 420 };
  return { phase: 'ChampSelect', ...q, cs: { ...cs, left: Math.ceil(left), tphase: 'FINALIZATION', my: team(P.slice(0, 5)), their: team(P.slice(5)) } };
}
const DAY = 864e5, lpLine = (base: number, k: number) => Array.from({ length: 24 }, (_, i) => [Date.now() - (24 - i) * DAY, base + Math.round(Math.sin(i / 3 + k) * 60 + i * 6)]);
const ACC = [['sim-2', 'Nightshift', 'EUW', 4568, 'DIAMOND', 'III', 61, 168, 144, 2461], ['a2', 'Coldfront', '7741', 3150, 'EMERALD', 'IV', 75, 84, 62, 2075], ['a3', 'Desolate', 'void', 5212, 'PLATINUM', 'I', 20, 51, 49, 1920], ['a4', 'A very long name', 'EUW', 23, '', '', 0, 0, 0, 0]]
  .map(([puuid, name, tag, icon, tier, div, lp, w, l, abs], i) => ({ puuid, platform: 'euw1', name, tag, icon, level: 412 - i * 90, expired: i === 2, login: true, ranks: tier ? [{ q: 'solo', tier, div, lp, w, l }] : [], solo: abs ? lpLine(abs as number - 140, i) : [], flex: [], lp: { a: 22, b: -19, c: 21 }, prov: null }));
const answers: Record<string, (a: any) => unknown> = {
  'plugin:updater|check': () => (Q.has('update') ? { rid: 1, currentVersion: '0.2.0', version: '9.9.9', rawJson: {} } : null), 'plugin:updater|download': () => 2, 'plugin:updater|install': () => { console.info('update install'); return null; },
  games: () => ({ have: ['lol', 'tft', 'val'], run: Q.has('val') ? ['val'] : [] }), client_start: () => true, cs_auto: () => (Q.has('off') ? { kind: 'off', pos: 'jungle' } : null),
  me: () => me, caps: () => ({ riot: !pub, server: !pub }), platforms: () => [['euw1', 'EUW']], accounts: () => ACC, recent: () => [], app_ready: () => 0,
  static_data: () => ({ version: ver, champs, spells, runes }), profile_cached: (a) => (a.puuid === ME_ID ? profile : null), profile_refresh: () => profile, ranks: () => ({}),
  game_state: game, counters: (a) => Object.fromEntries(a.list.split(',').map((k: string) => [k, { pos: P.find((p) => p.champ === +k.split(':')[0])?.r[2] ?? 'MIDDLE', g: 900, w: 450, vs: ['Annie', 'Galio', 'Vex', 'Lissandra', 'Malzahar', 'Orianna'].map((c, i) => [id[c], 100, 40 + i]) }])), champ_stats: () => ({ matches: 0, g: 0, runes: [{ ...ME.page, g: 10, w: 5 }], spells: [[4, 14, 10, 5]] }), import_runes: (a) => { console.info('import_runes', JSON.stringify(a)); return null; },
  // Wie Riot: im laufenden Spiel nur der Keystone
  live_game: () => ({ id: 1, queue: 420, start, p: P.map((p) => ({ puuid: p.puuid, name: p.r[1], tag: 'EUW', team: p.team, champ: p.champ, spells: p.r[11], icon: 1, perks: [p.r[8]], styles: [p.r[9], p.r[10]] })) }),
  live_player: (a) => player(a.puuid, a.deep),
  live_client: () => ({ t: (Date.now() - start) / 1000, p: P.map((p) => ({ champ: p.r[0], pos: p.r[2] })), perks: ME.page.perks, shards: ME.page.shards }),
};
mockWindows('main');
mockIPC((cmd, a) => answers[cmd]?.(a) ?? null, { shouldMockEvents: true });
