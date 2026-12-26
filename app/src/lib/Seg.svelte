<script lang="ts">
  // Segment mit gleitendem Daumen wie in mockup2
  let { opts, cur, label, pick }: { opts: [string, string][]; cur: string; label: string; pick: (v: string) => void } = $props();
  let box = $state<HTMLElement>();
  let th = $state<{ x: number; w: number } | null>(null);
  $effect(() => {
    cur; opts;
    const b = box?.querySelector('button[aria-pressed=true]') as HTMLElement | null;
    th = b ? { x: b.offsetLeft, w: b.offsetWidth } : null;
  });
</script>

<div class="seg" role="group" aria-label={label} bind:this={box}>
  {#if th}<span class="th" style="width:{th.w}px;transform:translateX({th.x}px)"></span>{/if}
  {#each opts as [v, t] (v)}
    <button aria-pressed={v === cur} onclick={() => pick(v)}>{t}</button>
  {/each}
</div>
