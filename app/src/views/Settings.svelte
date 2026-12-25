<script lang="ts">
  import { S } from '../lib/store.svelte';
  const opts: [keyof typeof S.opt, string][] = [['wall', 'Champion wallpaper'], ['solid', 'Reduce transparency']];
</script>

<div class="page st"><h1 class="sr">Settings</h1>
  <section class="panel"><h2>App</h2><div class="opt"><div><b>Version 0.1.0</b></div></div></section>
  <section class="panel"><h2>Look</h2>
    {#each opts as [k, t] (k)}
      <div class="opt"><div><b id="o-{k}">{t}</b></div><button class="sw" role="switch" aria-checked={S.opt[k]} aria-labelledby="o-{k}" onclick={() => (S.opt[k] = !S.opt[k])}></button></div>
    {/each}
  </section>
  <p class="panel legal">Tear isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.</p>
</div>
