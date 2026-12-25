<script lang="ts">
  import type { Timeline } from '../lib/api';
  import { nf, sg, clamp, esc, mmss } from '../lib/fmt';

  let { tl, mi, oi, name, meChamp, oppChamp, deaths, sel, pick }: {
    tl: Timeline; mi: number; oi: number; name: string; meChamp: string; oppChamp: string;
    deaths: [number, number, number, number[]][]; sel: number; pick: (i: number) => void;
  } = $props();

  let host: HTMLDivElement;
  let W = $state(0);
  let hover = $state<number | null>(null);
  const H = 360, PB = 276, ml = 62, mr = 18, mt = 12, ly = PB + 58;

  const g = $derived(tl.gold.map((f) => f[mi] ?? 0));
  const og = $derived(oi >= 0 ? tl.gold.map((f) => f[oi] ?? 0) : []);
  const n = $derived(g.length);
  const X = (i: number) => ml + (i / Math.max(1, n - 1)) * (W - ml - mr);
  const step = $derived.by(() => { const hi = Math.max(1, ...g, ...og); return [500, 1000, 2000, 2500, 4000, 5000].find((s) => hi / s <= 5) || 10000; });
  const hi = $derived(Math.ceil(Math.max(1, ...g, ...og) / step) * step);
  const Y = (v: number) => mt + (1 - v / hi) * (PB - mt);
  const path = (a: number[]) => 'M' + a.map((v, i) => X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('L');
  const grid = $derived(Array.from({ length: hi / step + 1 }, (_, k) => k * step));
  const ticks = $derived(Array.from({ length: Math.floor((n - 1) / 5) + 1 }, (_, k) => k * 5));
  const dx = (d: [number, number, number, number[]]) => X(d[0] / 60000);

  function move(e: PointerEvent) {
    const x = e.clientX - host.getBoundingClientRect().left;
    hover = clamp(Math.round(((x - ml) / (W - ml - mr)) * (n - 1)), 0, n - 1);
  }
  function key(e: KeyboardEvent) {
    const d = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key];
    if (d) { e.preventDefault(); hover = clamp((hover ?? n - 1) + d, 0, n - 1); }
  }
  const tipX = (i: number, w = 230) => (X(i) + w + 18 > W ? X(i) - w - 14 : X(i) + 14);
</script>

<div class="chart" id="gold" style="height:360px" bind:this={host} bind:clientWidth={W}>
  {#if W}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <svg height={H} viewBox="0 0 {W} {H}" tabindex="0" role="img" aria-label="Gold over {n - 1} minutes. At the end {nf(g[n - 1])} for {esc(name)}{oppChamp ? ` and ${nf(og[n - 1])} for ${esc(oppChamp)}` : ''}. Arrow keys show single minutes." onpointermove={move} onpointerleave={() => (hover = null)} onblur={() => (hover = null)} onkeydown={key}>
      {#each grid as v (v)}<line x1={ml} x2={W - mr} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.09)'} /><text x={ml - 9} y={Y(v) + 4} text-anchor="end">{nf(v)}</text>{/each}
      {#each ticks as t (t)}<text x={X(t)} y={PB + 20} text-anchor="middle">{t ? t + ' min' : 'Start'}</text>{/each}
      <line x1={ml} x2={W - mr} y1={ly} y2={ly} stroke="rgba(255,255,255,.24)" stroke-width="2" /><text x={ml - 9} y={ly + 4} text-anchor="end">Deaths</text>
      {#if deaths[sel]}<line x1={dx(deaths[sel])} x2={dx(deaths[sel])} y1={mt} y2={ly} stroke="#D47C83" stroke-width="1.5" stroke-dasharray="4 4" opacity=".75" />{/if}
      {#if og.length}<path d={path(og)} fill="none" stroke="#B4C0D4" stroke-width="2.2" stroke-linejoin="round" />{/if}
      <path d={path(g)} fill="none" stroke="#4C8DFF" stroke-width="2.2" stroke-linejoin="round" />
      <line class="xh" x1={hover == null ? 0 : X(hover)} x2={hover == null ? 0 : X(hover)} y1={mt} y2={PB} stroke="#C6D2E6" style="opacity:{hover == null ? 0 : 1}" />
      <rect x={ml} y="0" width={W - ml - mr} height={PB} fill="transparent" />
    </svg>
    {#each deaths as d, i (i)}
      <button class="dm" aria-pressed={i === sel} aria-label="Death at {mmss(Math.floor(d[0] / 60000), Math.floor(d[0] / 1000) % 60)}" style="left:{dx(d)}px;top:{ly}px" onclick={() => pick(i)}><svg viewBox="0 0 14 14"><path d="M3 3l8 8M11 3l-8 8" /></svg></button>
    {/each}
    {#if hover != null}
      <div class="ctip" style="left:{tipX(hover)}px;top:14px"><span class="muted">Minute {hover}</span>
        <div><span class="ln" style="background:#4C8DFF"></span>{name}, {meChamp}<b>{nf(g[hover])}</b></div>
        {#if og.length}<div><span class="ln" style="background:#B4C0D4"></span>{oppChamp}<b>{nf(og[hover])}</b></div><div>Difference<b>{sg(g[hover] - og[hover])}</b></div>{/if}
      </div>
    {/if}
  {/if}
</div>
