<script lang="ts">
  import { onMount } from 'svelte';
  import { api, errText, type Match, type Part, type Timeline } from '../lib/api';
  import { RK } from '../lib/store.svelte';
  import { ic } from '../lib/icons';
  import { ch, champName, itm, rank, rune, setup, shard } from '../lib/parts';
  import { kr, mmss, nf, clamp, last } from '../lib/fmt';
  import { teams } from '../lib/stats';
  import Seg from '../lib/Seg.svelte';
  import Gold from './Gold.svelte';

  let { m, me, opp, platform }: { m: Match; me: Part; opp: Part | undefined; platform: string } = $props();

  let tab = $state('score');
  let tl = $state<Timeline | null>(null);
  let tlErr = $state('');
  let death = $state(0);

  const T = $derived(teams(m, me));
  const idx = (p: Part | undefined) => (p && tl ? tl.pids.indexOf(p.puuid) : -1);

  onMount(() => {
    // Ränge der zehn Spieler nachladen, gespeicherte sofort
    const need = m.p.map((p) => p.puuid).filter((id) => !(id in RK));
    if (need.length) api.ranks(need, platform).then((r) => Object.assign(RK, r)).catch(() => {});
  });

  $effect(() => {
    if (tab !== 'score' && !tl && !tlErr) api.timeline(m.id, platform).then((t) => (tl = t)).catch((e) => (tlErr = errText(e)));
  });

  const mi = $derived(idx(me));
  const oi = $derived(idx(opp));
  const at = (arr: number[][], i: number, min: number) => (i < 0 ? 0 : (arr[Math.min(min, arr.length - 1)]?.[i] ?? 0));
  const deaths = $derived(tl && mi >= 0 ? tl.kills.filter((k) => k[2] === mi) : []);

  // Gegenstände in der Reihenfolge des ersten Kaufs, mit Minute
  const build = $derived.by(() => {
    const fin = me.items.slice(0, 6).filter(Boolean);
    if (!tl || mi < 0) return fin.map((id) => ({ id, min: null as number | null }));
    return fin
      .map((id) => { const b = tl!.items.find((x) => x[0] === mi && x[2] === id && x[3] === 0); return { id, min: b ? Math.round(b[1] / 60000) : null, t: b?.[1] ?? 1e12 }; })
      .sort((a, b) => a.t - b.t);
  });
  const skills = $derived(tl && mi >= 0 ? tl.skills.filter((s) => s[0] === mi).map((s) => ['Q', 'W', 'E', 'R'][s[1] - 1]).filter(Boolean).slice(0, 18) : []);
</script>

{#snippet teamTable(L: Part[], t: string, win: boolean)}
  {const mx = $derived(Math.max(1, ...L.map((p) => p.dmg)))}
  <section class="tt" role="table" aria-label={t}>
    <div class="tr th2" role="row"><h3 role="columnheader">{t} <span class={win ? 'win' : 'loss'}>{win ? 'Win' : 'Loss'}</span></h3>{#each ['KDA', 'Damage', 'CS', 'Vision', 'Items'] as h (h)}<span role="columnheader">{h}</span>{/each}</div>
    {#each L as p (p.puuid)}
      {const r = $derived(RK[p.puuid])}
      <div class={["tr", {"you": p.puuid === me.puuid}]} role="row">
        <span class="row" role="cell" style="min-width:0">{@html ch(p.champ, 36)}{@html setup(p, 16)}<span style="min-width:0"><a class="cut pn" href="#profile/{platform}/{p.puuid}">{p.name}</a><span class="sub cut" style="display:block">{r ? rank(r.find((x) => x.q === 'solo')).t : ''}</span></span></span>
        <span class="kda nw" role="cell">{p.k} / {p.d} / {p.a}<small>{kr(p.k, p.d, p.a)} KDA</small></span>
        <span class="dmg" role="cell">{nf(p.dmg)}<i style="--w:{(p.dmg / mx) * 100}%"></i></span>
        <span role="cell" class="num">{p.cs}</span><span role="cell" class="num">{p.vis}</span>
        <span role="cell"><span class="its" role="img" aria-label="{p.items.slice(0, 6).filter(Boolean).length} items">{@html p.items.slice(0, 6).map(itm).join('')}</span></span>
      </div>
    {/each}
  </section>
{/snippet}

{#snippet cmp(l: string, a: number, b: number, f: (v: number) => string = (v) => nf(v))}
  {const w = $derived(a >= b)}
  {const mx = $derived(Math.max(a, b) || 1)}
  <span class="lb">{l}</span>{#if w}<b>{f(a)}</b>{:else}<span class="lo">{f(a)}</span>{/if}<span class="bars" aria-hidden="true"><span><i style="width:{(a / mx) * 100}%"></i></span><span><i style="width:{(b / mx) * 100}%"></i></span></span>{#if w}<span class="lo num">{f(b)}</span>{:else}<b class="num">{f(b)}</b>{/if}
{/snippet}

<div class="row mxt"><Seg opts={[['score', 'Scoreboard'], ['sum', 'Summary'], ['build', 'Build']]} cur={tab} label="Match details" pick={(v) => (tab = v)} /></div>

{#if tab === 'score'}
  {@render teamTable(T[0], `${me.name}'s team`, me.win)}
  {#if T[1].length}{@render teamTable(T[1], 'Enemy team', T[1][0].win)}{/if}
{:else if !tl}
  <p class="dinfo">{#if tlErr}{tlErr}{:else}<span class="spin"></span>{/if}</p>
{:else if tab === 'build'}
  <div class="bld">
    <h3>Items</h3>
    <div class="itl">{@html build.map((x) => `<span>${itm(x.id)}<small>${x.min == null ? '' : x.min + ' min'}</small></span>`).join(ic('right'))}</div>
    <h3>Runes</h3>
    <div class="runes">{@html rune(me.perks[0], 44) + me.perks.slice(1, 4).map((x) => rune(x, 30)).join('')}<span class="vr"></span>{@html me.perks.slice(4).map((x) => rune(x, 30)).join('')}<span class="vr"></span>{@html me.shards.map((x) => shard(x, 26)).join('')}</div>
    {#if skills.length}<h3>Skills</h3><ol class="sk18" aria-label="Skill order">{#each skills as x, i (i)}<li class="k{x}"><b>{x}</b><small>{i + 1}</small></li>{/each}</ol>{/if}
  </div>
{:else}
  {const x = $derived(deaths[clamp(death, 0, Math.max(0, deaths.length - 1))])}
  {const g15 = $derived(at(tl.gold, mi, 15))}
  {const o15 = $derived(at(tl.gold, oi, 15))}
  <div class="gl">
    <section aria-label="Gold"><header class="row"><h3>Gold</h3><span class="key"><span><i class="m" style="height:3px"></i>{me.name}</span>{#if opp}<span><i style="height:3px;background:#B4C0D4"></i>{champName(opp.champ)}</span>{/if}</span></header>
      <Gold {tl} {mi} {oi} name={me.name} meChamp={champName(me.champ)} oppChamp={opp ? champName(opp.champ) : ''} {deaths} sel={death} pick={(i) => (death = i)} />
      {#if x}
        {const by = $derived([x[1], ...x[3]].filter((i) => i >= 0 && i < 10).map((i) => m.p.find((p) => p.puuid === tl!.pids[i])).filter(Boolean) as Part[])}
        <div class="dinfo" aria-live="polite"><b class="disp" style="font-size:19px;min-width:54px">{mmss(Math.floor(x[0] / 60000), Math.floor(x[0] / 1000) % 60)}</b><span class="comp">{@html by.map((p) => ch(p.champ, 30)).join('')}</span>
          <span class="sp"><b>{by.length ? `Killed by ${by.map((p) => champName(p.champ)).join(' and ')}` : 'Executed'}</b></span>
          <button class="ib" disabled={!death} aria-label="Previous death" onclick={() => (death -= 1)}>{@html ic('left')}</button><span class="sub nw">{death + 1} of {deaths.length}</span><button class="ib" disabled={death >= deaths.length - 1} aria-label="Next death" onclick={() => (death += 1)}>{@html ic('right')}</button></div>
      {:else}<p class="dinfo">No deaths</p>{/if}
    </section>
    {#if opp}
      <section class="vs" aria-label="Lane"><h3>Lane</h3><div class="cmp">
        {#if tl.gold.length > 15}{@render cmp('Gold at 15 min', g15, o15)}{@render cmp('CS at 15 min', at(tl.cs, mi, 15), at(tl.cs, oi, 15))}{/if}
        {@render cmp('KDA ratio', (me.k + me.a) / (me.d || 1), (opp.k + opp.a) / (opp.d || 1), (v) => nf(v, 1))}
        {@render cmp('Damage', me.dmg, opp.dmg)}
        {@render cmp('Kill participation', me.kp, opp.kp, (v) => nf(v) + '%')}
        {@render cmp('Vision score', me.vis, opp.vis)}
        {#if tl.gold.length <= 15}{@render cmp('Gold', last(tl.gold)?.[mi] ?? me.gold, last(tl.gold)?.[oi] ?? opp.gold)}{/if}
      </div></section>
    {/if}
  </div>
{/if}
