<script lang="ts">
  // Champion-Suche mit Icons, für Auto pick und Auto ban
  import { S } from './store.svelte';
  import { ch } from './parts';
  import { ic } from './icons';

  let { x, y, top: aTop, cur, label, onpick, onclose }: { x: number; y: number; top: number; cur: number; label: string; onpick: (id: number) => void; onclose: () => void } = $props();
  let q = $state('');
  let input = $state<HTMLInputElement>();
  $effect(() => input?.focus());

  const all = $derived(S.dd ? Object.entries(S.dd.champs).map(([id, c]) => ({ id: +id, n: c[1] })).sort((a, b) => a.n.localeCompare(b.n)) : []);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const list = $derived(q ? all.filter((c) => norm(c.n).includes(norm(q))) : all);
  // Im Fenster halten
  const W = 384, H = 400;
  const left = $derived(Math.max(8, Math.min(x, innerWidth - W - 8)));
  const top = $derived(y + H <= innerHeight - 8 ? y : Math.max(8, aTop - H - 8));

  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); onclose(); }
    if (e.key === 'Enter' && e.target === input && list[0]) { e.preventDefault(); onpick(list[0].id); }
  }
</script>

<svelte:window onclick={(e) => { if (!(e.target as Element).closest('.cpk,[data-cpk]')) onclose(); }} onresize={onclose} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="pop cpk" role="dialog" aria-label={label} tabindex="-1" style="left:{left}px;top:{top}px;width:{W}px" onkeydown={key}>
  <div class="cpq">{@html ic('search')}<input bind:this={input} bind:value={q} placeholder="Search champions" aria-label="Search champions" autocomplete="off" spellcheck="false" /></div>
  <div class="cpg" role="listbox" aria-label="Champions">
    {#if cur}<button class="cpc" role="option" aria-selected="false" onclick={() => onpick(0)}><span class="cpx">{@html ic('x')}</span><span>None</span></button>{/if}
    {#each list as c (c.id)}
      <button class="cpc" role="option" aria-selected={c.id === cur} onclick={() => onpick(c.id)}>{@html ch(c.id, 48)}<span>{c.n}</span></button>
    {:else}<p class="muted" style="grid-column:1/-1;padding:12px">No champion found</p>{/each}
  </div>
</div>
