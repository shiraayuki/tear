// Eigene Accounts: laden, wechseln, hinzufügen, entfernen. Dialoge laufen über D.
import { listen } from '@tauri-apps/api/event';
import { S, accOf, go } from './store.svelte';
import { api, errText, type Account, type RcState } from './api';
import { toast } from './ui';

export type Dlg =
  | { k: 'switch'; to: Account; step: number }
  | { k: 'leave'; to: Account; ingame: boolean }
  /** Läuft noch ein anderes Spiel: erst fragen. go startet danach den Wechsel oder das neue Spiel */
  | { k: 'close'; game: string; go: () => void }
  | { k: 'wait'; relog?: Account; hint?: string }
  | { k: 'found'; st: RcState }
  | { k: 'remove'; a: Account; n: number }
  | { k: 'copy' };

export const D = $state<{ d: Dlg | null }>({ d: null });

let poll: ReturnType<typeof setInterval> | null = null;
const stopPoll = () => { if (poll) clearInterval(poll); poll = null; };

export const rid = (a: { name: string; tag: string }) => `${a.name} #${a.tag}`;

/** Gerade entfernte Accounts, bis „Undo“ abgelaufen ist */
const hidden = new Set<string>();

export async function loadAccounts() {
  const L = await api.accounts().catch(() => null);
  if (!L) return;
  S.accounts = L.filter((a) => !hidden.has(a.puuid));
  if (!S.look || !accOf(S.look)) S.look = (S.me && accOf(S.me.puuid)?.puuid) || S.accounts[0]?.puuid || '';
  api.trayUpdate(S.opt.tray).catch(() => {});
}

export const GAMES: [string, string][] = [['lol', 'LoL'], ['tft', 'TFT'], ['val', 'VALORANT']];
const gameName = (g: string) => ({ lol: 'League of Legends', tft: 'Teamfight Tactics', val: 'VALORANT' } as Record<string, string>)[g] ?? g;

export async function loadGames() {
  const g = await api.games().catch(() => null);
  if (g) S.games = g;
}

/** League im Draft oder Spiel, TFT und VALORANT immer: nicht ohne Rückfrage schließen */
function blocking(except = '') {
  if (except !== 'lol' && ['ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(S.game.phase)) return 'lol';
  return S.games.run.find((g) => g !== except && g !== 'lol');
}

/** Spiel starten. Ein anderes laufendes wird geschlossen. */
export async function startGame(g: string, force = false) {
  await loadGames();
  if (S.games.run.includes(g)) { S.opt.game = g; return; }
  const b = blocking(g);
  if (b && !force) return void (D.d = { k: 'close', game: gameName(b), go: () => startGame(g, true) });
  S.opt.game = g;
  if (g === 'lol') S.game = { phase: 'Starting' };
  const ok = await api.clientStart(g).catch(() => false);
  toast(ok ? `Starting ${gameName(g)}` : `Could not start ${gameName(g)}`);
  setTimeout(loadGames, 3000);
}

export const isActive = (a: Account) => !!S.me?.live && S.me.puuid === a.puuid;

listen<number>('switch-step', (e) => { if (D.d?.k === 'switch') D.d.step = e.payload; });
listen('accounts-changed', () => loadAccounts());
listen<string>('tray-switch', (e) => switchTo(e.payload));

/** Wechsel über die gespeicherte Anmeldung. Im Draft oder Spiel erst nachfragen. */
export async function switchTo(puuid: string, force = false) {
  const a = accOf(puuid);
  if (!a || isActive(a) || D.d?.k === 'switch') return;
  if (a.expired || !a.login) return relogin(a);
  const ph = S.game.phase;
  if (!force && (ph === 'ChampSelect' || ph === 'InProgress' || ph === 'GameStart' || ph === 'Reconnect'))
    return void (D.d = { k: 'leave', to: a, ingame: ph !== 'ChampSelect' });
  if (!force && await askClose(() => switchTo(puuid, true))) return;
  stopPoll();
  D.d = { k: 'switch', to: a, step: 0 };
  try {
    await api.switchTo(puuid, S.opt.game);
    D.d = null;
    // Sofort als aktiv zeigen, nicht erst bei der nächsten Abfrage
    S.me = { puuid: a.puuid, platform: a.platform, name: a.name, tag: a.tag, live: true };
    toast(`${rid(a)} is active`);
    S.look = puuid;
  } catch (e) {
    D.d = null;
    // Sitzung ungültig, etwa nach dem Abmelden im Riot Client: gleich neu einloggen lassen
    if (String(e) === 'expired') { a.expired = true; loadAccounts(); return relogin(a, true); }
    toast(errText(e));
  }
  loadAccounts();
}


export function closeDlg() {
  stopPoll();
  D.d = null;
}

function waitLogin(relog?: Account) {
  D.d = { k: 'wait', relog };
  stopPoll();
  poll = setInterval(async () => {
    const st = await api.rcState().catch(() => null);
    if (!st?.puuid || D.d?.k !== 'wait') return;
    if (relog && st.puuid !== relog.puuid) { D.d.hint = `Logged in as ${st.name}. Log out and log in as ${relog.name}.`; return; }
    if (!relog && st.saved) { D.d.hint = 'This account is already saved. Log in with another one.'; return; }
    if (!st.persist) { D.d.hint = 'Tick “Stay signed in”, log out and log in again'; return; }
    stopPoll();
    if (relog) return saveLogin(true);
    D.d = { k: 'found', st };
  }, 1500);
}

/** Riot Client neu mit Login-Fenster starten. Der Dialog steht sofort da, das dauert ein paar Sekunden. */
function begin(relog?: Account) {
  stopPoll();
  D.d = { k: 'wait', relog };
  return api.addBegin(S.opt.game);
}

/** true, wenn erst gefragt werden muss, weil noch ein Spiel läuft */
async function askClose(go: () => void) {
  await loadGames();
  const b = blocking();
  if (b) D.d = { k: 'close', game: gameName(b), go };
  return !!b;
}

export async function addAccount(force = false) {
  const st = await api.rcState().catch(() => null);
  // Ein eingeloggter, noch nicht gespeicherter Account mit „Stay signed in“ kann direkt gespeichert werden
  if (st?.puuid && !st.saved && st.persist) return void (D.d = { k: 'found', st });
  if (!force && await askClose(() => addAccount(true))) return;
  try { await begin(); } catch (e) { D.d = null; return toast(errText(e)); }
  if (D.d?.k === 'wait') waitLogin();
}

export async function relogin(a: Account, force = false) {
  if (!force && await askClose(() => relogin(a, true))) return;
  try { await begin(a); } catch (e) { D.d = null; return toast(errText(e)); }
  if (D.d?.k === 'wait') waitLogin(a);
}

export async function saveLogin(relog = false) {
  try {
    const st = await api.addSave();
    const first = !S.accounts.length;
    D.d = null;
    await loadAccounts();
    if (st.puuid) S.look = st.puuid;
    toast(relog ? `${rid(st as any)} is logged in again` : `${rid(st as any)} saved`);
    if (first) go('accounts');
  } catch (e) {
    toast(errText(e));
  }
}

/* ---------- Entfernen mit „Undo“ ---------- */
export function removeAccount(a: Account) {
  D.d = null;
  hidden.add(a.puuid);
  S.accounts = S.accounts.filter((x) => x.puuid !== a.puuid);
  if (S.look === a.puuid) S.look = S.accounts[0]?.puuid ?? '';
  const t = setTimeout(() => { api.remove(a.puuid).finally(() => { hidden.delete(a.puuid); api.trayUpdate(S.opt.tray); }); }, 7000);
  toast(`${rid(a)} removed`, 'Undo', () => { clearTimeout(t); hidden.delete(a.puuid); loadAccounts(); });
}

export function move(puuid: string, to: number) {
  const L = [...S.accounts], i = L.findIndex((a) => a.puuid === puuid);
  if (i < 0 || to < 0 || to >= L.length || i === to) return;
  const [x] = L.splice(i, 1);
  L.splice(to, 0, x);
  S.accounts = L;
  api.reorder(L.map((a) => a.puuid)).then(() => api.trayUpdate(S.opt.tray));
}
