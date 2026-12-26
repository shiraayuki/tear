<script lang="ts">
  // Game: schaltet nach Spielzustand um. Nur echte Daten: Draft aus dem League-Client,
  // Vorschläge und Runen aus den eigenen Spielen, Live-Spieler über Riots Spectator-Daten.
  // Counter und Winrates aller Spieler kommen vom eigenen Tear-Server, ohne ihn fehlen sie.
  import { onDestroy, untrack } from 'svelte';
  import { S, DEV, PERSONAL, go, accOf } from '../lib/store.svelte';
  import Seg from '../lib/Seg.svelte';
  import AutoOpts from '../lib/AutoOpts.svelte';
  import { api, errText, type ChampStats, type Counter, type CsPlayer, type LiveGame, type LiveStats, type Part, type Profile } from '../lib/api';
  import { beaters, ch, champ, champName, champKey, emb, queueName, rank, rune, runeName, setup, shard, spell, wr, DD, POS_OF, ROLE_OF } from '../lib/parts';
  import { ic, role } from '../lib/icons';
  import { mmss, pct, kpt, nf, kr, sg, since } from '../lib/fmt';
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
    if (!m || (kind !== 'draft' && kind !== 'live' && kind !== 'idle')) return;
    untrack(() => {
      if (mine?.puuid !== m.puuid) api.cached(m.puuid).then((p) => (mine = p));
      // Nach dem Spiel das Profil auffrischen, damit das Fazit das neue Spiel zeigt
      if (kind === 'idle') api.refresh(m.puuid, m.platform, false).then((p) => { if (S.me?.puuid === p.puuid) mine = p; }).catch(() => {});
    });
  });

  /* ---------- Fazit: letztes Spiel gegen deinen Schnitt auf dem Champion ---------- */
  const lastGame = $derived.by(() => {
    if (!mine) return null;
    const M = mine.matches.filter((x) => !x.remake);
    const m = M[0];
    if (!m) return null;
    const me = meOf(m, mine.puuid), min = m.dur / 60 || 1;
    const prev = M.slice(1).filter((x) => meOf(x, mine!.puuid).champ === me.champ);
    const P = prev.map((x) => ({ p: meOf(x, mine!.puuid), min: x.dur / 60 || 1 }));
    const n = P.length;
    const avg = n ? {
      kda: P.reduce((s, x) => s + (x.p.k + x.p.a) / Math.max(1, x.p.d), 0) / n,
      cs: P.reduce((s, x) => s + x.p.cs / x.min, 0) / n,
      dmg: P.reduce((s, x) => s + x.p.dmg / x.min, 0) / n,
      w: P.filter((x) => x.p.win).length,
    } : null;
    const lp = accOf(mine.puuid)?.lp[m.id];
    return { m, me, min, n, avg, lp, kda: (me.k + me.a) / Math.max(1, me.d) };
  });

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
  $effect(() => { if (kind !== 'draft') pick = 0; });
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
  let openRn = $state<Set<string>>(new Set());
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
  $effect(() => { if (kind === 'live') untrack(() => { if (!live) loadLive(); }); else untrack(() => { live = null; st = {}; noLive = false; noLiveSince = 0; clearTimeout(liveT); }); });
  onDestroy(() => clearTimeout(liveT));
  const sides = $derived.by(() => {
    if (!live) return [];
    const myTeam = live.p.find((p) => p.puuid === S.me?.puuid)?.team ?? 100;
    return [100, 200].map((t) => ({ t, mine: t === myTeam, L: live!.p.filter((p) => p.team === t) }));
  });
  function rolesOf(s: LiveStats | undefined) {
    if (!s?.roles || !s.games) return null;
    const n = Object.values(s.roles).reduce((a, b) => a + b, 0) || 1;
    return ROLES.map((r) => { const k = Object.keys(ROLE_OF).find((x) => ROLE_OF[x] === r)!; return [r, Math.round(((s.roles![k] ?? 0) / n) * 100)] as [string, number]; });
  }
  const mainRole = (R: [string, number][]) => R.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const toggleRn = (k: string) => { const s = new Set(openRn); if (s.has(k)) s.delete(k); else s.add(k); openRn = s; };
  const start = () => { api.clientStart(); S.game = { phase: 'Starting' }; };
</script>

<h1 class="sr">Game</h1>
{#if kind === 'closed'}
  <div class="page"><section class="panel empty">{@html ic('power')}<h2>Client closed</h2><div class="row wrap" style="margin-top:8px"><button class="btn pri" onclick={start}>Start client</button></div></section></div>
{:else if kind === 'starting'}
  <div class="page"><section class="panel empty">{@html ic('power')}<h2>Client is starting</h2><div class="row wrap" style="margin-top:8px"><span class="spin"></span></div></section></div>
{:else if kind === 'queue' || kind === 'found'}
  <div class="page"><section class="panel queue">
    <span class="disp qt" role="timer">{mmss(Math.floor(qSec / 60), qSec % 60)}</span>
    <h2>{kind === 'found' ? (S.game.rc === 'Accepted' ? 'Match accepted' : 'Match found') : 'In queue'}</h2>
    {#if S.game.qname}<p class="muted">{S.game.qname}</p>{/if}
    {#if kind === 'found' && S.game.rc !== 'Accepted'}<button class="btn pri" style="height:44px;padding:0 34px" onclick={() => api.accept()}>Accept</button>{/if}
    {#if kind === 'queue'}<button class="btn" onclick={() => api.queueStop().catch(() => {})}>Cancel</button>{/if}
    {#if PERSONAL}<span class="swl"><b id="s-accept">Auto accept</b><button class="sw" role="switch" aria-checked={S.opt.accept} aria-labelledby="s-accept" onclick={() => (S.opt.accept = !S.opt.accept)}></button></span>{/if}
  </section></div>
{:else if kind === 'draft' && cs}
  <div class="page gp">
    <section class="panel strip" aria-label="Champion select">
      <div class="bans" role="group" aria-label="Your bans">{#each cs.bansA as b, i (i)}<span data-tip="Banned: {champName(b)}">{@html ch(b, 36, 'ban')}</span>{/each}</div>
      <span class="time" role="timer" aria-label="Seconds left">{left}</span>
      <div class="bans" role="group" aria-label="Enemy bans">{#each cs.bansE as b, i (i)}<span data-tip="Banned: {champName(b)}">{@html ch(b, 36, 'ban')}</span>{/each}</div>
    </section>
    <div class="dg2">
      {#each [false, true] as en (en)}
        <section class={['panel dt', en && 'en']} aria-label={en ? 'Enemy team' : 'Your team'}>
          <div class="t"><h2>{en ? 'Enemy' : 'Your team'}</h2>{#if Object.keys(cnt).length}<span class="ct" data-tip="Win rate against this champion">Counters</span>{/if}</div>
          {#each en ? orderEnemy(cs.their) : order(cs.my) as p (p.cell)}
            {@const you = !en && p.cell === cs.me}
            {@const c = you ? sel || p.champ : p.champ || p.intent}
            {@const R = en ? (c ? enemyRole(c) : '') : POS[p.pos] ?? ''}
            {@const lane = en && !!c && c === laneOpp && !meCs?.champ}
            {@const C = c ? counterList(c, R, en) : []}
            <div class={['ds', you && 'me']}>
              <span class="row" data-tip={R}>{@html role(R)}<span class="sr">{R}</span></span>
              {@html ch(c || null, 52, !p.champ && c ? 'intent' : '')}
              <b class="nmx">{c ? champName(c) : 'Open'}{#if p.name}<small class="sub" style="display:block;font-weight:600">{p.name}</small>{/if}</b>
              <div class="cns" role="group" aria-label={C.length ? `Counters to ${champName(c)}` : 'No counters yet'}>
                {#each C as [x, v, hit] (x)}
                  {@const t = `${champName(x)} ${wr(v)} win rate${hit ? ', picked' : ''}`}
                  {#if lane}
                    <button class="cn" data-tip={t} aria-label={t} aria-pressed={x === sel} onclick={() => (pick = x)}>{@html ch(x, 42)}<b class="win">{wr(v)}</b></button>
                  {:else}
                    <span class="cn" data-tip={t}>{@html ch(x, 42)}<span class="sr">{champName(x)}</span><b class={en ? 'win' : 'loss'}>{wr(v)}</b></span>
                  {/if}
                {/each}
              </div>
            </div>
          {/each}
        </section>
      {/each}
    </div>
    <div class="d3">
      <section class="panel" aria-label="Suggestions"><h3>Suggestions</h3>
        {#if sugs.length}
          <div role="radiogroup" aria-label="Champion suggestions" id="sug">
            {#each sugs as x (x.id)}
              {@const big = x.m ?? (x.g ? (x.w / x.g) * 100 : null)}
              <button class="sg" role="radio" aria-checked={x.id === sel} onclick={() => (pick = x.id)} data-tip={x.m != null ? `Win rate against ${champName(laneOpp)}` : `Your games${myPos ? ' as ' + myPos : ''}`}>
                <span class="row">{@html ch(x.id, 40)}<span class="sp"></span>{#if big != null}<b class="pt">{wr(big)}</b>{/if}</span>
                <b class="nm cut">{champName(x.id)}</b>
                {#if laneOpp}<span class="sl"><span class="cut">vs {champName(laneOpp)}</span><b class={x.m == null ? '' : x.m < 50 ? 'loss' : 'win'}>{x.m == null ? '–' : wr(x.m)}</b></span>{/if}
                <span class="sl"><span>You</span><b>{x.g ? `${pct(x.w, x.g)}%` : '–'}</b></span>
              </button>
            {/each}
          </div>
        {:else}<p class="sub" style="margin-top:10px">No suggestions{myPos ? ' for ' + myPos : ''} yet</p>{/if}
      </section>
      <section class="panel" aria-label="Runes">
        <div class="row"><h3 class="sp">Runes{sel ? ' for ' + champName(sel) : ''}</h3>
          {#if page}{#if imported === sel}<span class="isact" role="status">{@html ic('check')}Imported</span>{:else}<button class="btn sm" onclick={importRunes}>Import</button>{/if}{/if}</div>
        {#if page}
          <div class="rn2"><ul><li>{@html rune(page.perks[0], 38)}<b class="cut">{runeName(page.perks[0])}</b></li>{#each page.perks.slice(1, 4) as x (x)}<li>{@html rune(x, 28)}<b class="cut">{runeName(x)}</b></li>{/each}</ul>
            <ul>{#each page.perks.slice(4, 6) as x (x)}<li>{@html rune(x, 28)}<b class="cut">{runeName(x)}</b></li>{/each}<li class="shd2">{#each page.shards as x, i (i)}{@html shard(x, 28)}{/each}</li><li class="shd2">{#each page.spells as x, i (i)}{@html spell(x, 28)}{/each}</li></ul></div>
        {:else}<p class="sub" style="margin-top:10px">No games with {sel ? champName(sel) : 'this champion'} yet</p>{/if}
      </section>
      <section class="panel tc" aria-label="Team check"><h3>Team check</h3><span class="muted">You</span><span class="muted">Enemy</span>
        <span>Damage</span>
        {#each [tA, tE] as t, i (i)}{#if t}<span class="tcs" role="img" aria-label="{t.ad}% physical, {100 - t.ad}% magic" data-tip="{t.ad}% physical, {100 - t.ad}% magic"><span class="split"><i class="phy" style="flex:{t.ad}"></i><i class="mag" style="flex:{100 - t.ad}"></i></span></span>{:else}<span class="faint">–</span>{/if}{/each}
        <span>Frontline</span>
        {#each [tA, tE] as t, i (i)}{#if t}<span class="lv" role="img" aria-label={FRONT[t.front]} data-tip={FRONT[t.front]}>{#each [1, 2, 3, 4, 5] as k (k)}<i class={k <= t.front ? 'f' : ''}></i>{/each}</span>{:else}<span class="faint">–</span>{/if}{/each}
      </section>
    </div>
  </div>
{:else if kind === 'live'}
  {#if live}
    <div class="page lv5">
      {#each sides as s (s.t)}
        <section class="lt {s.t === 100 ? 'blue' : 'red'}" aria-label="{s.mine ? 'Your team' : 'Enemy team'}, {s.t === 100 ? 'blue' : 'red'} side"><h2 class="sr">{s.mine ? 'Your team' : 'Enemy team'}</h2>
          <div class="lcs">
            {#each s.L as p, i (i)}
              {@const x = p.puuid ? st[p.puuid] : undefined}
              {@const sr = x?.ranks.find((q) => q.q === 'solo')}
              {@const r = rank(sr)}
              {@const R = rolesOf(x)}
              {@const key = s.t + ':' + i}
              {@const nm = p.puuid ? p.name : 'Hidden player'}
              {@const open = openRn.has(key)}
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
              <article class={['lc', p.puuid === S.me?.puuid && 'you', open && 'rn']} aria-label="{nm}, {champName(p.champ)}" onclick={(e) => { if (!(e.target as Element).closest('a,button')) toggleRn(key); }}>
                <div class="art">{#if champKey(p.champ)}<img src="{DD}/cdn/img/champion/loading/{champKey(p.champ)}_0.jpg" alt="" draggable="false">{/if}</div>
                <div class="ltop"><span class="sp"></span><button class="rnb" aria-expanded={open} aria-label="Runes of {nm}, {champName(p.champ)}" onclick={() => toggleRn(key)}>{@html setup({ spells: p.spells, perks: p.perks, styles: p.styles }, 22)}</button></div>
                <div class="lbody">
                  {#if !p.puuid}<b class="ln1">Hidden player</b><span class="lr muted">{champName(p.champ)}</span>
                  {:else}<a class="ln1 cut" href="#profile/{S.me?.platform}/{p.puuid}">{p.name}</a><span class="lr">{@html emb(sr)}<b class="nw">{r.t}</b>{#if !r.none}<small class="nw">{r.lp} LP</small>{/if}</span>{/if}
                  {#if open}
                    <ul class="rnl"><li class="ks">{@html rune(p.perks[0], 36)}<b class="cut">{runeName(p.perks[0])}</b></li>{#each p.perks.slice(1, 4) as y (y)}<li>{@html rune(y, 24)}<span class="cut">{runeName(y)}</span></li>{/each}</ul>
                    <ul class="rnl">{#each p.perks.slice(4, 6) as y (y)}<li>{@html rune(y, 24)}<span class="cut">{runeName(y)}</span></li>{/each}</ul>
                    <div class="shd">{#each p.perks.slice(6, 9) as y, j (j)}{@html shard(y, 24)}{/each}</div>
                  {:else if p.puuid}
                    <dl><div><dt>Win rate</dt><dd>{sr && sr.w + sr.l ? pct(sr.w, sr.w + sr.l) + '%' : '–'}{#if sr && sr.w + sr.l}{' '}<small>{sr.w + sr.l} games</small>{/if}</dd></div></dl>
                    {#if R}
                      {@const main = mainRole(R)}
                      <div class="rls" role="img" aria-label="Roles in the last {x?.games} games: {R.map(([n, v]) => `${n} ${v}%`).join(', ')}">{#each R as [n, v] (n)}<span class={[n === main && 'main']} data-tip="{n}, {v}% of games">{@html role(n)}<b>{v}%</b></span>{/each}</div>
                    {/if}
                    <dl class="cst">
                      {#if x?.champ}<div><dt>{champName(p.champ)}</dt><dd>{x.champ[0] ? pct(x.champ[1], x.champ[0]) + '%' : 'First game'}{#if x.champ[0]}{' '}<small>{x.champ[0]} of {x.games} games</small>{/if}</dd></div>{/if}
                      {#if x}<div><dt>Mastery</dt><dd>Lv {x.mastery[0] || 0} <small>{kpt(x.mastery[1] || 0)}</small></dd></div>{/if}
                    </dl>
                  {/if}
                </div>
              </article>
            {/each}
          </div>
        </section>
      {/each}
    </div>
  {:else}
    <div class="page"><section class="panel empty">{@html ic('game')}<h2>In game</h2><p>{liveErr ? `${liveErr}. Trying again soon.` : noLive ? 'Riot shares no data for this game. This happens in streamer mode.' : 'Waiting for the game data from Riot.'}</p>{#if !noLive}<div class="row wrap" style="margin-top:8px"><span class="spin"></span></div>{/if}</section></div>
  {/if}
{:else}
  <div class="page gi">
    <section class="panel qc" aria-label="Find a match"><h2>Find a match</h2>
      <div class="row wrap" style="gap:10px;margin-top:14px">
        {#if party}<span class="tag">{queueName(qSel)}</span><span class="sub">Party of {lob?.members}</span>
        {:else}<Seg opts={QUEUES} cur={String(qSel)} label="Queue" pick={(v) => (S.opt.queue = +v)} />{/if}
      </div>
      {#if roles}
        <div class="qr"><span class="muted">Primary</span><Seg opts={POSL} cur={S.opt.pos[0]} label="Primary role" pick={(v) => setPos(0, v)} /></div>
        {#if S.opt.pos[0] !== 'FILL'}<div class="qr"><span class="muted">Secondary</span><Seg opts={POSL} cur={S.opt.pos[1]} label="Secondary role" pick={(v) => setPos(1, v)} /></div>{/if}
      {/if}
      <div class="row" style="margin-top:18px"><button class="btn pri" style="height:44px;padding:0 34px" disabled={qBusy || (party && !lob?.leader)} onclick={findMatch}>Find match</button>{#if party && !lob?.leader}<span class="sub">The party leader starts the search</span>{/if}</div>
      {#if PERSONAL}<div class="qa"><AutoOpts /></div>{/if}
    </section>
    {#if lastGame}
      {@const g = lastGame}
      <section class="panel lg" aria-label="Last game">
        <div class="row"><h2 class="sp">Last game</h2><span class="muted">{queueName(g.m.queue)}, {since(g.m.start + g.m.dur * 1000)}</span></div>
        <div class="row" style="gap:14px;margin-top:14px">{@html ch(g.me.champ, 56)}<div class="sp"><b class={g.me.win ? 'win' : 'loss'} style="font-size:20px">{g.me.win ? 'Victory' : 'Defeat'}</b><span class="sub" style="display:block">{champName(g.me.champ)}, {Math.floor(g.min)} min</span></div>
          {#if g.lp != null}<div class="num"><b class={g.lp < 0 ? 'loss' : 'win'} style="font-size:20px">{sg(g.lp)} LP</b></div>{/if}</div>
        <dl class="facts" style="margin-top:16px">
          <div><dt>KDA</dt><dd>{g.me.k} / {g.me.d} / {g.me.a}{#if g.avg}{' '}<small class={g.kda >= g.avg.kda ? 'win' : 'loss'}>{kr(g.me.k, g.me.d, g.me.a)} vs {nf(g.avg.kda, 1)}</small>{/if}</dd></div>
          <div><dt>CS per min</dt><dd>{nf(g.me.cs / g.min, 1)}{#if g.avg}{' '}<small class={g.me.cs / g.min >= g.avg.cs ? 'win' : 'loss'}>vs {nf(g.avg.cs, 1)}</small>{/if}</dd></div>
          <div><dt>Damage per min</dt><dd>{nf(g.me.dmg / g.min)}{#if g.avg}{' '}<small class={g.me.dmg / g.min >= g.avg.dmg ? 'win' : 'loss'}>vs {nf(g.avg.dmg)}</small>{/if}</dd></div>
          {#if g.avg}<div><dt>{champName(g.me.champ)}</dt><dd>{pct(g.avg.w, g.n)}%{' '}<small>{g.n} earlier {g.n === 1 ? 'game' : 'games'}</small></dd></div>{/if}
        </dl>
        <div class="row" style="margin-top:16px"><button class="btn" onclick={() => go('profile')}>Open in profile</button></div>
      </section>
    {/if}
  </div>
{/if}
