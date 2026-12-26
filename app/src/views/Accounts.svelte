<script lang="ts">
  // Accounts wie im Mockup: oben der angesehene Account mit LP-Verlauf, unten die Liste.
  // Den LP-Verlauf zeichnet Tear selbst auf, Riot liefert keinen.
  import { S, accOf, platLabel, DEV, go } from '../lib/store.svelte';
  import { api, type Account, type Match, type Profile } from '../lib/api';
  import { D, rid, isActive, switchTo, addAccount, relogin, move } from '../lib/acc.svelte';
  import { av, emb, rank, rankAbs, ticon, champName, stack, TIERS } from '../lib/parts';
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
    return ['off', 'Ready', played || 'Never played'];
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
    const V = G.map((x) => x[1]), ml = 92, mr = 12, mt = 10, PB = H - 26;
    const lo = Math.floor(Math.min(...V) / 100) * 100, hi = Math.max(lo + 100, Math.ceil(Math.max(...V) / 100) * 100);
    const st = [100, 200, 400].find((x) => ((PB - mt) * x) / (hi - lo) >= 32) || 800;
    const X = (i: number) => ml + (i / (n - 1)) * (W - ml - mr), Y = (v: number) => mt + (1 - (v - lo) / (hi - lo)) * (PB - mt);
    const grid: [number, string][] = [];
    for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) grid.push([Y(v), rankAbs(v).t]);
    const k = Math.min(6, n - 1), ticks: [number, string, string][] = [];
    for (let j = 0; j < k; j++) { const q = Math.round((j * (n - 1)) / k), t = dfmt(G[q][0]); if (ticks.at(-1)?.[1] !== t) ticks.push([X(q), t, j ? 'middle' : 'start']); }
    if (ticks.at(-1)?.[1] === dfmt(G[n - 1][0])) ticks.pop();
    ticks.push([W - mr, dfmt(G[n - 1][0]), 'end']);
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
  }

  /* ---------- Ziehen zum Sortieren ---------- */
  let drag = $state<string | null>(null);
  function gripKey(a: Account, e: KeyboardEvent) {
    const i = S.accounts.indexOf(a), d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (d) { e.preventDefault(); move(a.puuid, i + d); requestAnimationFrame(() => (document.querySelector(`[data-grip="${a.puuid}"]`) as HTMLElement | null)?.focus()); }
  }
</script>

<svelte:window onclick={(e) => { if (more && !(e.target as Element).closest('#more,[data-more]')) more = null; }} onscroll={() => (more = null)} onresize={() => (more = null)} />

{#if !S.accounts.length}
  <div class="first"><div>{@html ticon(64)}<h1>All your accounts in one place</h1><div class="row" style="margin-top:28px"><button class="btn pri" style="height:42px;padding:0 20px;font-size:15px" onclick={addAccount}>Add account</button></div></div></div>
{:else if looked}
  {@const r = rank(solo(looked))}
  <div class={['page acp', r.none && !looked.prov && 'unr']}><h1 class="sr">Accounts</h1>
    <section class="panel hero" aria-label={looked.name}>
      <div class="row" style="gap:16px;margin-bottom:18px">{@html av(looked.icon, looked.name, 52)}
        <div class="sp" style="min-width:0"><h1 class="name cut"><a href="#profile/{looked.platform}/{looked.puuid}">{looked.name} <span>#{looked.tag}</span></a></h1>
          <div class="row" style="margin-top:5px;gap:8px">{@html emb(solo(looked))}<b>{r.t}</b>{#if !r.none}<span class="muted">{r.lp} LP</span>{/if}</div></div>
        {#if facts && !r.none}
          {@const s = solo(looked)!}
          <dl class="facts">
            <div><dt>Today</dt><dd>{#if facts.day}{facts.dw}W {facts.dn}L {#if facts.known}<span class={facts.dl < 0 ? 'loss' : 'win'}>{sg(facts.dl)} LP</span>{/if}{:else}No games{/if}</dd></div>
            <div><dt>Season</dt><dd>{s.w}W {s.l}L <span class="muted">{pct(s.w, s.w + s.l)}%</span></dd></div>
            {#if facts.up != null || facts.dn2 != null}<div data-tip="Average of the last 20 ranked games"><dt>LP per game</dt><dd>{#if facts.up != null}<span class="win">{sg(facts.up)}</span>{/if} {#if facts.dn2 != null}<span class="loss">{sg(facts.dn2)}</span>{/if}</dd></div>{/if}
          </dl>
        {/if}
      </div>
      {#if r.none}
        {#if looked.prov}
          {@const [g, n] = looked.prov}
          <div class="plc">{@html stack(g, { n, max: n, h: 36, label: `${g} of ${n} placement games` })}<p class="sub" style="margin-top:9px">{g} of {n} placement games</p></div>
        {/if}
      {:else}
      <div class="chart lpg" bind:this={host} bind:clientWidth={W} bind:clientHeight={H}>
        {#if chart}
          {@const c = chart}
          {@const e = c.V[c.n - 1]}
          <svg height={H} viewBox="0 0 {W} {H}" tabindex="0" role="img" aria-label="LP history, from {rankAbs(c.V[0]).t} {rankAbs(c.V[0]).lp} LP to {rankAbs(e).t} {rankAbs(e).lp} LP" onpointermove={hover} onpointerleave={() => (hov = null)} onblur={() => (hov = null)} onkeydown={chartKey}>
            <defs><linearGradient id="lpf" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5E99FF" stop-opacity=".38" /><stop offset="1" stop-color="#5E99FF" stop-opacity="0" /></linearGradient></defs>
            {#each c.grid as [y, t] (y)}<line x1={c.ml} x2={W - c.mr} y1={y} y2={y} stroke="rgba(255,255,255,.1)" /><text x={c.ml - 12} y={y + 4} text-anchor="end">{t}</text>{/each}
            {#each c.ticks as [x, t, a], i (i)}<text {x} y={H - 5} text-anchor={a}>{t}</text>{/each}
            <path d="{c.line}L{c.X(c.n - 1)} {c.PB}L{c.ml} {c.PB}Z" fill="url(#lpf)" />
            {#if c.dash}<path d={c.dash} fill="none" stroke="#7FB0FF" stroke-opacity=".75" stroke-width="2.4" stroke-dasharray="5 6" stroke-linejoin="round" stroke-linecap="round" />{/if}
            {#if c.solid}<path d={c.solid} fill="none" stroke="#7FB0FF" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />{/if}
            <circle cx={c.X(c.n - 1)} cy={c.Y(e)} r="5" fill="#fff" stroke="#4C8DFF" stroke-width="2.5" />
            {#if hov != null}<line class="xh" x1={c.X(hov)} x2={c.X(hov)} y1={c.mt} y2={c.PB} stroke="#C6D2E6" />{/if}
          </svg>
          {#if hov != null}
            {@const v = c.V[hov]}
            {@const ra = rankAbs(v)}
            {@const d = hov ? v - c.V[hov - 1] : 0}
            {@const x = c.X(hov)}
            <div class="ctip" style="left:{x + 200 > W ? x - 190 : x + 14}px;top:{c.mt}px"><span class="muted">{dfmt(G[hov][0])}{hov < c.ke ? ', estimated' : ''}</span><div>{ra.t}<b>{ra.lp} LP</b></div>{#if hov}<div>Change<b class={d < 0 ? 'loss' : 'win'}>{sg(d)}</b></div>{/if}</div>
          {/if}
        {:else}
          <p class="sub" style="padding-top:12px">The LP history starts with the next ranked game.</p>
        {/if}
      </div>
      {/if}
    </section>

    <section class="panel list" aria-label="Your accounts">
      <header><h2>Your accounts</h2><span class="tag">{S.accounts.length}</span><span class="sp"></span>
        {#if DEV}<span class="alog" data-tip="Logs in to the last account when Tear starts"><span class="swl"><b id="s-login">Auto login</b><button class="sw" role="switch" aria-checked={S.opt.login} aria-labelledby="s-login" onclick={() => (S.opt.login = !S.opt.login)}></button></span></span>{/if}
        {#if S.accounts.length > 1}<button class="btn" onclick={() => (D.d = { k: 'copy' })}>{@html ic('copy')}Copy settings</button>{/if}
        <button class="btn pri" onclick={addAccount}>{@html ic('plus')}Add account</button></header>
      <div role="table" aria-label="Accounts">
        <div class="ah" role="row">{#each ['<span class="sr">Move</span>', 'Account', 'Server', 'Status', 'Rank', 'Win rate', 'Last 20', '<span class="sr">Switch</span>', '<span class="sr">More</span>'] as h (h)}<span role="columnheader">{@html h}</span>{/each}</div>
        <div class="al" role="rowgroup" onscroll={() => (more = null)}>
          {#each S.accounts as a, i (a.puuid)}
            {@const ra = rank(solo(a))}
            {@const s = solo(a)}
            {@const [sc, st, ss] = status(a)}
            {@const L = last20(a)}
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <div class="ar" class:on={isActive(a)} class:look={a === looked} role="row" data-id={a.puuid} draggable={drag === a.puuid}
              ondragover={(e) => { if (drag) { e.preventDefault(); if (drag !== a.puuid) move(drag, i); } }} ondragend={() => (drag = null)}
              onclick={(e) => { if (!(e.target as Element).closest('button,a')) S.look = a.puuid; }}>
              <span role="cell"><button class="ib grip hov" data-grip={a.puuid} aria-label="Move {rid(a)}, arrow up or down" style="width:26px" onpointerdown={() => (drag = a.puuid)} onkeydown={(e) => gripKey(a, e)}>{@html ic('grip')}</button></span>
              <span role="cell" style="min-width:0"><button class="row id" aria-pressed={a === looked} aria-label="Show {rid(a)}" onclick={() => (S.look = a.puuid)}>{@html av(a.icon, a.name, 40)}<span style="min-width:0"><b class="cut" style="display:block">{a.name}</b><span class="sub">#{a.tag}</span></span></button></span>
              <span role="cell">{platLabel(a.platform)}</span>
              <span role="cell" class="stt"><i class="dot {sc}"></i><b class="nw">{st}</b>{#if ss}<small>{ss}</small>{/if}</span>
              <span class="row" role="cell" style="gap:8px">{@html emb(s)}<span><b class="nw">{ra.t}</b>{#if !ra.none}<small class="nw">{ra.lp} LP</small>{:else if a.prov}<small class="nw">{a.prov[0]} of {a.prov[1]} placements</small>{/if}</span></span>
              <span role="cell">{#if s && s.w + s.l}<b>{pct(s.w, s.w + s.l)}%</b><small class="nw"><span class="win">{s.w}W</span> <span class="loss">{s.l}L</span></small>{:else}<span class="faint">–</span>{/if}</span>
              <span role="cell" style="min-width:0">
                {#if L.length}
                  {@const n = (k: string) => L.filter((m) => res(m, meOf(m, a.puuid))[0] === k).length}
                  <span class="form" role="img" aria-label="Last {L.length} games: {n('w')} wins, {n('n')} losses, {n('d')} remakes">{#each [...L].reverse() as m (m.id)}{@const me = meOf(m, a.puuid)}{@const rr = res(m, me)}<i class={rr[0]} data-tip="{rr[1]}, {champName(me.champ)} vs {champName(laneOpp(m, me).champ)}"></i>{/each}</span>
                {:else}<span class="sub">No games yet</span>{/if}
              </span>
              <span class="act" role="cell">
                {#if isActive(a)}<span class="isact">{@html ic('check')}Active</span>
                {:else if a.expired || !a.login}<button class="btn sm" onclick={() => relogin(a)}>Log in</button>
                {:else}<button class="btn sm" aria-label="Switch to {rid(a)}" onclick={() => switchTo(a.puuid)}>Switch</button>{/if}
              </span>
              <span role="cell"><button class="ib hov" data-more aria-haspopup="menu" aria-expanded={more?.a === a} aria-label="More for {rid(a)}" onclick={(e) => openMore(a, e)}>{@html ic('dots')}</button></span>
            </div>
          {/each}
        </div>
      </div>
    </section>
  </div>
{/if}

{#if more}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div class="pop" id="more" role="menu" tabindex="-1" bind:this={pop} style="left:{more.x}px;top:{more.y}px;min-width:170px" onkeydown={menuKey}>
    <button class="mi" role="menuitem" onclick={() => { const a = more!.a; more = null; go(`profile/${a.platform}/${a.puuid}`); }}>{@html ic('profile')}<span>Profile</span></button>
    <button class="mi loss" role="menuitem" onclick={() => { const a = more!.a; more = null; D.d = { k: 'remove', a, n: 0 }; }}>{@html ic('trash')}<span>Remove</span></button>
  </div>
{/if}
