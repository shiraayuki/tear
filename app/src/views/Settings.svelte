<script lang="ts">
  import { onMount } from 'svelte';
  import { getVersion } from '@tauri-apps/api/app';
  import { S, PERSONAL } from '../lib/store.svelte';
  import AutoOpts from '../lib/AutoOpts.svelte';
  import { api, type Phone } from '../lib/api';
  import { checkUpdate } from '../lib/update';
  import { toast } from '../lib/ui';

  let version = $state('');
  let auto = $state(false);
  let path = $state<string | null>(null);
  let checking = $state(false);
  let phone = $state<Phone>({ on: false });
  async function setPhone(on: boolean, fresh = false) {
    try { phone = await api.phoneSet(on, fresh); if (fresh) toast('New code. Old ones stopped working'); } catch { toast('Could not start phone control'); }
  }

  onMount(async () => {
    api.phone().then((p) => { if (p) phone = p; }).catch(() => {});
    version = await getVersion();
    path = await api.clientPath().catch(() => null);
    auto = await import('@tauri-apps/plugin-autostart').then((a) => a.isEnabled()).catch(() => false);
  });

  async function setAuto() {
    const a = await import('@tauri-apps/plugin-autostart');
    try { if (auto) await a.disable(); else await a.enable(); auto = await a.isEnabled(); } catch { toast('Could not change autostart'); }
  }
  type Sw = 'wall' | 'motion' | 'tray' | 'notify' | 'update' | 'login';
  function set(k: Sw) {
    S.opt[k] = !S.opt[k];
    if (k === 'tray') api.trayUpdate(S.opt.tray);
  }
  async function check() { checking = true; await checkUpdate(true); checking = false; }
  async function find() { path = await api.clientPath().catch(() => null); toast(path ? 'Riot Client found' : 'Riot Client not found'); }

  const app: [Sw, string][] = [['tray', 'Keep running in the tray'], ['notify', 'Notify after a game'], ['update', 'Automatic updates']];
  const look: [Sw, string][] = [['wall', 'Champion wallpaper'], ['motion', 'Reduce motion']];
</script>

{#snippet sw(k: Sw, t: string)}
  <div class="opt"><div><b id="o-{k}">{t}</b></div><button class="sw" role="switch" aria-checked={S.opt[k]} aria-labelledby="o-{k}" onclick={() => set(k)}></button></div>
{/snippet}

<div class="page"><h1 class="sr">Settings</h1>
  <div class="st">
    <div class="grid">
      <section class="card" aria-label="App"><h2>App</h2>
        <div class="opt"><div><b id="o-autostart">Start with Windows</b></div><button class="sw" role="switch" aria-checked={auto} aria-labelledby="o-autostart" onclick={setAuto}></button></div>
        {#each app as [k, t] (k)}{@render sw(k, t)}{/each}
        <div class="opt"><div><b>Version {version}</b></div><button class="btn sm" disabled={checking} onclick={check}>{#if checking}<span class="spin"></span>{/if}Check now</button></div>
      </section>
      <section class="card" aria-label="Game"><h2>Game</h2>
        <div class="opt"><div style="min-width:0"><b>Riot Client</b><small class="cut" style="display:block">{path ?? 'Not found'}</small></div><button class="btn sm" onclick={find}>Find again</button></div>
      </section>
      <section class="card" aria-label="Phone"><h2>Phone</h2>
        <div class="opt"><div><b id="o-phone">Phone control</b></div><button class="sw" role="switch" aria-checked={phone.on} aria-labelledby="o-phone" onclick={() => setPhone(!phone.on)}></button></div>
        {#if phone.on}<div class="opt phq">{#if phone.qr}<div class="qr" role="img" aria-label="QR code for your phone">{@html phone.qr}</div>{/if}<div><b>{phone.host ? 'Scan with your phone' : 'No network'}</b><small>{phone.host ? 'Same Wi-Fi as this PC' : 'Connect this PC to your Wi-Fi'}</small>{#if phone.host}<button class="btn sm" onclick={() => setPhone(true, true)}>New code</button>{:else}<button class="btn sm" onclick={() => api.phone().then((p) => (phone = p))}>Try again</button>{/if}</div></div>{/if}
      </section>
    </div>
    <div class="grid">
      {#if PERSONAL}<section class="card" aria-label="Champion select"><h2>Champion select</h2><AutoOpts /></section>{/if}
      <section class="card" aria-label="Look"><h2>Look</h2>{#each look as [k, t] (k)}{@render sw(k, t)}{/each}</section>
    </div>
    <p class="legal">Tear isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.</p>
  </div>
</div>
