// Updates über GitHub-Releases. Signiert, die App prüft die Signatur.
// Laden im Hintergrund, installieren erst auf Klick: Windows beendet Tear beim Installieren sofort
// und startet es danach neu. Das darf nicht mitten in der Champion-Auswahl passieren.
import type { Update } from '@tauri-apps/plugin-updater';
import { S } from './store.svelte';
import { toast } from './ui';

let ready: Update | null = null, busy = false;

export async function checkUpdate(manual: boolean) {
  if (busy) return;
  busy = true;
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const u = await check();
    if (!u) { if (manual) toast('Tear is up to date'); return; }
    if (ready?.version !== u.version) {
      if (manual) toast(`Downloading Tear ${u.version}`);
      await u.download();
      ready = u;
      S.update = u.version;
    }
    toast(`Tear ${u.version} is ready`, 'Restart', installUpdate);
  } catch {
    if (manual) toast('Could not check for updates');
  } finally { busy = false; }
}

export async function installUpdate() {
  try { await ready?.install(); } catch { toast('Could not install the update'); }
}
