<script lang="ts">
  // Auto accept, Auto pick und Auto ban: nur in eigenen Builds (PERSONAL), siehe docs/riot.md
  import { S } from './store.svelte';

  type K = 'accept' | 'autoPick' | 'autoBan';
  const flip = (k: K) => (S.opt[k] = !S.opt[k]);
  /** Alle Champions nach Namen */
  const champs = $derived(S.dd ? Object.entries(S.dd.champs).map(([id, c]) => [+id, c[1]] as [number, string]).sort((a, b) => a[1].localeCompare(b[1])) : []);
  const setList = (k: 'picks' | 'bans', i: number, v: number) => { const L = [...S.opt[k]]; L[i] = v; S.opt[k] = L; };
</script>

<div class="opt"><div><b id="o-accept">Auto accept</b></div><button class="sw" role="switch" aria-checked={S.opt.accept} aria-labelledby="o-accept" onclick={() => flip('accept')}></button></div>
{#each [{ k: 'autoPick', L: 'picks', t: 'Auto pick', s: 'Picks the first free champion in this order' }, { k: 'autoBan', L: 'bans', t: 'Auto ban', s: 'Bans the first one your team is not playing' }] as const as o (o.k)}
  <div class="opt"><div><b id="o-{o.k}">{o.t}</b><span class="sub">{o.s}</span></div><button class="sw" role="switch" aria-checked={S.opt[o.k]} aria-labelledby="o-{o.k}" onclick={() => flip(o.k)}></button></div>
  {#if S.opt[o.k]}
    <div class="row wrap" style="gap:8px;padding:0 0 12px">
      {#each [0, 1, 2] as i (i)}
        <label class="sr" for="{o.L}{i}">{o.t} {i + 1}</label>
        <select class="sel" id="{o.L}{i}" value={String(S.opt[o.L][i] ?? 0)} onchange={(e) => setList(o.L, i, +e.currentTarget.value)}>
          <option value="0">{i + 1}. choice</option>
          {#each champs as [id, n] (id)}<option value={String(id)}>{n}</option>{/each}
        </select>
      {/each}
    </div>
  {/if}
{/each}
