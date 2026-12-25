// Updates über GitHub-Releases. Signiert, die App prüft die Signatur.
import { toast } from './ui';

export async function checkUpdate(manual: boolean) {
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const u = await check();
    if (!u) { if (manual) toast('Tear is up to date'); return false; }
    if (manual) toast(`Downloading ${u.version}`);
    await u.downloadAndInstall();
    toast(`Tear ${u.version} is ready`, 'Restart', async () => { (await import('@tauri-apps/plugin-process')).relaunch(); });
    return true;
  } catch {
    if (manual) toast('Could not check for updates');
    return false;
  }
}
