<script lang="ts">
  // Accounts wie im Mockup: oben der angesehene Account mit LP-Verlauf, unten die Liste.
  // Den LP-Verlauf zeichnet Tear selbst auf, Riot liefert keinen.
  import { S, accOf, platLabel, PERSONAL, go } from '../lib/store.svelte';
  import { api, type Account, type Match, type Profile } from '../lib/api';
  import { D, rid, isActive, switchTo, addAccount, relogin, move } from '../lib/acc.svelte';
  import { av, crest, rank, rankAbs, champName, champKey, tierColor, LOGO, TIERS } from '../lib/parts';
  import { ic } from '../lib/icons';
  import { pct, sg, dfmt, since, clamp } from '../lib/fmt';
  import { meOf, res, laneOpp } from '../lib/stats';

  /** Zwischengespeicherte Profile der eigenen Accounts (lokal, ohne Riot-Anfrage) */
  let P = $state<Record<string, Profile | null>>({});
  $effect(() => {
    for (const a of S.accounts) if (!(a.puuid in P)) { P[a.puuid] = null; api.cached(a.puuid).then((p) => (P[a.puuid] = p)); }
  });

  const looked = $derived(accOf(S.look) ?? S.accounts[0]);
  const solo = (a: Account) => a.ranks.find((x) => x.q === 'solo');
  const ranked = (a: Account) => (P[a.puuid]?.matches ?? []).filter((m) => m.queue === 420 && !m.remake);

  function last20(a: Account) {
    return (P[a.puuid]?.matches ?? []).slice(0, 20);
  }
  function status(a: Account): [string, string, string] {
    const lastT = P[a.puuid]?.matches[0]?.start;
    const played = lastT ? 'Played ' + since(lastT) : '';
    if (a.expired || !a.login) return ['warn', 'Login expired', played];
    if (isActive(a)) {
      const ph = S.game.phase;
      if (ph === 'InProgress' || ph === 'GameStart' || ph === 'Reconnect') return ['live', 'In game', ''];
      if (ph === 'ChampSelect') return ['live', 'Champion select', ''];
      if (ph === 'Matchmaking' || ph === 'ReadyCheck') return ['live', 'In queue', ''];
      return ['on', 'Online', played];
    }
    return ['off', '', played || 'No games yet'];
  }

  /* ---------- Kopf: Heute, Saison, LP je Spiel ---------- */
  const facts = $derived.by(() => {
    if (!looked) return null;
    const M = ranked(looked), d0 = new Date().setHours(0, 0, 0, 0);
    const day = M.filter((m) => m.start >= d0);
    const lp = (m: Match) => looked.lp[m.id];
    const dl = day.reduce((s, m) => s + (lp(m) ?? 0), 0);
    const avg = (w: boolean) => {
      const L = M.slice(0, 20).filter((m) => meOf(m, looked.puuid).win === w && lp(m) != null);
      return L.length ? Math.round(L.reduce((s, m) => s + lp(m), 0) / L.length) : null;
    };
    const dw = day.filter((m) => meOf(m, looked.puuid).win).length;
    return { day: day.length, dw, dn: day.length - dw, dl, known: day.some((m) => lp(m) != null), up: avg(true), dn2: avg(false) };
  });

  /* ---------- LP-Graph ---------- */
  let host = $state<HTMLElement>();
  let W = $state(0), H = $state(0);
  let hov = $state<number | null>(null);
  /** Rang als Zahl wie im Rust-Teil: Stufe mal 400, Division mal 100, plus LP */
  const absOf = (r: { tier: string; div: string; lp: number }) => {
    const t = TIERS.indexOf(r.tier);
    if (t < 0) return null;
    return t >= 7 ? 2800 + r.lp : t * 400 + (3 - ['I', 'II', 'III', 'IV'].indexOf(r.div)) * 100 + r.lp;
  };
  /* Echte Punkte, davor eine Schätzung aus den älteren Ranked-Spielen (gestrichelt):
     vom ersten echten Stand rückwärts, je Spiel die bekannte LP-Änderung, sonst der Durchschnitt */
  const series = $derived.by(() => {
    if (!looked) return { G: [] as [number, number][], est: 0 };
    const real = [...(looked.solo ?? [])];
    const s = solo(looked), cur = s ? absOf(s) : null;
    if (!real.length && cur != null) real.push([Date.now(), cur]);
    if (!real.length) return { G: [] as [number, number][], est: 0 };
    const [t0] = real[0];
    let v = real[0][1];
    const up = facts?.up ?? 21, dn = facts?.dn2 ?? -20;
    const older = ranked(looked).filter((m) => m.start + m.dur * 1000 < t0).slice(0, 40);
    const E: [number, number][] = [];
    for (const m of older) {
      v -= looked.lp[m.id] ?? (meOf(m, looked.puuid).win ? up : dn);
      if (v < 0) break;
      E.push([m.start, v]);
    }
    return { G: [...E.reverse(), ...real], est: E.length };
  });
  const G = $derived(series.G);
  const chart = $derived.by(() => {
    const n = G.length;
    if (n < 2 || H < 60 || W < 100) return null;
    const V = G.map((x) => x[1]), ml = 8, mr = 96, mt = 10, PB = H - 26;
    const lo = Math.floor(Math.min(...V) / 100) * 100, hi = Math.max(lo + 100, Math.ceil(Math.max(...V) / 100) * 100);
    const st = [100, 200, 400].find((x) => ((PB - mt) * x) / (hi - lo) >= 32) || 800;
    const X = (i: number) => ml + (i / (n - 1)) * (W - ml - mr), Y = (v: number) => mt + (1 - (v - lo) / (hi - lo)) * (PB - mt);
    const grid: [number, string][] = [];
    for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) grid.push([Y(v), rankAbs(v).t]);
    const k = Math.min(6, n - 1), ticks: [number, string, string][] = [];
    for (let j = 0; j < k; j++) { const q = Math.round((j * (n - 1)) / k), t = dfmt(G[q][0]); if (ticks.at(-1)?.[1] !== t) ticks.push([X(q), t, j ? 'middle' : 'start']); }
    const last = dfmt(G[n - 1][0]);
    while (ticks.length && (ticks.at(-1)![1] === last || X(n - 1) - ticks.at(-1)![0] < 64)) ticks.pop();
    ticks.push([X(n - 1), last, 'end']);
    for (let j = 1; j < ticks.length - 1; j++) if (ticks[j][0] - ticks[j - 1][0] < 64) ticks.splice(j--, 1);
    const pt = (i: number) => `${X(i).toFixed(1)} ${Y(V[i]).toFixed(1)}`;
    const ke = series.est;
    const line = 'M' + V.map((_, i) => pt(i)).join('L');
    // Geschätzter Teil bis einschließlich zum ersten echten Punkt, danach durchgezogen
    const dash = ke ? 'M' + V.slice(0, ke + 1).map((_, i) => pt(i)).join('L') : '';
    const solid = ke < n - 1 ? 'M' + V.slice(ke).map((_, i) => pt(i + ke)).join('L') : '';
    return { n, V, X, Y, ml, mr, mt, PB, grid, ticks, line, dash, solid, ke };
  });
  function hover(e: PointerEvent) {
    if (!chart || !host) return;
    const x = e.clientX - host.getBoundingClientRect().left;
    hov = clamp(Math.round(((x - chart.ml) / (W - chart.ml - chart.mr)) * (chart.n - 1)), 0, chart.n - 1);
  }
  function chartKey(e: KeyboardEvent) {
    if (!chart) return;
    const d = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key];
    if (d) { e.preventDefault(); hov = clamp((hov ?? chart.n - 1) + d, 0, chart.n - 1); }
  }

  /* ---------- Menü „More“ ---------- */
  let more = $state<{ a: Account; x: number; y: number } | null>(null);
  let pop = $state<HTMLElement>();
  let moreBtn: HTMLElement | null = null;
  function openMore(a: Account, e: MouseEvent) {
    moreBtn = e.currentTarget as HTMLElement;
    const r = moreBtn.getBoundingClientRect();
    more = more?.a === a ? null : { a, x: r.right, y: r.bottom + 6 };
  }
  // Nach dem Zeichnen ins Fenster schieben: rechtsbündig zum Knopf, bei Platzmangel nach oben
  $effect(() => {
    if (!more || !pop || !moreBtn) return;
    const r = moreBtn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
    pop.style.top = (r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    (pop.querySelector('button') as HTMLElement | null)?.focus();
  });
  function closeMore(back = false) {
    more = null;
    if (back) moreBtn?.focus();
  }
  function menuKey(e: KeyboardEvent) {
    const L = [...(pop?.querySelectorAll<HTMLElement>('button') ?? [])], i = L.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMore(true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length]?.focus(); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); (e.key === 'Home' ? L[0] : L.at(-1))?.focus(); }
  }

  /* ---------- Ziehen zum Sortieren ---------- */
  let drag = $state<string | null>(null);
  function gripKey(a: Account, e: KeyboardEvent) {
    const i = S.accounts.indexOf(a), d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (d) { e.preventDefault(); move(a.puuid, i + d); requestAnimationFrame(() => (document.querySelector(`[data-grip="${a.puuid}"]`) as HTMLElement | null)?.focus()); }
  }
</script>


<svelte:window onclick={(e) => { if (more && !(e.target as Element).closest('#more,[data-more]')) more = null; }} onresize={() => (more = null)} />

{#if !S.accounts.length}
  <div class="page"><div class="stage"><div class="fm"><div style="display:grid;place-items:center;margin-bottom:18px;transform:scale(2)">{@html LOGO}</div><h2>All your accounts in one place</h2><div class="go"><button class="btn pri lg" onclick={() => addAccount()}>{@html ic('plus')}Add account</button></div></div></div></div>
{:else if looked}
  {@const r = rank(solo(looked))}
  <div class="page"><h1 class="sr">Accounts</h1>
  <div class="acc-l">
    <section aria-label="Your accounts">
      <div class="row" style="margin:6px 0 12px;min-height:30px"><h2 class="sp">Your accounts <span class="mu2">{S.accounts.length}</span></h2>
        {#if PERSONAL}<span class="row mu" style="gap:8px;font-size:12.5px" data-tip="Logs in to the last account when Tear starts">Auto login <button class="sw" role="switch" aria-checked={S.opt.login} aria-label="Auto login" onclick={() => (S.opt.login = !S.opt.login)}></button></span>{/if}
        {#if S.accounts.length > 1}<button class="btn sm" onclick={() => (D.d = { k: 'copy' })}>{@html ic('copy')}Copy settings</button>{/if}
      </div>
      <div class="al" onscroll={() => (more = null)}>
        {#each S.accounts as a, i (a.puuid)}
          {@const ra = rank(solo(a))}
          {@const s = solo(a)}
          {@const [sc, st, ss] = status(a)}
          {@const g = s ? s.w + s.l : 0}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <div class={['ar', a === looked && 'cur', drag === a.puuid && 'drag']} style="--c:{tierColor(s)}" data-id={a.puuid} draggable={drag === a.puuid}
            ondragover={(e) => { if (drag) { e.preventDefault(); if (drag !== a.puuid) move(drag, i); } }} ondragend={() => (drag = null)}
            onclick={(e) => { if (!(e.target as Element).closest('button,a')) S.look = a.puuid; }}>
            <button class="grip" data-grip={a.puuid} aria-label="Move {rid(a)}, arrow up or down" onpointerdown={() => (drag = a.puuid)} onkeydown={(e) => gripKey(a, e)}>{@html ic('grip')}</button>
            <span class="avw">{@html av(a.icon, a.name, 48)}</span>
            <button class="nm" aria-pressed={a === looked} aria-label="Show {rid(a)}" onclick={() => (S.look = a.puuid)}><b>{a.name} <span class="mu2">#{a.tag}</span></b><small>{platLabel(a.platform)} · {#if sc === 'warn'}<span style="color:var(--warn)">{st}</span>{:else if sc === 'live'}<span class="win">{st}</span>{:else}{ss || st}{/if}</small></button>
            <span class="rk">{@html crest(s, 34)}<span><b>{ra.t}</b><small>{#if ra.none}{#if a.prov}<span class="plc">{#each Array(a.prov[1]) as _, k (k)}<i class={k < a.prov[0] ? 'd' : ''}></i>{/each}</span>{:else}No ranked games{/if}{:else}{ra.lp} LP{#if g}&nbsp;· <span class={pct(s!.w, g) >= 50 ? 'win' : 'loss'}>{pct(s!.w, g)}%</span> <span class="mu2">{g} games</span>{/if}{/if}</small></span></span>
            <span class="act">
              {#if isActive(a)}<span class="on">{@html ic('check')}Active</span>
              {:else if a.expired || !a.login}<button class="btn sm" onclick={() => relogin(a)}>Log in</button>
              {:else}<button class="btn sm" aria-label="Switch to {rid(a)}" onclick={() => switchTo(a.puuid)}>Switch</button>{/if}
            </span>
            <button class="ib" data-more aria-haspopup="menu" aria-expanded={more?.a === a} aria-label="More for {rid(a)}" onclick={(e) => openMore(a, e)}>{@html ic('dots')}</button>
          </div>
        {/each}
        <button class="addr" onclick={() => addAccount()}>{@html ic('plus')}Add account</button>
      </div>
    </section>

    <section class="card det" aria-label={looked.name}>
      <div class="dhead">{@html av(looked.icon, looked.name, 56)}<div class="sp" style="min-width:0"><h2 class="cut">{#if S.caps.riot}<a href="#profile/{looked.platform}/{looked.puuid}">{looked.name} <span class="mu2">#{looked.tag}</span></a>{:else}{looked.name} <span class="mu2">#{looked.tag}</span>{/if}</h2><span class="mu">Level {looked.level} · {platLabel(looked.platform)}</span></div></div>
      {#if looked.expired || !looked.login}<div class="warnb">{@html ic('lock')}<span class="sp"><b>Login expired</b><br>Log in once more to switch to this account.</span><button class="btn sm" onclick={() => relogin(looked)}>Log in again</button></div>{/if}
      {#if r.none}
        <div class="empty">{@html crest(null, 72)}<h2>{looked.prov ? 'Placement games' : 'Unranked'}</h2>
          {#if looked.prov}{@const [g, n] = looked.prov}<div class="plc" style="gap:6px">{#each Array(n) as _, k (k)}<i class={k < g ? 'd' : ''} style="width:42px;height:8px;border-radius:4px"></i>{/each}</div><span>{g} of {n} played</span>{/if}
        </div>
      {:else}
        {@const s = solo(looked)!}
        <dl class="facts">
          <div class="fact"><dt>Rank</dt><dd style="color:{tierColor(s)}">{r.t}<small>{r.lp} LP</small></dd></div>
          <div class="fact"><dt>Today</dt><dd>{#if facts?.day}{facts.dw}W {facts.dn}L<small class={facts.known ? (facts.dl < 0 ? 'loss' : 'win') : ''}>{facts.known ? sg(facts.dl) + ' LP' : ' '}</small>{:else}No games<small>&nbsp;</small>{/if}</dd></div>
          <div class="fact"><dt>Season</dt><dd>{s.w}W {s.l}L<small>{pct(s.w, s.w + s.l)}%</small></dd></div>
          <div class="fact" data-tip="Average of the last 20 ranked games"><dt>LP per game</dt><dd>{#if facts?.up != null || facts?.dn2 != null}{#if facts?.up != null}<span class="win">{sg(facts.up)}</span>{/if} {#if facts?.dn2 != null}<span class="loss">{sg(facts.dn2)}</span>{/if}{:else}–{/if}<small>win / loss</small></dd></div>
        </dl>
        <div class="chart lpg" bind:this={host} bind:clientWidth={W} bind:clientHeight={H}>
          {#if chart}
            {@const c = chart}
            {@const e = c.V[c.n - 1]}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <svg height={H} viewBox="0 0 {W} {H}" tabindex="0" role="img" aria-label="LP history, from {rankAbs(c.V[0]).t} {rankAbs(c.V[0]).lp} LP to {rankAbs(e).t} {rankAbs(e).lp} LP" onpointermove={hover} onpointerleave={() => (hov = null)} onblur={() => (hov = null)} onkeydown={chartKey}>
              <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7C6CFF" stop-opacity=".3" /><stop offset="1" stop-color="#7C6CFF" stop-opacity="0" /></linearGradient></defs>
              <g class="grid">{#each c.grid as [y, t] (y)}<line x1={c.ml} x2={W - c.mr + 8} y1={y} y2={y} /><text x={W - c.mr + 14} y={y + 4}>{t}</text>{/each}
              {#each c.ticks as [x, t, a], i (i)}<text {x} y={H - 6} text-anchor={a}>{t}</text>{/each}</g>
              <path class="ar2" d="{c.line}L{c.X(c.n - 1)} {c.PB}L{c.ml} {c.PB}Z" />
              {#if c.dash}<path class="ln est" d={c.dash} />{/if}
              {#if c.solid}<path class="ln" d={c.solid} />{/if}
              {#if hov != null}<line class="hl" x1={c.X(hov)} x2={c.X(hov)} y1={c.mt} y2={c.PB} />{/if}
              <circle class="pt" r="5" cx={c.X(hov ?? c.n - 1)} cy={c.Y(c.V[hov ?? c.n - 1])} />
            </svg>
            {#if hov != null}
              {@const v = c.V[hov]}
              {@const ra = rankAbs(v)}
              {@const d = hov ? v - c.V[hov - 1] : 0}
              {@const x = c.X(hov)}
              <div class="ctip" style="left:{x + 180 > W ? x - 170 : x + 14}px;top:{Math.max(0, c.Y(v) - 30)}px"><span class="mu">{dfmt(G[hov][0])}{hov < c.ke ? ', estimated' : ''}</span><b>{ra.t} · {ra.lp} LP</b>{#if hov}<span class={d < 0 ? 'loss' : 'win'}>{sg(d)} LP</span>{/if}</div>
            {/if}
          {:else}
            <p class="mu" style="padding-top:12px">The LP history starts with the next ranked game.</p>
          {/if}
        </div>
        {#if chart}<div class="row mu" style="font-size:12px;margin-top:8px;gap:16px"><span class="row" style="gap:6px"><svg width="22" height="4"><line x1="0" y1="2" x2="22" y2="2" stroke="var(--ac)" stroke-width="2.5" /></svg>Recorded</span>{#if chart.ke}<span class="row" style="gap:6px"><svg width="22" height="4"><line x1="0" y1="2" x2="22" y2="2" stroke="var(--ac)" stroke-width="2.5" stroke-dasharray="4 4" opacity=".7" /></svg>Estimated from older games</span>{/if}</div>{/if}
      {/if}
    </section>
  </div>
  </div>
{/if}

{#if more}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div class="pop" id="more" role="menu" tabindex="-1" bind:this={pop} style="left:{more.x}px;top:{more.y}px;min-width:190px" onkeydown={menuKey}>
    <button class="mi" role="menuitem" onclick={() => { const a = more!.a; more = null; go(`profile/${a.platform}/${a.puuid}`); }}>{@html ic('profile')}<span>Profile</span></button>
    {#if !isActive(more.a)}<hr><button class="mi" role="menuitem" style="color:var(--loss)" onclick={() => { const a = more!.a; more = null; moreBtn?.focus(); D.d = { k: 'remove', a, n: 0 }; }}>{@html ic('trash')}<span>Remove</span></button>{/if}
  </div>
{/if}
