<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import { S, platLabel, profSub, touchRecent } from '../lib/store.svelte';
  import { api, errText, type Profile, type Rank } from '../lib/api';
  import { ic } from '../lib/icons';
  import { av, ch, champName, champKey, emb, rank, stack } from '../lib/parts';
  import { nf, pct, kr, kpt, since } from '../lib/fmt';
  import { meOf, res, QF, champStats, playedWith } from '../lib/stats';
  import { toast } from '../lib/ui';
  import Seg from '../lib/Seg.svelte';
  import MatchRow from './MatchRow.svelte';

  let P = $state<Profile | null>(null);
  let loading = $state<{ done: number; total: number } | null>(null);
  let busy = $state(false);
  let more = $state(false);
  let err = $state('');
  let tab = $state('over');
  let q = $state('all');
  let champ = $state(0);
  let shown = $state(10);
  let open = $state<string | null>(null);
  let sort = $state<[string, number]>(['g', -1]);
  let now = $state(Date.now());
  let token = 0;

  const clock = setInterval(() => (now = Date.now()), 30_000);
  const unlisten = listen<{ puuid: string; done: number; total: number }>('profile-progress', (e) => {
    if (loading && P === null && profSub().endsWith(e.payload.puuid)) loading = { done: e.payload.done, total: e.payload.total };
  });
  onDestroy(() => { clearInterval(clock); unlisten.then((f) => f()); });

  /** Zeit bis zum fertig gezeichneten Profil */
  const painted = (name: string, t0: number) => tick().then(() => requestAnimationFrame(() => {
    const now = performance.now(), w = window as any;
    api.metric(name, now - t0);
    // Ab Enter in der Suche, mit Namenssuche
    if (w.tearT0) { api.metric(name.replace('profile_', 'search_'), now - w.tearT0); w.tearT0 = 0; }
  }));

  async function load(sub: string, force = false) {
    const [platform, puuid] = sub.split('/');
    const my = ++token;
    if (!force) { tab = 'over'; q = 'all'; champ = 0; shown = 10; open = null; err = ''; }
    if (!puuid) { P = null; return; }
    const t0 = performance.now();
    let had = !!P && P.puuid === puuid;
    if (!force) {
      const c = await api.cached(puuid);
      if (my !== token) return;
      had = !!c;
      P = c;
      if (c) painted('profile_cached_ms', t0);
      else loading = { done: 0, total: 0 };
    }
    busy = true;
    try {
      const f = await api.refresh(puuid, platform, force);
      if (my !== token) return;
      P = f;
      painted(had ? (force ? 'profile_update_ms' : 'profile_refresh_ms') : 'profile_cold_ms', t0);
    } catch (e) {
      if (my !== token) return;
      // Ohne Profil steht der Fehler auf der Seite, sonst als Hinweis
      if (!had) err = errText(e);
      else toast(errText(e));
    } finally {
      if (my === token) { busy = false; loading = null; }
    }
  }

  $effect(() => { const s = profSub(); untrack(() => load(s)); });
  $effect(() => { if (P) { const { puuid, icon, name, tag } = P; untrack(() => touchRecent(puuid, icon, name, tag)); } });
  $effect(() => {
    const top = P?.mastery[0];
    S.wall = top ? champKey(top[0]) : null;
  });

  async function loadMore() {
    if (!P) return;
    if (L.length > shown || !P.more) { shown += 10; return; }
    more = true;
    const my = token;
    try {
      const r = await api.more(P.puuid, P.platform);
      if (my !== token || !P) return;
      P.matches = [...P.matches, ...r.matches];
      P.more = r.more;
      shown += 10;
    } catch (e) { toast(errText(e)); } finally { more = false; }
  }

  const all = $derived(P?.matches ?? []);
  const L = $derived(P ? all.filter((m) => QF[q](m.queue) && (!champ || meOf(m, P!.puuid).champ === champ)) : []);
  const solo = $derived(P?.ranks.find((r) => r.q === 'solo'));
  const flex = $derived(P?.ranks.find((r) => r.q === 'flex'));
  const champsInMatches = $derived(P ? [...new Set(all.map((m) => meOf(m, P!.puuid).champ))].sort((a, b) => champName(a).localeCompare(champName(b))) : []);
  const mates = $derived(P ? playedWith(all, P.puuid) : []);
  const masteryOf = (id: number) => P?.mastery.find((m) => m[0] === id);

  // Letzte 20
  const l20 = $derived.by(() => {
    if (!P) return null;
    const M = L.slice(0, 20), Pl = M.filter((m) => !m.remake), n = Pl.length || 1, me = Pl.map((m) => meOf(m, P!.puuid));
    const w = me.filter((x) => x.win).length, s = (k: 'k' | 'd' | 'a' | 'kp') => me.reduce((a, x) => a + x[k], 0) / n;
    const top = champStats(M, P.puuid).sort((a, b) => b.g - a.g || b.w - a.w).slice(0, 3);
    return { M, Pl, n, w, k: s('k'), d: s('d'), a: s('a'), kp: s('kp'), top, rm: M.length - Pl.length };
  });

  // Champions-Tabelle
  const table = $derived.by(() => {
    if (!P) return [];
    const [k, dir] = sort;
    const val: Record<string, (c: ReturnType<typeof champStats>[number]) => number | string> = {
      n: (c) => champName(c.id), g: (c) => c.g, w: (c) => c.w / c.g, k: (c) => (c.k + c.a) / (c.d || 1), c: (c) => c.cs / c.min, m: (c) => masteryOf(c.id)?.[2] ?? 0,
    };
    return champStats(all, P.puuid).sort((x, y) => { const a = val[k](x), b = val[k](y); return (a < b ? -1 : a > b ? 1 : 0) * dir; });
  });
  const csort = (v: string) => (sort = [v, sort[0] === v ? -sort[1] : v === 'n' ? 1 : -1]);

  const R = 40, U = 2 * Math.PI * R;
  const formTip = (m: import('../lib/api').Match) => { const me = meOf(m, P!.puuid); return `${res(m, me)[1]}, ${champName(me.champ)}`; };
</script>

{#snippet rankCard(t: string, r: Rank | undefined)}
  {const x = $derived(rank(r))}
  <section class="panel rk" aria-label={t}>{@html emb(r)}<div class="sp"><span class="sub">{t}</span><b class="rt">{x.t}</b>{#if !x.none}<span class="sub">{x.lp} LP</span>{/if}</div>
    {#if r}<div class="num"><b class="rt">{pct(r.w, r.w + r.l)}%</b><span class="nw"><span class="win">{r.w}W</span> <span class="loss">{r.l}L</span></span></div>{/if}</section>
{/snippet}

{#snippet th(k: string, t: string, c = '')}
  <th class={c} aria-sort={sort[0] === k ? (sort[1] > 0 ? 'ascending' : 'descending') : 'none'}><button onclick={() => csort(k)}>{t}{#if sort[0] === k}{@html ic(sort[1] > 0 ? 'up' : 'down')}{/if}</button></th>
{/snippet}

{#if P}
  <div class="page"><h1 class="sr">Profile</h1>
    <section class="panel phead">
      <span class="pav">{@html av(P.icon, P.name, 84)}<i class="lvl">{P.level}</i></span>
      <div class="sp" style="min-width:0">
        <h1 class="name cut">{P.name} <span>#{P.tag}</span></h1>
        <div class="row past"><span class="tag">{platLabel(P.platform)}</span></div>
        <div class="row" style="margin-top:12px">
          <Seg opts={[['over', 'Overview'], ['champs', 'Champions']]} cur={tab} label="Profile" pick={(v) => (tab = v)} />
          {#if tab === 'over' && all.length}
            <span class="vr"></span>
            <Seg opts={[['all', 'All'], ['solo', 'Solo'], ['flex', 'Flex']]} cur={q} label="Queue" pick={(v) => { q = v; shown = 10; }} />
            <label class="sr" for="mc">Champion</label>
            <select class="sel" id="mc" value={String(champ)} onchange={(e) => { champ = +e.currentTarget.value; shown = 10; }}>
              <option value="0">All champions</option>
              {#if champ && !champsInMatches.includes(champ)}<option value={String(champ)}>{champName(champ)}</option>{/if}
              {#each champsInMatches as c (c)}<option value={String(c)}>{champName(c)}</option>{/each}
            </select>
          {/if}
        </div>
      </div>
      <div class="pr"><div class="row"><span class="sub" role="status">{busy ? 'Updating' : `Updated ${since(P.updated, now)}`}</span><button class="btn pri" disabled={busy} onclick={() => load(profSub(), true)}>{@html ic('refresh')}Update</button></div></div>
    </section>

    {#if tab === 'champs'}
      <section class="panel ctab" aria-label="Champions"><table><thead><tr>{@render th('n', 'Champion')}{@render th('g', 'Games')}{@render th('w', 'Win rate')}{@render th('k', 'KDA')}{@render th('c', 'CS/min', 'num')}{@render th('m', 'Mastery', 'num')}</tr></thead>
        <tbody>{#each table as c (c.id)}{const ms = $derived(masteryOf(c.id))}
          <tr><td><button class="row" onclick={() => { tab = 'over'; q = 'all'; champ = c.id; shown = 10; }}>{@html ch(c.id, 38)}<b>{champName(c.id)}</b></button></td>
            <td><span class="wl"><i class="w" style="flex:{c.w}">{c.w}W</i><i class="n" style="flex:{c.g - c.w}">{c.g - c.w}L</i></span></td>
            <td><b>{pct(c.w, c.g)}%</b> <span class="sub">{c.g} {c.g === 1 ? 'game' : 'games'}</span></td>
            <td class="kt"><b>{kr(c.k, c.d, c.a)}</b><small class="nw">{nf(c.k / c.g, 1)} / {nf(c.d / c.g, 1)} / {nf(c.a / c.g, 1)}</small></td>
            <td class="num">{nf(c.cs / c.min, 1)}</td>
            <td class="num">{#if ms}<b>{kpt(ms[2])}</b> <span class="sub">Lv {ms[1]}</span>{:else}<span class="faint">–</span>{/if}</td></tr>
        {/each}</tbody></table></section>
    {:else if !all.length}
      <div class="pg"><div class="col">{@render rankCard('Ranked Solo', solo)}{@render rankCard('Ranked Flex', flex)}</div><section class="panel pe">{@html ic('matches')}<h2>No matches yet</h2></section></div>
    {:else}
      <div class="pg">
        <div class="col">
          {@render rankCard('Ranked Solo', solo)}{@render rankCard('Ranked Flex', flex)}
          {#if P.mastery.length}
            <section class="panel cl7" aria-label="Champions"><header><h2 class="sp">Champions</h2><button class="btn sm" aria-label="All champions" onclick={() => (tab = 'champs')}>All</button></header>
              {#each P.mastery.slice(0, 6) as m (m[0])}
                <button aria-pressed={champ === m[0]} onclick={() => { champ = champ === m[0] ? 0 : m[0]; shown = 10; }}>{@html ch(m[0], 36)}<span class="sp" style="min-width:0"><b class="cut">{champName(m[0])}</b><small class="nw">Level {m[1]}</small></span><span class="num"><b>{kpt(m[2])}</b><small class="nw">points</small></span></button>
              {/each}
            </section>
          {/if}
          {#if mates.length}
            <section class="panel cl7" aria-label="Played with"><header><h2>Played with</h2></header>
              {#each mates as x (x.puuid)}
                <a href="#profile/{P.platform}/{x.puuid}">{@html av(0, x.name, 36)}<span class="sp" style="min-width:0"><b class="cut">{x.name}</b><small>#{x.tag}</small></span><span class="num"><b>{pct(x.w, x.g)}%</b><small class="nw">{x.g} games</small></span></a>
              {/each}
            </section>
          {/if}
        </div>
        <div class="col">
          {#if l20 && L.length}
            <section class="panel l20" aria-label="Last {l20.M.length} games">
              <div class="row" style="gap:18px"><div class="don"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r={R} stroke="var(--cl)" /><circle cx="50" cy="50" r={R} stroke="var(--cw)" stroke-dasharray="{(l20.w / l20.n) * U} {U}" transform="rotate(-90 50 50)" /></svg><b>{pct(l20.w, l20.Pl.length)}%</b></div>
                <div><span class="sub">Last {l20.M.length}</span><b class="big2"><span class="win">{l20.w}W</span> <span class="loss">{l20.Pl.length - l20.w}L</span>{#if l20.rm} <span class="draw">{l20.rm}R</span>{/if}</b>
                  <span class="form" role="img" aria-label="Last {l20.M.length} games">{#each [...l20.M].reverse() as m (m.id)}<i class={res(m, meOf(m, P.puuid))[0]} data-tip={formTip(m)}></i>{/each}</span></div></div>
              <div><span class="sub">KDA</span><b class="big2">{kr(l20.k, l20.d, l20.a)}</b><span class="nw">{nf(l20.k, 1)} / {nf(l20.d, 1)} / {nf(l20.a, 1)}</span><span class="sub">{nf(l20.kp)}% kill part.</span></div>
              <ul class="t3">{#each l20.top as c (c.id)}<li>{@html ch(c.id, 34)}<span><b>{pct(c.w, c.g)}%</b> <span class="sub nw">{c.w}W {c.g - c.w}L</span></span><span class="num"><b>{kr(c.k, c.d, c.a)}</b> <span class="sub">KDA</span></span></li>{/each}</ul>
            </section>
          {/if}
          <div id="ml">
            {#each L.slice(0, shown) as m (m.id)}
              <MatchRow {m} puuid={P.puuid} platform={P.platform} open={open === m.id} toggle={() => (open = open === m.id ? null : m.id)} />
            {:else}
              <section class="panel pe"><h2>No matches found</h2><button class="btn sm" onclick={() => { q = 'all'; champ = 0; }}>Show all</button></section>
            {/each}
          </div>
          {#if L.length > shown || (P.more && q === 'all' && !champ)}
            <button class="btn more" disabled={more} onclick={loadMore}>{#if more}<span class="spin"></span>{/if}Load more</button>
          {/if}
        </div>
      </div>
    {/if}
  </div>
{:else if loading}
  {const b = $derived((w: string, h: number, s = '') => `<div class="sk" style="width:${w};height:${h}px;${s}"></div>`)}
  {const Pn = $derived((h: number) => `<div class="panel" style="height:${h}px">${b('32%', 17)}${b('100%', h - 76, 'margin-top:18px')}</div>`)}
  <div class="page" aria-busy="true"><h1 class="sr">Profile</h1>
    <div class="head"><span style="font-size:13px">{loading.total ? `${loading.done} of ${loading.total} matches` : 'Searching'}</span><span style="width:240px">{@html stack(loading.total ? (loading.done / loading.total) * 100 : 0, { n: 20 })}</span></div>
    {@html `${Pn(140)}<div class="pg"><div class="col">${Pn(96).repeat(2)}${Pn(360)}</div><div class="col">${Pn(140)}${Pn(104).repeat(5)}</div></div>`}
  </div>
{:else}
  <div class="page"><h1 class="sr">Profile</h1>
    <section class="panel empty">{@html ic(err ? 'off' : 'profile')}<h2>{err || 'Start League to see your profile'}</h2>
      <div class="row wrap" style="margin-top:8px">{#if err && err !== 'Player not found' && profSub()}<button class="btn" onclick={() => load(profSub())}>{@html ic('refresh')}Try again</button>{/if}<a class="btn pri" href="#search">{@html ic('search')}Search</a></div>
    </section>
  </div>
{/if}
