<script lang="ts">
  import { onMount } from 'svelte';
  import { getVersion } from '@tauri-apps/api/app';
  import { S, DEV, PERSONAL, type Opt } from '../lib/store.svelte';
  import { api } from '../lib/api';
  import { checkUpdate } from '../lib/update';
  import { toast } from '../lib/ui';

  let version = $state('');
  let auto = $state(false);
  let path = $state<string | null>(null);
  let checking = $state(false);

  onMount(async () => {
    version = await getVersion();
    path = await api.clientPath().catch(() => null);
    auto = await import('@tauri-apps/plugin-autostart').then((a) => a.isEnabled()).catch(() => false);
  });

  async function setAuto() {
    const a = await import('@tauri-apps/plugin-autostart');
    try { if (auto) await a.disable(); else await a.enable(); auto = await a.isEnabled(); } catch { toast('Could not change autostart'); }
  }
  type Sw = 'wall' | 'solid' | 'tray' | 'notify' | 'update' | 'accept' | 'login' | 'autoPick' | 'autoBan';
  function set(k: Sw) {
    S.opt[k] = !S.opt[k];
    if (k === 'tray') api.trayUpdate(S.opt.tray);
  }
  async function check() { checking = true; await checkUpdate(true); checking = false; }
  async function find() { path = await api.clientPath().catch(() => null); toast(path ? 'Riot Client found' : 'Riot Client not found'); }

  const app: [Sw, string][] = [['tray', 'Keep running in the tray'], ['notify', 'Notify after a game'], ['update', 'Automatic updates']];
  const look: [Sw, string][] = [['wall', 'Champion wallpaper'], ['solid', 'Reduce transparency']];
  /** Alle Champions nach Namen, für Auto pick und Auto ban */
  const champs = $derived(S.dd ? Object.entries(S.dd.champs).map(([id, c]) => [+id, c[1]] as [number, string]).sort((a, b) => a[1].localeCompare(b[1])) : []);
  const setList = (k: 'picks' | 'bans', i: number, v: number) => { const L = [...S.opt[k]]; L[i] = v; S.opt[k] = L; };
</script>

<div class="page st"><h1 class="sr">Settings</h1>
  <section class="panel"><h2>App</h2>
    <div class="opt"><div><b id="o-autostart">Start with Windows</b></div><button class="sw" role="switch" aria-checked={auto} aria-labelledby="o-autostart" onclick={setAuto}></button></div>
    {#each app as [k, t] (k)}
      <div class="opt"><div><b id="o-{k}">{t}</b></div><button class="sw" role="switch" aria-checked={S.opt[k]} aria-labelledby="o-{k}" onclick={() => set(k)}></button></div>
    {/each}
    <div class="opt"><div><b>Version {version}</b></div><button class="btn sm" disabled={checking} onclick={check}>{#if checking}<span class="spin"></span>{/if}Check now</button></div>
  </section>
  <div class="page">
    <section class="panel"><h2>Game</h2>
      {#if PERSONAL}<div class="opt"><div><b id="o-accept">Auto accept</b></div><button class="sw" role="switch" aria-checked={S.opt.accept} aria-labelledby="o-accept" onclick={() => set('accept')}></button></div>{/if}
      {#if PERSONAL}
        {#each [{ k: 'autoPick', L: 'picks', t: 'Auto pick', s: 'Picks the first free champion in this order' }, { k: 'autoBan', L: 'bans', t: 'Auto ban', s: 'Bans the first one your team is not playing' }] as const as o (o.k)}
          <div class="opt"><div><b id="o-{o.k}">{o.t}</b><span class="sub">{o.s}</span></div><button class="sw" role="switch" aria-checked={S.opt[o.k]} aria-labelledby="o-{o.k}" onclick={() => set(o.k)}></button></div>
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
      {/if}
      <div class="opt"><div><b>Riot Client</b><span class="sub">{path ?? 'Not found'}</span></div><button class="btn sm" onclick={find}>Find again</button></div>
    </section>
    <section class="panel"><h2>Look</h2>
      {#each look as [k, t] (k)}
        <div class="opt"><div><b id="o-{k}">{t}</b></div><button class="sw" role="switch" aria-checked={S.opt[k]} aria-labelledby="o-{k}" onclick={() => set(k)}></button></div>
      {/each}
    </section>
  </div>
  <p class="panel legal">Tear isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.</p>
</div>
