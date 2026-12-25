<script lang="ts">
  let { opts, cur, label, pick }: { opts: [string, string][]; cur: string; label: string; pick: (v: string) => void } = $props();
</script>

<div class="seg" role="group" aria-label={label}>
  {#each opts as [v, t] (v)}
    <button aria-pressed={v === cur} onclick={() => pick(v)}>{#if v === cur}<span class="th"></span>{/if}<span>{t}</span></button>
  {/each}
</div>
