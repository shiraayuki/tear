<script lang="ts">
  // Auto accept, Auto pick, Auto ban und Auto runes: nur in eigenen Builds (PERSONAL), siehe docs/riot.md
  import { S } from './store.svelte';
  import { ch, champName } from './parts';
  import { ic } from './icons';
  import ChampPick from './ChampPick.svelte';

  type K = 'accept' | 'autoPick' | 'autoBan' | 'last' | 'runes';
  const flip = (k: K) => (S.opt[k] = !S.opt[k]);
  let open = $state<{ L: 'picks' | 'bans'; i: number; x: number; y: number; top: number; btn: HTMLElement } | null>(null);

  function show(L: 'picks' | 'bans', i: number, e: MouseEvent) {
    const b = e.currentTarget as HTMLElement;
    if (open?.L === L && open.i === i) { open = null; return; }
    const r = b.getBoundingClientRect();
    open = { L, i, x: r.left, y: r.bottom + 8, top: r.top, btn: b };
  }
  function pick(id: number) {
    if (!open) return;
    const L = [...S.opt[open.L]];
    // Derselbe Champion zweimal: alter Platz wird frei
    const j = L.indexOf(id);
    if (id && j >= 0) L[j] = 0;
    L[open.i] = id;
    S.opt[open.L] = L;
    const b = open.btn;
    open = null;
    b.focus();
  }
  const ROWS = [{ k: 'autoPick', L: 'picks', t: 'Auto pick' }, { k: 'autoBan', L: 'bans', t: 'Auto ban' }] as const;
</script>

<div class="opt"><div><b id="o-accept">Auto accept</b></div><button class="sw" role="switch" aria-checked={S.opt.accept} aria-labelledby="o-accept" onclick={() => flip('accept')}></button></div>
{#each ROWS as o (o.k)}
  <div class={['opt ao', !S.opt[o.k] && 'off']}>
    <div><b id="o-{o.k}">{o.t}</b></div>
    <div class="slots" role="group" aria-label="{o.t} order">
      {#each [0, 1, 2] as i (i)}
        {@const id = S.opt[o.L][i] ?? 0}
        <button class={['slot', o.L === 'bans' && 'b']} data-cpk aria-haspopup="dialog" aria-expanded={open?.L === o.L && open.i === i} aria-label="{o.t} {i + 1}: {id ? champName(id) : 'empty'}" data-tip={id ? champName(id) : undefined} onclick={(e) => show(o.L, i, e)}>
          {#if id}{@html ch(id, 46)}{:else}{@html ic('plus')}{/if}<span class="n">{i + 1}</span>
        </button>
      {/each}
    </div>
    <button class="sw" role="switch" aria-checked={S.opt[o.k]} aria-labelledby="o-{o.k}" onclick={() => flip(o.k)}></button>
  </div>
{/each}
<div class={['opt', !S.opt.autoPick && !S.opt.autoBan && 'off']}><div><b id="o-last">Lock in at the last second</b></div><button class="sw" role="switch" aria-checked={S.opt.last} aria-labelledby="o-last" onclick={() => flip('last')}></button></div>
{#if S.caps.riot || S.caps.server}<div class="opt"><div><b id="o-runes">Auto runes</b></div><button class="sw" role="switch" aria-checked={S.opt.runes} aria-labelledby="o-runes" onclick={() => flip('runes')}></button></div>{/if}

{#if open}
  <ChampPick x={open.x} y={open.y} top={open.top} cur={S.opt[open.L][open.i] ?? 0} label="{open.L === 'picks' ? 'Auto pick' : 'Auto ban'} {open.i + 1}" onpick={pick} onclose={() => { const b = open?.btn; open = null; b?.focus(); }} />
{/if}
