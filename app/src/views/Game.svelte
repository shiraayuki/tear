<script lang="ts">
  // Game: schaltet nach Spielzustand um. Nur echte Daten: Draft aus dem League-Client,
  // Vorschläge und Runen aus den eigenen Spielen, Live-Spieler über Riots Spectator-Daten.
  // Counter und Winrates aller Spieler kommen vom eigenen Tear-Server, ohne ihn fehlen sie.
  import { onDestroy, tick, untrack } from 'svelte';
  import { flip as flipAnim } from 'svelte/animate';
  import { S, DEV, PERSONAL, go } from '../lib/store.svelte';
  import Seg from '../lib/Seg.svelte';
  import AutoOpts from '../lib/AutoOpts.svelte';
  import { api, errText, type ChampStats, type Counter, type CsPlayer, type LiveClient, type LiveGame, type LivePart, type LiveStats, type Profile } from '../lib/api';
  import { beaters, ch, champ, champName, champKey, crest, queueName, rank, runeImg, spellIt, tierColor, wr, DD, POS_OF, ROLE_OF } from '../lib/parts';
  import { ic, role } from '../lib/icons';
  import { mmss, pct, nf } from '../lib/fmt';
  import { meOf } from '../lib/stats';
  import { toast } from '../lib/ui';

  const ROLES = ['Top', 'Jungle', 'Mid', 'Bot', 'Support'];
  const POS: Record<string, string> = { top: 'Top', jungle: 'Jungle', middle: 'Mid', bottom: 'Bot', utility: 'Support' };
  const SR = new Set([400, 420, 430, 440, 480, 490, 700]);

  let now = $state(Date.now());
  const clock = setInterval(() => (now = Date.now()), 250);
  onDestroy(() => clearInterval(clock));

  const ph = $derived(S.game.phase);
  const kind = $derived(
    ph === 'Closed' ? 'closed' : ph === 'Starting' ? 'starting'
    : ph === 'Matchmaking' ? 'queue' : ph === 'ReadyCheck' ? 'found'
    : ph === 'ChampSelect' ? 'draft' : ['GameStart', 'InProgress', 'Reconnect'].includes(ph) ? 'live' : 'idle');

  /* ---------- Warteschlange ---------- */
  let qAt = $state({ inq: 0, t: 0 });
  $effect(() => { const g = S.game; if (g.inq != null) untrack(() => (qAt = { inq: g.inq!, t: Date.now() })); });
  const qSec = $derived(Math.floor(qAt.inq + (now - qAt.t) / 1000));

  /* ---------- Eigene Spiele für Vorschläge und Runen ---------- */
  let mine = $state<Profile | null>(null);
  $effect(() => {
    const m = S.me;
    if (!m || (kind !== 'draft' && kind !== 'live')) return;
    untrack(() => { if (mine?.puuid !== m.puuid) api.cached(m.puuid).then((p) => (mine = p)); });
  });

  /* ---------- Dodge: zweimal klicken, damit es nicht aus Versehen passiert ---------- */
  let dAsk = $state(false), dT = 0;
  async function dodge() {
    if (!dAsk) { dAsk = true; clearTimeout(dT); dT = window.setTimeout(() => (dAsk = false), 3000); return; }
    dAsk = false; clearTimeout(dT);
    if (!(await api.dodge().catch(() => false))) toast('Could not dodge');
  }

  /* ---------- Queue-Steuerung ---------- */
  const QUEUES: [string, string][] = [['420', 'Solo/Duo'], ['440', 'Flex'], ['400', 'Normal'], ['450', 'ARAM']];
  const POSL: [string, string][] = [['TOP', 'Top'], ['JUNGLE', 'Jungle'], ['MIDDLE', 'Mid'], ['BOTTOM', 'Bot'], ['UTILITY', 'Support'], ['FILL', 'Fill']];
  let lob = $state<{ queue: number; members: number; leader: boolean; pos: string[] } | null>(null);
  $effect(() => { if (kind === 'idle') { S.game.phase; api.lobby().then((l) => (lob = l)).catch(() => (lob = null)); } });
  const party = $derived(!!lob && lob.members > 1);
  const qSel = $derived(party && lob ? lob.queue : S.opt.queue);
  const roles = $derived([400, 420, 440].includes(qSel));
  let qBusy = $state(false);
  function setPos(i: number, v: string) {
    const p = [...S.opt.pos];
    p[i] = v;
    // Dieselbe Rolle zweimal: die beiden tauschen
    if (v !== 'FILL' && p[1 - i] === v) p[1 - i] = S.opt.pos[i];
    S.opt.pos = p;
  }
  const posName = (p: string) => POSL.find((x) => x[0] === p)?.[1] ?? 'Fill';
  const lane = (p: string) => ({ TOP: 'Top', JUNGLE: 'Jungle', MIDDLE: 'Mid', BOTTOM: 'Bot', UTILITY: 'Support' } as Record<string, string>)[p] ?? '';
  let rOpen = $state<{ i: number; x: number; y: number; btn: HTMLElement } | null>(null);
  function openRole(i: number, e: MouseEvent) {
    const b = e.currentTarget as HTMLElement, r = b.getBoundingClientRect();
    rOpen = rOpen?.i === i ? null : { i, x: r.left + r.width / 2, y: r.top - 8, btn: b };
    if (rOpen) tick().then(() => (document.querySelector('.rpk button[aria-pressed=true], .rpk button') as HTMLElement | null)?.focus());
  }
  function closeRole() { const b = rOpen?.btn; rOpen = null; b?.focus(); }
  function roleKey(e: KeyboardEvent) {
    const L = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button')], i = L.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeRole(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); L[(i + (e.key === 'ArrowRight' ? 1 : -1) + L.length) % L.length]?.focus(); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); (e.key === 'Home' ? L[0] : L.at(-1))?.focus(); }
  }
  /* Match found: Accept bekommt den Fokus, die Seitenleiste ist so lange gesperrt */
  $effect(() => {
    const on = kind === 'found' && !accepted;
    if (on) tick().then(() => (document.querySelector('.acc-btn') as HTMLElement | null)?.focus());
    const side = document.getElementById('side');
    if (side) side.inert = on;
    return () => { if (side) side.inert = false; };
  });
  function pickRole(v: string) { if (!rOpen) return; const b = rOpen.btn; setPos(rOpen.i, v); rOpen = null; b.focus(); }

  async function findMatch() {
    qBusy = true;
    try { await api.queueStart(qSel, S.opt.pos[0] === 'FILL' ? ['FILL', 'UNSELECTED'] : S.opt.pos); }
    catch (e) { toast(errText(e)); }
    finally { qBusy = false; }
  }

  /* ---------- Draft ---------- */
  const cs = $derived(S.game.cs);
  const left = $derived(cs ? Math.max(0, Math.ceil(cs.left - (now - cs.at) / 1000)) : 0);
  const order = (L: CsPlayer[]) => (ROLES.every((r) => L.some((p) => POS[p.pos] === r)) ? ROLES.map((r) => L.find((p) => POS[p.pos] === r)!) : L);
  const meCs = $derived(cs?.my.find((p) => p.cell === cs.me));
  const myPos = $derived(POS[meCs?.pos ?? ''] ?? '');
  const taken = $derived(new Set(cs ? [...cs.bansA, ...cs.bansE, ...cs.my.filter((p) => p.cell !== cs.me).map((p) => p.champ), ...cs.their.map((p) => p.champ)].filter(Boolean) : []));

  /* Counter vom Server: eigenes Team mit Rolle, Gegner ohne (der Server nimmt deren Hauptrolle) */
  let cnt = $state<Record<string, Counter>>({});
  const keyOf = (c: number, R: string) => `${c}:${POS_OF[R] ?? ''}`;
  const cntList = $derived(cs ? [...cs.my.map((p) => p.champ || p.intent ? keyOf(p.champ || p.intent, POS[p.pos] ?? '') : ''), ...cs.their.map((p) => (p.champ || p.intent ? `${p.champ || p.intent}:` : ''))].filter(Boolean).join(',') : '');
  $effect(() => {
    const L = cntList;
    if (!L) return;
    api.counters(L).then((v) => { if (cntList === L) cnt = { ...cnt, ...v }; }).catch(() => {});
  });
  $effect(() => { if (kind !== 'draft') cnt = {}; });
  /** Rolle eines Gegners: seine meistgespielte laut Server */
  const enemyRole = (c: number) => ROLE_OF[cnt[`${c}:`]?.pos ?? ''] ?? '';
  const cntOf = (c: number, R: string, en: boolean) => cnt[en ? `${c}:` : keyOf(c, R)];
  /** Gegner auf deiner Rolle */
  const laneOpp = $derived(cs && myPos ? (cs.their.map((p) => p.champ || p.intent).find((c) => c && enemyRole(c) === myPos) ?? 0) : 0);
  const MIN = 5;
  /** Gegner nach ihrer Hauptrolle ordnen, wenn jede Rolle genau einmal vorkommt */
  function orderEnemy(L: CsPlayer[]) {
    const R = L.map((p) => (p.champ || p.intent ? enemyRole(p.champ || p.intent) : ''));
    return ROLES.every((r) => R.filter((x) => x === r).length === 1) ? ROLES.map((r) => L[R.indexOf(r)]) : L;
  }
  /** Bis zu 5 Champions, die diesen schlagen: [Champion, Winrate, schon gewählt] */
  function counterList(c: number, R: string, en: boolean): [number, number, boolean][] {
    if (!cs) return [];
    const own = new Set(cs.my.map((p) => p.champ).filter(Boolean)), foe = new Set(cs.their.map((p) => p.champ).filter(Boolean));
    const bans = new Set([...cs.bansA, ...cs.bansE]);
    // Gegen einen Gegner helfen eigene Champions; was der Gegner schon hat, fällt weg (und umgekehrt)
    const [mineSide, other] = en ? [own, foe] : [foe, own];
    return beaters(cntOf(c, R, en)?.vs, MIN).filter(([x]) => !bans.has(x) && !other.has(x)).slice(0, 5).map(([x, v]) => [x, v, mineSide.has(x)]);
  }

  type Sug = { id: number; g: number; w: number; m: number | null };
  const sugs = $derived.by(() => {
    const C = new Map<number, Sug>();
    if (mine) for (const m of mine.matches) {
      if (m.remake || !SR.has(m.queue)) continue;
      const me = meOf(m, mine.puuid);
      if (myPos && ROLE_OF[me.pos] !== myPos) continue;
      const c = C.get(me.champ) ?? { id: me.champ, g: 0, w: 0, m: null };
      c.g++; c.w += +me.win;
      C.set(me.champ, c);
    }
    // Gegen den Gegner auf deiner Rolle: Winrate aller Spieler, dazu die besten Counter
    const opp = laneOpp ? cnt[`${laneOpp}:`] : null;
    if (opp) {
      for (const [c, g, w] of opp.vs) if (g >= MIN) { const x = C.get(c); if (x) x.m = ((g - w) / g) * 100; }
      for (const [c, m] of beaters(opp.vs, MIN).slice(0, 5)) if (!C.has(c)) C.set(c, { id: c, g: 0, w: 0, m });
    }
    const score = (x: Sug) => (x.m ?? 48) + (x.g ? ((x.w / x.g) * 100 - 50) * x.g / (x.g + 15) : -2);
    const L = [...C.values()].filter((c) => !taken.has(c.id));
    return (opp ? L.sort((a, b) => score(b) - score(a)) : L.sort((a, b) => b.g - a.g || b.w - a.w)).slice(0, 5);
  });
  let pick = $state(0);
  const myChamp = $derived(meCs?.champ || meCs?.intent || 0);
  // Ein angeklickter Vorschlag gilt nur, bis du im Client etwas anderes wählst oder er weg ist
  const sel = $derived((pick && !meCs?.champ && !taken.has(pick) ? pick : 0) || myChamp || sugs[0]?.id || 0);
  $effect(() => { if (kind !== 'draft') { pick = 0; imported = 0; } });
  let lastMine = 0;
  $effect(() => { const c = myChamp; untrack(() => { if (c !== lastMine) { lastMine = c; pick = 0; } }); });

  /** Runen aus dem letzten eigenen Spiel mit dem Champion, sonst die häufigste Seite aller Spieler */
  let selStats = $state<ChampStats | null>(null);
  $effect(() => {
    const c = sel, R = myPos;
    if (kind !== 'draft' || !c) return;
    api.champStats(c, POS_OF[R]).then((v) => { if (sel === c) selStats = v; }).catch(() => (selStats = null));
  });
  const page = $derived.by(() => {
    if (mine && sel) for (const m of mine.matches) { const me = meOf(m, mine.puuid); if (me.champ === sel && me.perks.length >= 6) return { ...me, all: false }; }
    const r = selStats?.runes?.[0], sp = selStats?.spells?.[0];
    if (r && sel) return { styles: r.styles, perks: r.perks, shards: r.shards, spells: sp ? [sp[0], sp[1]] : [], all: true };
    return null;
  });
  let imported = $state(0);
  async function importRunes() {
    if (!page) return;
    try {
      await api.importRunes(champName(sel), page.styles, [...page.perks.slice(0, 6), ...page.shards.slice(0, 3)]);
      imported = sel;
    } catch (e) { toast(errText(e)); }
  }

  /** Schaden und Frontlinie aus den Champion-Daten von Data Dragon */
  function team(ids: number[]) {
    const c = ids.filter(Boolean).map((id) => champ(id)).filter((x) => x && x[2] != null) as [string, string, number, number, number, string[]][];
    if (!c.length) return null;
    const ad = c.reduce((s, x) => s + x[2], 0), ap = c.reduce((s, x) => s + x[3], 0);
    const front = c.reduce((s, x) => s + x[4] + (x[5].includes('Tank') ? 3 : x[5].includes('Fighter') ? 1 : 0), 0) / c.length;
    return { ad: Math.round((ad / (ad + ap || 1)) * 100), front: Math.max(1, Math.min(5, Math.round(front / 2))) };
  }
  const tA = $derived(cs ? team(cs.my.map((p) => p.champ || p.intent)) : null);
  const tE = $derived(cs ? team(cs.their.map((p) => p.champ)) : null);
  const FRONT = ['', 'Very little frontline', 'Little frontline', 'Some frontline', 'Strong frontline', 'Very strong frontline'];

  /* ---------- Live ---------- */
  let live = $state<LiveGame | null>(null);
  let liveErr = $state('');
  let st = $state<Record<string, LiveStats>>({});
  let flip = $state('');
  let liveT: ReturnType<typeof setTimeout>;
  /** Seit wann Riot kein laufendes Spiel meldet. Nach 2 Minuten: wahrscheinlich Streamer-Modus */
  let noLiveSince = 0;
  let noLive = $state(false);
  async function loadLive() {
    clearTimeout(liveT);
    const m = S.me;
    if (!m || kind !== 'live') return;
    try {
      const g = await api.live(m.puuid, m.platform);
      // Das Spiel kann inzwischen vorbei sein: alte Antwort verwerfen
      if (kind !== 'live') return;
      // Riot meldet laufende Spiele erst nach einer Weile
      if (!g) {
        noLiveSince ||= Date.now();
        noLive = Date.now() - noLiveSince > 120_000;
        liveT = setTimeout(loadLive, 20_000);
        return;
      }
      live = g; liveErr = ''; noLive = false; noLiveSince = 0;
      for (const p of g.p) if (p.puuid) {
        const id = p.puuid;
        api.livePlayer(id, m.platform, p.champ, false).then((x) => { st[id] = { ...st[id], ...x }; })
          .then(() => api.livePlayer(id, m.platform, p.champ, true)).then((x) => { st[id] = { ...st[id], ...x }; }).catch(() => {});
      }
    } catch (e) { liveErr = errText(e); liveT = setTimeout(loadLive, 30_000); }
  }
  $effect(() => { if (kind === 'live' && S.caps.riot) untrack(() => { if (!live) loadLive(); }); else untrack(() => { live = null; st = {}; flip = ''; noLive = false; noLiveSince = 0; clearTimeout(liveT); }); });
  onDestroy(() => clearTimeout(liveT));
  const sides = $derived.by(() => {
    if (!live) return [];
    const myTeam = live.p.find((p) => p.puuid === S.me?.puuid)?.team ?? 100;
    return [100, 200].map((t) => ({ t, mine: t === myTeam, L: live!.p.filter((p) => p.team === t) }));
  });
  /* Werte aus dem laufenden Spiel auf diesem PC, alle 3 Sekunden */
  let lc = $state<LiveClient | null>(null);
  let lcT: ReturnType<typeof setTimeout>;
  async function pollLc() {
    clearTimeout(lcT);
    if (kind !== 'live') { lc = null; return; }
    lc = await api.liveClient().catch(() => null);
    lcT = setTimeout(pollLc, 3000);
  }
  $effect(() => { if (kind === 'live' && S.caps.riot) untrack(pollLc); else { clearTimeout(lcT); lc = null; } });
  onDestroy(() => clearTimeout(lcT));
  const lcOf = (p: LivePart) => lc?.p.find((x) => x.champ.toLowerCase() === (champKey(p.champ) ?? '').toLowerCase()) ?? null;
  const LANES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
  const pid = (p: LivePart) => p.puuid ?? `c${p.champ}`;

  /* ---------- Rollen im Live-Spiel ----------
     Riot liefert keine sicheren Rollen. Tear schätzt sie aus: Rolle im eigenen Draft, Position aus dem laufenden Spiel,
     Smite, den letzten Spielen des Spielers und der Hauptrolle des Champions. Jede Rolle genau einmal (beste Verteilung).
     Per Ziehen (oder Alt + Pfeil) lassen sich Karten tauschen, das gilt dann für dieses Spiel. */
  let draftPos = $state<Record<number, string>>({});
  $effect(() => { const c = cs; if (c) untrack(() => { for (const p of c.my) if (p.champ && p.pos) draftPos[p.champ] = p.pos.toUpperCase(); }); });
  $effect(() => { if (kind === 'idle' || kind === 'closed') untrack(() => (draftPos = {})); });
  let champRoles = $state<Record<number, Record<string, number>>>({});
  $effect(() => {
    if (!live) return;
    for (const p of live.p) untrack(() => {
      if (champRoles[p.champ]) return;
      champRoles[p.champ] = {};
      api.champStats(p.champ).then((v) => {
        const n = (v.roles ?? []).reduce((a, r) => a + r[1], 0);
        if (n) champRoles[p.champ] = Object.fromEntries(v.roles!.map((r) => [r[0].toUpperCase(), r[1] / n]));
      }).catch(() => {});
    });
  });
  function score(p: LivePart, r: string) {
    let s = 0;
    if (draftPos[p.champ] === r && p.team === meLive?.team) s += 6;
    const lp = lcOf(p)?.pos;
    if (lp && LANES.includes(lp)) s += lp === r ? 4 : 0;
    if (p.spells.includes(11)) s += r === 'JUNGLE' ? 5 : -3;
    const R = p.puuid ? st[p.puuid]?.roles : undefined;
    const n = R ? Object.values(R).reduce((a, b) => a + b, 0) : 0;
    if (R && n) s += 3 * ((R[r] ?? 0) / n);
    s += 2 * (champRoles[p.champ]?.[r] ?? 0);
    return s;
  }
  const PERMS: number[][] = (function perm(a: number[]): number[][] { return a.length < 2 ? [a] : a.flatMap((x, i) => perm([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])); })([0, 1, 2, 3, 4]);
  /** Beste Verteilung: L[i] bekommt Rolle LANES[perm[i]] */
  function guess(L: LivePart[]): LivePart[] {
    const sc = L.map((p) => LANES.map((r) => score(p, r)));
    let best = PERMS[0], bv = -Infinity;
    for (const pm of PERMS) { const v = pm.reduce((a, r, i) => a + sc[i][r], 0); if (v > bv) { bv = v; best = pm; } }
    const out: LivePart[] = [];
    best.forEach((r, i) => (out[r] = L[i]));
    return out;
  }
  let manual = $state<Record<string, string[]>>({});
  $effect(() => { if (kind !== 'live') untrack(() => (manual = {})); });
  const hasRoles = $derived(!!live && SR.has(live.queue));
  /** Spieler eines Teams in Rollen-Reihenfolge Top, Jungle, Mid, Bot, Support */
  function teamOf(t: number): LivePart[] {
    const L = live ? live.p.filter((p) => p.team === t) : [];
    if (!hasRoles || L.length !== 5) return L;
    const m = manual[`${live!.id}:${t}`];
    if (m && m.length === 5 && m.every((id) => L.some((p) => pid(p) === id))) return m.map((id) => L.find((p) => pid(p) === id)!);
    return guess(L);
  }
  const blueL = $derived(teamOf(100));
  const redL = $derived(teamOf(200));
  const posOf = (p: LivePart) => { if (!hasRoles) return ''; const L = p.team === 100 ? blueL : redL; return L.length === 5 ? LANES[L.indexOf(p)] ?? '' : ''; };
  function swap(t: number, a: string, b: string) {
    if (a === b || !live) return;
    const ids = (t === 100 ? blueL : redL).map(pid), i = ids.indexOf(a), j = ids.indexOf(b);
    if (i < 0 || j < 0) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    manual[`${live.id}:${t}`] = ids;
  }
  let drag = $state<{ t: number; id: string } | null>(null), over = $state('');
  const meLive = $derived(live?.p.find((p) => p.puuid === S.me?.puuid) ?? null);
  const kills = (t: number) => (lc ? lc.p.filter((x) => x.team === t).reduce((s, x) => s + x.k, 0) : 0);
  const gameSec = $derived(lc ? Math.floor(lc.t) : live && live.start > 0 ? Math.max(0, Math.floor((now - live.start) / 1000)) : 0);
  /** Gegner auf deiner Rolle */
  const oppLive = $derived.by(() => {
    if (!live || !meLive) return null;
    const mp = posOf(meLive);
    return mp ? live.p.find((p) => p.team !== meLive.team && posOf(p) === mp) ?? null : null;
  });
  function rolesOf(s: LiveStats | undefined) {
    if (!s?.roles || !s.games) return null;
    const n = Object.values(s.roles).reduce((a, b) => a + b, 0) || 1;
    return ROLES.map((r) => { const k = Object.keys(ROLE_OF).find((x) => ROLE_OF[x] === r)!; return [r, Math.round(((s.roles![k] ?? 0) / n) * 100)] as [string, number]; });
  }
  const mainRole = (R: [string, number][]) => R.reduce((a, b) => (b[1] > a[1] ? b : a))[0];

  const start = () => { api.clientStart(); S.game = { phase: 'Starting' }; };

  /* Match found: Riot gibt 10 Sekunden */
  let fAt = $state(0);
  $effect(() => { if (kind === 'found') untrack(() => { if (!fAt) fAt = Date.now() - Math.min(10, S.game.rct ?? 0) * 1000; }); else fAt = 0; });
  const fLeft = $derived(fAt ? Math.max(0, 10 - (now - fAt) / 1000) : 10);
  const accepted = $derived(S.game.rc === 'Accepted');
  /* Draft-Timer: Ring läuft von der längsten Zeit dieser Phase herunter */
  let tot = $state({ ph: '', t: 1 });
  $effect(() => { const c = cs; if (!c) return; untrack(() => { if (tot.ph !== c.tphase || c.left > tot.t) tot = { ph: c.tphase, t: Math.max(1, c.left) }; }); });
</script>

{#snippet card(p: LivePart)}
  {@const x = p.puuid ? st[p.puuid] : undefined}
  {@const sr = x?.ranks.find((q) => q.q === 'solo')}
  {@const r = rank(sr)}
  {@const L = lcOf(p)}
  {@const you = p.puuid === S.me?.puuid}
  {@const nm = p.puuid ? p.name : 'Hidden player'}
  {@const key = p.team + ':' + pid(p)}
  {@const fl = flip === key}
  {@const g = sr ? sr.w + sr.l : 0}
  {@const cg = x?.champ?.[0] ?? 0}
  {@const ckda = x?.kda && cg ? (x.kda[0] + x.kda[2]) / Math.max(1, x.kda[1]) : null}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class={['pc2', you && 'me', !p.puuid && 'hid', fl && 'fl']} role="button" tabindex="0" aria-pressed={fl} aria-label="{nm}, {champName(p.champ)}. Show runes"
    onclick={(e) => { if (!(e.target as Element).closest('a')) flip = fl ? '' : key; }} onkeydown={(e) => { if (e.target !== e.currentTarget) return; if (e.altKey && hasRoles && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); const L = p.team === 100 ? blueL : redL, j = L.indexOf(p) + (e.key === 'ArrowLeft' ? -1 : 1); if (L[j]) { swap(p.team, pid(p), pid(L[j])); tick().then(() => (e.currentTarget as HTMLElement)?.focus()); } return; } if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip = fl ? '' : key; } }}>
    {#if you}<span class="youb">You</span>{/if}
    <div class="pin">
      <div class="pf" inert={fl}>
        <div class="part">{#if champKey(p.champ)}<img src="{DD}/cdn/img/champion/loading/{champKey(p.champ)}_0.jpg" alt="" draggable="false">{/if}</div>
        <div class="pt"><span class="lch">{@html ch(p.champ, 60)}{#if L}<span class="lv2">{L.lv}</span>{/if}</span><span class="lsp">{@html p.spells.map(spellIt).join('')}</span><span class="lrn"><span class="k">{@html runeImg(p.perks[0])}</span><span class="s">{@html runeImg(p.styles[1])}</span></span></div>
        <div class="pn"><b>{nm}</b><small>{champName(p.champ)}{#if lane(posOf(p))}<span class="prl">&nbsp;· {@html role(lane(posOf(p)))}{lane(posOf(p))}</span>{/if}</small></div>
        {#if L}<div class="plv"><b>{L.k}/{L.d}/{L.a}</b><span>{L.cs} CS</span><span>Lv {L.lv}</span></div>{/if}
        {#if !p.puuid}
          <div class="pk">{@html crest(null, 38)}<span><b class="mu">Unknown</b><small>Hidden by Riot</small></span></div>
          <div class="ps" style="visibility:hidden" aria-hidden="true"><div class="wl"><span>0W</span><span class="bar2"></span><span>0L</span></div><small>0%</small></div>
          <div class="ps" style="visibility:hidden" aria-hidden="true"><div class="pcs"><b>0%</b><small>0</small></div><small>0</small></div>
          <span class="form" style="visibility:hidden" aria-hidden="true"><i></i></span>
        {:else}
          <div class="pk">{@html crest(sr, 38)}<span><b style="color:{tierColor(sr)}">{r.t}</b><small>{r.none ? 'No ranked games' : `${r.lp} LP`}</small></span></div>
          {#if g}<div class="ps"><div class="wl"><span class="win">{sr!.w}W</span><span class="bar2"><i style="width:{pct(sr!.w, g)}%"></i></span><span class="loss">{sr!.l}L</span></div><small><b class={pct(sr!.w, g) >= 50 ? 'win' : 'loss'}>{pct(sr!.w, g)}%</b> ranked</small></div>{/if}
          {#if x?.champ}<div class="ps"><div class="pcs">{#if cg}<b class={pct(x.champ[1], cg) >= 50 ? 'win' : 'loss'}>{pct(x.champ[1], cg)}%</b><small>{cg} of {x.games} games</small>{:else}<b>First game</b><small>on {champName(p.champ)}</small>{/if}</div>{#if ckda != null}<small><b style="color:var(--tx)">{nf(ckda, 2)}</b> KDA on {champName(p.champ)}</small>{/if}</div>{/if}
          {#if x?.form?.length}<span class="form" role="img" aria-label="Last {x.form.length} games: {x.form.filter(Boolean).length} wins">{#each [...x.form].reverse() as w, j (j)}<i class={w ? 'w' : ''}></i>{/each}</span>{/if}
        {/if}
      </div>
      <div class="pb" inert={!fl}>
        <div class="pbh">{champName(p.champ)}<span class="row" style="gap:4px">{@html p.spells.map(spellIt).join('')}</span></div>
        <div class="pbr"><span class="key">{@html runeImg(p.perks[0])}</span><span class="rg">{@html p.perks.slice(1, 4).map(runeImg).join('')}</span></div>
        <div class="pbr sm"><span class="rg">{@html p.perks.slice(4, 6).map(runeImg).join('')}</span><i class="dv"></i><span class="rg sh">{@html p.perks.slice(6, 9).map(runeImg).join('')}</span></div>
        {#if p.puuid && x?.champ && cg}
          <dl class="lxd"><div><dt>KDA</dt><dd>{x.kda ? x.kda.map((v) => nf(v / cg, 1)).join('/') : '–'}</dd></div><div><dt>Games</dt><dd>{cg}</dd></div><div><dt>Win rate</dt><dd class={pct(x.champ[1], cg) >= 50 ? 'win' : 'loss'}>{pct(x.champ[1], cg)}%</dd></div></dl>
        {/if}
        {#if p.puuid}<a class="btn sm" href="#profile/{S.me?.platform}/{p.puuid}">{@html ic('profile')}Profile</a>{:else}<p class="mu" style="font-size:12.5px">Hidden by Riot</p>{/if}
      </div>
    </div>
  </div>
{/snippet}

<h1 class="sr">Game</h1>
{#if kind === 'closed'}
  <div class="page"><div class="stage"><div class="fm"><h2>Client closed</h2><div class="go"><button class="btn pri lg" onclick={start}>{@html ic('power')}Start client</button></div></div></div></div>
{:else if kind === 'starting'}
  <div class="page"><div class="stage"><div class="qv"><div class="ring q"><span class="wave"></span><span class="wave"></span><svg viewBox="0 0 220 220"><circle class="tr" cx="110" cy="110" r="106" /><circle class="pr" cx="110" cy="110" r="106" pathLength="691" /></svg><span class="spin" style="width:28px;height:28px"></span></div><h2>Client is starting</h2></div></div></div>
{:else if kind === 'queue'}
  <div class="page"><div class="stage"><div class="qv">
    <div class="ring q"><span class="wave"></span><span class="wave"></span><svg viewBox="0 0 220 220"><circle class="tr" cx="110" cy="110" r="106" /><circle class="pr" cx="110" cy="110" r="106" pathLength="691" /></svg><span class="tm num" role="timer">{mmss(Math.floor(qSec / 60), qSec % 60)}</span></div>
    <h2>In queue</h2><span class="mu">{S.game.qname ?? queueName(S.game.queue ?? 0)}{#if S.game.est}&nbsp;· Estimated {mmss(Math.floor(S.game.est / 60), Math.round(S.game.est % 60))}{/if}</span>
    <button class="btn" style="margin-top:14px" onclick={() => api.queueStop().catch(() => {})}>Cancel</button>
    {#if PERSONAL}<div class="qa2"><b id="o-acq">Auto accept</b><button class="sw" role="switch" aria-checked={S.opt.accept} aria-labelledby="o-acq" onclick={() => (S.opt.accept = !S.opt.accept)}></button></div>{/if}
  </div></div></div>
{:else if kind === 'found'}
  <div class="found" role="dialog" aria-modal="true" aria-labelledby="fh"><div class="box"><h2 id="fh">Match found</h2>
    <div class="ring"><svg viewBox="0 0 250 250"><circle class="tr" cx="125" cy="125" r="120" /><circle class="pr" cx="125" cy="125" r="120" pathLength="100" stroke-dasharray="100" stroke-dashoffset={100 - (fLeft / 10) * 100} /></svg>
      <button class={['acc-btn', accepted && 'ok']} aria-label={accepted ? 'Accepted' : undefined} onclick={() => { if (!accepted) api.accept(); }}>{#if accepted}{@html ic('check')}{:else}Accept{/if}</button></div>
    <span class="mu" role="status">{accepted ? 'Waiting for the other players' : PERSONAL && S.opt.accept ? 'Auto accept is on' : `${Math.ceil(fLeft)} seconds to accept`}</span>
  </div></div>
{:else if kind === 'draft' && cs}
  <div class="page"><div class="dr">
    <section class="card strip" aria-label="Champion select">
      <div class="bans" role="group" aria-label="Your bans">{#each cs.bansA as b, i (i)}<span role="img" aria-label={b ? `Banned: ${champName(b)}` : 'No ban'} data-tip={b ? `Banned: ${champName(b)}` : undefined}>{@html ch(b || null, 36, 'ban')}</span>{/each}</div>
      <div class="dtm"><div class={['dring', left <= 8 && 'low']} role="timer" aria-label="{left} seconds left"><svg viewBox="0 0 64 64"><circle class="tr" cx="32" cy="32" r="29" /><circle class="pr" cx="32" cy="32" r="29" pathLength="100" stroke-dasharray="100" stroke-dashoffset={100 - (left / tot.t) * 100} /></svg><b>{left}</b></div>
        {#if PERSONAL}<button class={['dodge', dAsk && 'ask']} onclick={dodge}>{dAsk ? 'Confirm dodge' : 'Dodge'}</button>{/if}</div>
      <div class="bans e" role="group" aria-label="Enemy bans">{#each cs.bansE as b, i (i)}<span role="img" aria-label={b ? `Banned: ${champName(b)}` : 'No ban'} data-tip={b ? `Banned: ${champName(b)}` : undefined}>{@html ch(b || null, 36, 'ban')}</span>{/each}</div>
    </section>
    <div class="teams">
      {#each [false, true] as en (en)}
        <section class={['card', en && 'en']} aria-label={en ? 'Enemy team' : 'Your team'}>
          <div class="ch2"><h2 style={en ? 'text-align:right' : ''}>{en ? 'Enemy' : 'Your team'}</h2></div>
          {#each en ? orderEnemy(cs.their) : order(cs.my) as p (p.cell)}
            {@const you = !en && p.cell === cs.me}
            {@const c = you ? sel || p.champ : p.champ || p.intent}
            {@const R = en ? (c ? enemyRole(c) : '') : POS[p.pos] ?? ''}
            {@const lane2 = en && !!c && c === laneOpp && !meCs?.champ}
            {@const C = c ? counterList(c, R, en) : []}
            {@const cn = C.map(([x, v, hit]) => { const t = `${champName(x)} ${wr(v)} win rate${hit ? ', picked' : ''}`; return { x, t }; })}
            {#if en}
              <div class="slotr">
                <span class="cnt" role="group" aria-label="Counters to {champName(c)}">{#each cn as k (k.x)}{#if lane2}<button aria-label="Pick {k.t}" data-tip={k.t} aria-pressed={k.x === sel} onclick={() => (pick = k.x)}>{@html ch(k.x, 30)}</button>{:else}<span role="img" aria-label={k.t} data-tip={k.t}>{@html ch(k.x, 30)}</span>{/if}{/each}</span>
                <span class="nm"><b>{c ? champName(c) : 'Picking…'}</b><small>{R}</small></span>{@html ch(c || null, 54, !p.champ && c ? 'intent' : '')}<span></span>
              </div>
            {:else}
              <div class={['slotr', you && 'me', you && p.champ && 'lock']}>
                <span data-tip={R}>{@html role(R)}</span>{@html ch(c || null, 54, !p.champ && c ? 'intent' : '')}
                <span class="nm"><b>{p.name || (you ? 'You' : R || 'Player')}{#if you} <span class="tag ac">You</span>{/if}</b><small>{c ? champName(c) + (p.champ ? '' : you && !p.intent ? '' : ' · hovering') : 'Picking…'}</small></span>
                <span class="cnt" role="group" aria-label="Counters to {champName(c)}">{#each cn as k (k.x)}<span role="img" aria-label={k.t} data-tip={k.t}>{@html ch(k.x, 30)}</span>{/each}</span>
              </div>
            {/if}
          {/each}
        </section>
      {/each}
    </div>
    <div class={['lower', !S.caps.riot && !S.caps.server && 'solo']}>
      {#if S.caps.riot || S.caps.server}
      <section class="card" aria-label="Suggestions"><div class="ch2"><h2>Suggestions</h2>{#if laneOpp}<span class="mu" style="font-size:12px">vs {champName(laneOpp)}</span>{/if}</div>
        {#if sugs.length}
          <div class="sug" role="radiogroup" aria-label="Champion suggestions">
            {#each sugs as x (x.id)}
              <button class="sg" role="radio" aria-checked={x.id === sel} aria-pressed={x.id === sel} onclick={() => (pick = x.id)}>{@html ch(x.id, 40)}<b>{champName(x.id)}</b>
                {#if laneOpp}<span class="l"><span>vs {champName(laneOpp)}</span><b class={x.m == null ? '' : x.m < 50 ? 'loss' : 'win'}>{x.m == null ? '–' : wr(x.m)}</b></span>{/if}
                <span class="l"><span>You</span><b>{x.g ? `${pct(x.w, x.g)}%` : '–'}</b></span><span class="l"><span>Games</span><b>{x.g}</b></span></button>
            {/each}
          </div>
        {:else}<p class="mu">No suggestions{myPos ? ' for ' + myPos : ''} yet</p>{/if}
      </section>
      <section class="card" aria-label="Runes"><div class="ch2"><h2>Runes{sel ? ' · ' + champName(sel) : ''}</h2>
          {#if page}{#if imported === sel}<span class="tag w" role="status">{@html ic('check')}Imported</span>{:else}<button class="btn sm" onclick={importRunes}>{@html ic('down')}Import</button>{/if}{/if}</div>
        {#if page}
          <div class="rn"><span class="key">{@html runeImg(page.perks[0])}</span><span class="rg">{@html page.perks.slice(1, 4).map(runeImg).join('')}</span><i class="dv"></i><span class="rg">{@html page.perks.slice(4, 6).map(runeImg).join('')}</span><i class="dv"></i><span class="rg sh">{@html page.shards.map(runeImg).join('')}</span>{#if page.spells.length}<i class="dv"></i><span class="rg">{@html page.spells.map(spellIt).join('')}</span>{/if}</div>
        {:else}<p class="mu">No games with {sel ? champName(sel) : 'this champion'} yet</p>{/if}
      </section>
      {/if}
      <section class="card" aria-label="Team check"><div class="ch2"><h2>Team check</h2></div>
        <div class="mix">
          {#each [['You', tA], ['Enemy', tE]] as [t, x] (t)}
            {@const v = x as { ad: number; front: number } | null}
            <div class="row"><b style="width:52px;font-size:12.5px">{t}</b>{#if v}<span class="sp dmg" role="img" aria-label="{v.ad}% physical, {100 - v.ad}% magic" data-tip="{v.ad}% physical, {100 - v.ad}% magic"><i style="width:{v.ad}%;background:#F59E6B"></i><i style="width:{100 - v.ad}%;background:var(--cy)"></i></span><span class="pips" role="img" aria-label={FRONT[v.front]} data-tip={FRONT[v.front]}>{#each [1, 2, 3, 4, 5] as k (k)}<i class={k <= v.front ? 'f' : ''}></i>{/each}</span>{:else}<span class="mu2">–</span>{/if}</div>
          {/each}
          <div class="row mu" style="font-size:11.5px;gap:14px"><span class="row" style="gap:5px"><i style="width:8px;height:8px;border-radius:2px;background:#F59E6B"></i>Physical</span><span class="row" style="gap:5px"><i style="width:8px;height:8px;border-radius:2px;background:var(--cy)"></i>Magic</span><span class="sp"></span><span>Frontline</span></div>
        </div>
      </section>
    </div>
  </div></div>
{:else if kind === 'live'}
  {#if !S.caps.riot}
    <div class="page"><div class="stage"><div class="qv"><h2>In game</h2></div></div></div>
  {:else if live}
    {@const myT = meLive?.team ?? 100}
    {@const mL = meLive ? lcOf(meLive) : null}
    {@const oL = oppLive ? lcOf(oppLive) : null}
    {@const mins = Math.max(1, gameSec / 60)}
    <div class="page"><div class={['lv', !lc && 'nolc']}>
      <div class="lvt"><span class="row" style="gap:10px"><b>{queueName(live.queue)}</b></span><b class="num" style="font:700 20px var(--title)">{mmss(Math.floor(gameSec / 60), gameSec % 60)}</b></div>
      <div class="lteam blue" role="group" aria-label="Blue team">{#each blueL as p (pid(p))}<div class={['lsl', drag?.t === 100 && over === pid(p) && drag.id !== pid(p) && 'over', drag?.id === pid(p) && 'drg']} animate:flipAnim={{ duration: 320 }} draggable={hasRoles}
        ondragstart={(e) => { drag = { t: 100, id: pid(p) }; e.dataTransfer?.setData('text/plain', pid(p)); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; }}
        ondragover={(e) => { if (drag?.t === 100) { e.preventDefault(); over = pid(p); } }} ondragleave={() => { if (over === pid(p)) over = ''; }}
        ondrop={(e) => { e.preventDefault(); if (drag?.t === 100) swap(100, drag.id, pid(p)); drag = null; over = ''; }} ondragend={() => { drag = null; over = ''; }}>{@render card(p)}</div>{/each}</div>
      {#if lc}
        <aside class="lpn a" aria-label="Score and your stats">
          <section class="card"><div class="lsk"><b class="bl">{kills(100)}</b><span>Kills</span><b class="rd">{kills(200)}</b></div>
            <div class="lob">{#each [['Towers', 0], ['Dragons', 1], ['Grubs', 2]] as [t, k] (t)}<span><b class="bl">{lc.obj[0][+k]}</b><small>{t}</small><b class="rd">{lc.obj[1][+k]}</b></span>{/each}</div></section>
          {#if meLive && mL}
            {@const tk = Math.max(1, kills(myT))}
            <section class="card"><div class="ch2"><h2>You</h2><span class="mu">{@html ch(meLive.champ, 22)}Level {mL.lv}</span></div>
              <div class="lsg">
                <div class="lst"><small>KDA</small><b>{mL.k}/{mL.d}/{mL.a}</b><small>{nf((mL.k + mL.a) / Math.max(1, mL.d), 1)} ratio</small></div>
                <div class="lst"><small>CS/min</small><b>{nf(mL.cs / mins, 1)}</b><small>{mL.cs} CS</small></div>
                <div class="lst"><small>Kill part.</small><b>{pct(mL.k + mL.a, tk)}%</b><small>&nbsp;</small></div>
                <div class="lst"><small>Gold</small><b>{nf(lc.gold / 1000, 1)}k</b><small>&nbsp;</small></div>
                <div class="lst"><small>Vision</small><b>{Math.round(mL.ward)}</b><small>&nbsp;</small></div>
                <div class="lst"><small>Level</small><b>{mL.lv}</b><small>&nbsp;</small></div>
              </div></section>
          {/if}
        </aside>
      {/if}
      <div class="lteam red" role="group" aria-label="Red team">{#each redL as p (pid(p))}<div class={['lsl', drag?.t === 200 && over === pid(p) && drag.id !== pid(p) && 'over', drag?.id === pid(p) && 'drg']} animate:flipAnim={{ duration: 320 }} draggable={hasRoles}
        ondragstart={(e) => { drag = { t: 200, id: pid(p) }; e.dataTransfer?.setData('text/plain', pid(p)); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; }}
        ondragover={(e) => { if (drag?.t === 200) { e.preventDefault(); over = pid(p); } }} ondragleave={() => { if (over === pid(p)) over = ''; }}
        ondrop={(e) => { e.preventDefault(); if (drag?.t === 200) swap(200, drag.id, pid(p)); drag = null; over = ''; }} ondragend={() => { drag = null; over = ''; }}>{@render card(p)}</div>{/each}</div>
      {#if lc}
        <aside class="lpn b" aria-label="Against your lane opponent">
          {#if oppLive && mL && oL}
            {@const rows = [['CS/min', mL.cs / mins, oL.cs / mins, 1], ['Kills', mL.k, oL.k, 0], ['Deaths', mL.d, oL.d, 0], ['Assists', mL.a, oL.a, 0], ['Level', mL.lv, oL.lv, 0], ['Vision', mL.ward, oL.ward, 0]] as [string, number, number, number][]}
            <section class="card"><div class="ch2"><h2>vs {@html ch(oppLive.champ, 22)} {champName(oppLive.champ)}</h2></div>
              {#each rows as [t, a, b, d] (t)}
                {@const sum = a + b || 1}
                <div class="vsr"><span class={(t === 'Deaths' ? a <= b : a >= b) ? 'win' : 'mu'}>{nf(a, d)}</span><div><small>{t}</small><div class="vsb"><i style="width:{(a / sum) * 100}%"></i><i style="width:{(b / sum) * 100}%"></i></div></div><span>{nf(b, d)}</span></div>
              {/each}
            </section>
          {:else}
            <section class="card"><div class="ch2"><h2>Teams</h2></div>
              {#each [['Kills', kills(100), kills(200)], ['CS', lc.p.filter((x) => x.team === 100).reduce((s, x) => s + x.cs, 0), lc.p.filter((x) => x.team === 200).reduce((s, x) => s + x.cs, 0)]] as [t, a, b] (t)}
                {@const sum = +a + +b || 1}
                <div class="vsr"><span>{a}</span><div><small>{t}</small><div class="vsb"><i style="width:{(+a / sum) * 100}%"></i><i style="width:{(+b / sum) * 100}%"></i></div></div><span>{b}</span></div>
              {/each}
            </section>
          {/if}
        </aside>
      {/if}
    </div></div>
  {:else}
    <div class="page"><div class="stage"><div class="qv">{#if !noLive}<span class="spin" style="width:28px;height:28px"></span>{/if}<h2>In game</h2><span class="mu">{liveErr ? `${liveErr}. Trying again soon.` : noLive ? 'Riot shares no data for this game. This happens in streamer mode.' : 'Waiting for the game data from Riot.'}</span></div></div></div>
  {/if}
{:else}
  <div class="page"><div class="stage"><div class="fm"><h2>Find a match</h2>
    {#if party}<div class="row" style="justify-content:center"><span class="tag">{queueName(qSel)}</span><span class="mu">Party of {lob?.members}</span></div>
    {:else}<Seg opts={QUEUES} cur={String(qSel)} label="Queue" pick={(v) => (S.opt.queue = +v)} />{/if}
    {#if roles}
      <div class="roles">
        {#each S.opt.pos[0] === 'FILL' ? [0] : [0, 1] as i (i)}
          {@const r = S.opt.pos[i]}
          <div class="rw"><button class="rb" data-rp aria-haspopup="dialog" aria-expanded={rOpen?.i === i} aria-label="{i ? 'Secondary' : 'Primary'} role: {posName(r)}" onclick={(e) => openRole(i, e)}>{@html role(posName(r))}</button><small>{i ? 'Secondary' : 'Primary'} · {posName(r)}</small></div>
        {/each}
      </div>
    {/if}
    <div class="go"><button class="btn pri lg" disabled={qBusy || (party && !lob?.leader)} onclick={findMatch}>{#if qBusy}<span class="spin"></span>{/if}Find match</button>{#if party && !lob?.leader}<p class="mu" style="margin-top:10px">The party leader starts the search</p>{/if}</div>
    {#if PERSONAL}<div class="autos"><AutoOpts /></div>{/if}
  </div></div></div>
  {#if rOpen}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="pop rpk" role="dialog" aria-label="{rOpen.i ? 'Secondary' : 'Primary'} role" tabindex="-1" style="left:{rOpen.x - ((rOpen.i ? 5 : 6) * 52 + 12) / 2}px;top:{rOpen.y - 72}px;min-width:0;transform-origin:bottom center" onkeydown={roleKey}>
      {#each POSL as [k, n], j (k)}
        {#if !(rOpen.i === 1 && k === 'FILL')}<button style="--i:{j}" aria-pressed={S.opt.pos[rOpen.i] === k} data-tip={n} aria-label={n} onclick={() => pickRole(k)}>{@html role(n)}</button>{/if}
      {/each}
    </div>
  {/if}
{/if}

<svelte:window onkeydown={(e) => { if (rOpen && e.key === 'Escape') { e.preventDefault(); closeRole(); } }} onclick={(e) => { if (rOpen && !(e.target as Element).closest('.rpk,[data-rp]')) rOpen = null; }} onresize={() => (rOpen = null)} />
