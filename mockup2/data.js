'use strict';
// Testdaten für Mockup 2. Alles erfunden, nur Champion-, Item- und Runenbilder kommen von Data Dragon.
const DD = 'https://ddragon.leagueoflegends.com';
const CREST = 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests/';
let VER = '16.24.1';
const TIERS = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Emerald', 'Diamond', 'Master'];
const TIERC = ['#8B8380', '#B6845F', '#A9B4C2', '#E0B654', '#4FC1B0', '#3FBF7F', '#7FA0FF', '#C084FC'];
const DIV = ['IV', 'III', 'II', 'I'];
const ROLES = [['TOP', 'Top'], ['JUNGLE', 'Jungle'], ['MIDDLE', 'Mid'], ['BOTTOM', 'Bot'], ['UTILITY', 'Support'], ['FILL', 'Fill']];
const QUEUES = [['420', 'Solo/Duo'], ['440', 'Flex'], ['400', 'Normal'], ['450', 'ARAM']];

const NOW = Date.now(), H = 36e5, DAY = 864e5;
function rng(s) { return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

// Champions: Data-Dragon-Key, Name, Hauptrolle
const CH = {
  Ahri: ['Ahri', 'MIDDLE'], Syndra: ['Syndra', 'MIDDLE'], Orianna: ['Orianna', 'MIDDLE'], Viktor: ['Viktor', 'MIDDLE'], Sylas: ['Sylas', 'MIDDLE'], Zed: ['Zed', 'MIDDLE'], Yasuo: ['Yasuo', 'MIDDLE'], Akali: ['Akali', 'MIDDLE'], Talon: ['Talon', 'MIDDLE'], Katarina: ['Katarina', 'MIDDLE'],
  LeeSin: ['Lee Sin', 'JUNGLE'], Viego: ['Viego', 'JUNGLE'], Vi: ['Vi', 'JUNGLE'], Sejuani: ['Sejuani', 'JUNGLE'], JarvanIV: ['Jarvan IV', 'JUNGLE'], Nocturne: ['Nocturne', 'JUNGLE'],
  Garen: ['Garen', 'TOP'], Camille: ['Camille', 'TOP'], Aatrox: ['Aatrox', 'TOP'], Ornn: ['Ornn', 'TOP'], KSante: ["K'Sante", 'TOP'], Renekton: ['Renekton', 'TOP'],
  Jinx: ['Jinx', 'BOTTOM'], Kaisa: ["Kai'Sa", 'BOTTOM'], Ezreal: ['Ezreal', 'BOTTOM'], Jhin: ['Jhin', 'BOTTOM'], Caitlyn: ['Caitlyn', 'BOTTOM'], Sivir: ['Sivir', 'BOTTOM'],
  Thresh: ['Thresh', 'UTILITY'], Nautilus: ['Nautilus', 'UTILITY'], Lulu: ['Lulu', 'UTILITY'], Leona: ['Leona', 'UTILITY'], Karma: ['Karma', 'UTILITY'], Milio: ['Milio', 'UTILITY'],
};
const cname = (k) => CH[k]?.[0] ?? k;

// Accounts
const ACC = [
  { id: 'a1', name: 'Nightshift', tag: 'EUW', region: 'EUW', icon: 4568, level: 412, tier: 6, div: 3, lp: 61, w: 168, l: 144, flex: [5, 1, 22], last: NOW - 2 * H, main: 'Ahri', color: '#7C6CFF', today: [3, 1, 38] },
  { id: 'a2', name: 'Coldfront', tag: '7741', region: 'EUW', icon: 3150, level: 188, tier: 5, div: 0, lp: 75, w: 84, l: 62, flex: null, last: NOW - 26 * H, main: 'LeeSin', color: '#F5A524', today: null },
  { id: 'a3', name: 'Desolate', tag: 'vo1d', region: 'EUW', icon: 5367, level: 96, tier: 4, div: 1, lp: 40, w: 39, l: 40, flex: [4, 0, 56], last: NOW - 3 * DAY, main: 'Jinx', color: '#2DD4BF', today: null },
  { id: 'a4', name: 'bitterkalt', tag: 'void', region: 'EUW', icon: 29, level: 67, tier: 5, div: 0, lp: 75, w: 64, l: 51, flex: [1, 3, 28], last: NOW - 6 * DAY, main: 'Thresh', color: '#E879F9', today: null, expired: true },
  { id: 'a5', name: 'Fresh Start', tag: 'NEW', region: 'EUW', icon: 6, level: 31, tier: -1, prov: 3, w: 0, l: 0, flex: null, last: NOW - 9 * DAY, main: 'Garen', color: '#A3E635', today: null },
];
// LP-Verlauf: absolute LP (tier*400+div*100+lp), die ersten Punkte geschätzt
function lpHistory(a, seed) {
  if (a.tier < 0) return [];
  const r = rng(seed), end = a.tier * 400 + a.div * 100 + a.lp, n = 46, pts = [];
  let v = end - 180 - r() * 120;
  for (let i = 0; i < n; i++) {
    v += (r() < 0.54 ? 1 : -1) * (16 + r() * 8);
    pts.push({ t: NOW - (n - i) * 0.55 * DAY, v: Math.round(v) });
  }
  const shift = end - pts[n - 1].v;
  pts.forEach((p, i) => (p.v += Math.round((shift * i) / (n - 1))));
  pts.forEach((p, i) => (p.est = i < 18));
  return pts;
}
ACC.forEach((a, i) => (a.hist = lpHistory(a, 7 + i * 13)));
const absRank = (v) => { const t = Math.min(7, Math.floor(v / 400)); if (t >= 7) return { t: 'Master', lp: v - 2800 }; const d = Math.floor((v % 400) / 100); return { t: `${TIERS[t]} ${DIV[d]}`, lp: v % 100 }; };

// Spiele für das Profil
const ITEMS = {
  MIDDLE: [6655, 3020, 4645, 3157, 3089, 3135], JUNGLE: [6692, 3047, 3071, 6333, 3053, 3026], TOP: [3078, 3047, 3053, 6333, 3065, 3742],
  BOTTOM: [3031, 3006, 3094, 3036, 3072, 3046], UTILITY: [3190, 3117, 3109, 3050, 2065, 3222],
};
const SPELLS = { MIDDLE: ['SummonerFlash', 'SummonerDot'], JUNGLE: ['SummonerFlash', 'SummonerSmite'], TOP: ['SummonerFlash', 'SummonerTeleport'], BOTTOM: ['SummonerFlash', 'SummonerHeal'], UTILITY: ['SummonerFlash', 'SummonerExhaust'] };
const NAMES = ['Rivenfall', 'Moonlit', 'Kairo', 'Sunbreak', 'Velvet', 'Hollow', 'Driftwood', 'Ember', 'Quietus', 'Lumen', 'Pale Fox', 'Aster', 'Okami', 'Tidecall', 'Nox'];
function makeMatches(seed, main) {
  const r = rng(seed), out = [], mains = [main, 'Syndra', 'Orianna', 'Viktor', 'Sylas'];
  for (let i = 0; i < 14; i++) {
    const champ = i % 3 === 2 ? mains[1 + Math.floor(r() * 4)] : mains[0];
    const pos = CH[champ][1], win = r() < 0.56, dur = 1380 + Math.floor(r() * 900);
    const k = Math.floor(r() * 12) + (win ? 3 : 0), d = Math.floor(r() * 8) + (win ? 0 : 2), a = Math.floor(r() * 14) + 2;
    const keys = Object.keys(CH);
    const team = (w) => ROLES.slice(0, 5).map(([p], j) => {
      const pool = keys.filter((x) => CH[x][1] === p);
      const c = j === ROLES.findIndex((x) => x[0] === pos) && w === win ? champ : pool[Math.floor(r() * pool.length)];
      return { champ: c, name: NAMES[Math.floor(r() * NAMES.length)], k: Math.floor(r() * 11), d: Math.floor(r() * 9), a: Math.floor(r() * 15), dmg: 9000 + Math.floor(r() * 26000), cs: 30 + Math.floor(r() * 220), vis: 8 + Math.floor(r() * 50), me: c === champ && w === win };
    });
    out.push({
      id: 'm' + i, champ, pos, win, dur, k, d, a, cs: Math.floor((dur / 60) * (5.5 + r() * 3)), dmg: 14000 + Math.floor(r() * 24000), vis: 12 + Math.floor(r() * 30),
      queue: i % 5 === 3 ? 'Ranked Flex' : i % 7 === 4 ? 'Normal Draft' : 'Ranked Solo/Duo', at: NOW - (i * 9 + 2) * H - r() * 4 * H,
      items: ITEMS[pos], spells: SPELLS[pos], lp: i % 7 === 4 ? null : win ? 18 + Math.floor(r() * 8) : -(16 + Math.floor(r() * 8)), kp: 40 + Math.floor(r() * 35),
      blue: team(win), red: team(!win), gold: Array.from({ length: Math.floor(dur / 60) }, (_, m) => Math.round((win ? 1 : -1) * m * 70 * r() + (r() - 0.5) * 900)),
    });
  }
  return out;
}
const MATCHES = makeMatches(101, 'Ahri');
const DUOS = [{ name: 'Moonlit', tag: 'EUW', icon: 3379, g: 23, w: 15 }, { name: 'Kairo', tag: '0001', icon: 4891, g: 11, w: 5 }, { name: 'Velvet', tag: 'EUW', icon: 1394, g: 8, w: 6 }];

// Champion-Werte vom Server (Emerald+, EUW)
const STATS = {
  Ahri: { pos: 'MIDDLE', wr: 51.8, pr: 9.4, br: 4.1, games: 18240, items: [6655, 3020, 4645, 3157, 3089, 3135], spells: ['SummonerFlash', 'SummonerDot'],
    runes: { styles: [8100, 8200], perks: [8112, 8126, 8138, 8106, 8226, 8210], shards: [5008, 5008, 5001] },
    strong: [['Yasuo', 55.1], ['Akali', 54.0], ['Sylas', 53.2], ['Zed', 52.9]], weak: [['Talon', 46.2], ['Katarina', 47.0], ['Syndra', 47.9], ['Viktor', 48.6]] },
};
// Draft
const DRAFT = {
  my: [{ pos: 'TOP', champ: 'Aatrox', name: 'Rivenfall' }, { pos: 'JUNGLE', champ: 'Viego', name: 'Kairo' }, { pos: 'MIDDLE', champ: null, intent: 'Ahri', name: 'Nightshift', me: true }, { pos: 'BOTTOM', champ: 'Jinx', name: 'Sunbreak' }, { pos: 'UTILITY', champ: null, name: 'Velvet' }],
  their: [{ champ: 'Talon' }, { champ: 'Sejuani' }, { champ: null }, { champ: 'Kaisa' }, { champ: null }],
  bansA: ['Zed', 'Yasuo', 'LeeSin', null, null], bansE: ['Thresh', 'Akali', 'Viktor', null, null],
};
const SUGG = [['Ahri', 54.2, 64, 58], ['Orianna', 52.8, 38, 61], ['Syndra', 51.1, 41, 55], ['Viktor', 52.3, 27, 52], ['Galio', 53.9, 14, 57]];
// Live
const LIVE = {
  blue: [['Aatrox', 'Rivenfall', 6, 2, 54, 112, 'TOP'], ['Viego', 'Kairo', 5, 3, 51, 88, 'JUNGLE'], ['Ahri', 'Nightshift', 6, 3, 58, 64, 'MIDDLE', true], ['Jinx', 'Sunbreak', 5, 1, 49, 203, 'BOTTOM'], ['Nautilus', 'Velvet', 6, 0, 56, 41, 'UTILITY']],
  red: [['Garen', 'Hollow', 5, 2, 47, 310, 'TOP'], ['Sejuani', null, -1, 0, 0, 0, 'JUNGLE'], ['Talon', 'Ember', 6, 2, 61, 132, 'MIDDLE'], ['Kaisa', 'Quietus', 6, 1, 52, 77, 'BOTTOM'], ['Lulu', 'Lumen', 5, 3, 50, 19, 'UTILITY']],
};
const RECENT = [{ name: 'Moonlit', tag: 'EUW', icon: 3379, rank: 'Diamond II' }, { name: 'Kairo', tag: '0001', icon: 4891, rank: 'Emerald I' }, { champ: 'Talon' }];
