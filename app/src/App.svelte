<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { listen } from '@tauri-apps/api/event';
  import { S, NAV, route, go, saveOpt, navOf, accOf, off, DEV, PERSONAL } from './lib/store.svelte';
  import { api, type GameState } from './lib/api';
  import { autoRunes } from './lib/runes';
  import { D, GAMES, loadAccounts, loadGames, startGame, switchTo, addAccount, isActive } from './lib/acc.svelte';
  import Seg from './lib/Seg.svelte';
  import { checkUpdate, installUpdate } from './lib/update';
  import { toast } from './lib/ui';
  import { sg } from './lib/fmt';
  import Dlg from './views/Dlg.svelte';
  import { ic } from './lib/icons';
  import { av, rank, champName, champKey, LOGO, ROLE_OF } from './lib/parts';
  import { initTips, wall, hideTip, reduced } from './lib/ui';
  import Accounts from './views/Accounts.svelte';
  import Game from './views/Game.svelte';
  import Profile from './views/Profile.svelte';
  import Settings from './views/Settings.svelte';
  import Search from './views/Search.svelte';
  import Palette from './views/Palette.svelte';

  const win = getCurrentWindow();
  let main: HTMLElement;
  let view: HTMLElement;
  let nav = $state<HTMLElement>();
  let scrolled = $state(false);

  const titles: Record<string, string> = Object.fromEntries(NAV);

  // Ansicht wechselt: oben anfangen, kurze Einblendung wie im Mockup
  let lastKey = '';
  $effect(() => {
    const key = S.view + '/' + S.sub;
    document.title = `${titles[navOf()]} – Tear`;
    if (key !== lastKey && main) {
      lastKey = key;
      view.scrollTop = 0;
      main.classList.remove('in');
      void main.offsetWidth;
      if (!S.opt.motion) main.classList.add('in');
      hideTip();
    }
  });

  // Auswahl in der Seitenleiste gleitet zur neuen Position
  let pillY = $state(-1);
  $effect(() => {
    navOf(); open;
    tick().then(() => { const b = nav?.querySelector('.ni[aria-current=page]') as HTMLElement | null; pillY = b ? b.offsetTop : -1; });
  });
  // Seitenleiste: zu, klappt beim Draufzeigen auf und legt sich über die Seite, ohne sie zu verschieben
  let hover = $state(false), focusIn = $state(false), quick = $state(false);
  let hoverT: ReturnType<typeof setTimeout>;
  const open = $derived(hover || focusIn || quick);
  function sideEnter() { clearTimeout(hoverT); hoverT = setTimeout(() => (hover = true), 60); }
  function sideLeave() { clearTimeout(hoverT); hoverT = setTimeout(() => (hover = false), 120); }

  // Hintergrund: dein meistgespielter Champion, auch ohne vorher Profile zu öffnen.
  // Profile und Search setzen ihren eigenen.
  let myTop = $state<number | null>(null);
  $effect(() => {
    const m = S.me;
    if (!m) { myTop = null; return; }
    untrack(async () => {
      let p = await api.cached(m.puuid).catch(() => null);
      if (!p?.mastery?.length) p = await api.refresh(m.puuid, m.platform, false).catch(() => null);
      if (S.me?.puuid === m.puuid) myTop = p?.mastery?.[0]?.[0] ?? null;
    });
  });
  $effect(() => {
    const v = S.view, t = myTop;
    S.dd;
    if (v !== 'profile' && v !== 'search') untrack(() => (S.wall = t ? champKey(t) : null));
  });

  $effect(() => {
    document.documentElement.classList.toggle('rm', S.opt.motion);
    wall(S.opt.wall ? S.wall ?? '' : '');
    saveOpt();
  });

  function keys(e: KeyboardEvent) {
    const el = document.activeElement as HTMLElement;
    const typing = el?.matches('input,select,textarea');
    if (D.d) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (S.caps.riot) S.palette = !S.palette; return; }
    if (typing || S.palette || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('.found')) return;
    if (/^[1-5]$/.test(e.key) && !off(NAV[+e.key - 1][0])) go(NAV[+e.key - 1][0]);
  }

  // Eigener Account: beim Start und alle 10 s aus dem League-Client
  async function checkMe() {
    loadGames();
    const m = await api.me().catch(() => null);
    if (m?.puuid !== S.me?.puuid || m?.live !== S.me?.live) { S.me = m; loadAccounts(); }
  }

  /* ---------- Spielzustand: oft, solange etwas passiert, sonst selten ---------- */
  const BUSY = ['Matchmaking', 'ReadyCheck', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect', 'Starting'];
  const INGAME = ['GameStart', 'InProgress', 'Reconnect'];
  let gameT: ReturnType<typeof setTimeout>;
  let accepted = '';
  async function pollGame() {
    clearTimeout(gameT);
    const g = await api.game().catch(() => null);
    if (g) {
      const was = S.game.phase;
      S.game = g;
      if (was !== g.phase) onPhase(was, g.phase);
      // Auto accept nur in eigenen Builds, bis Riot zustimmt
      if (PERSONAL && S.opt.accept && g.phase === 'ReadyCheck' && g.rc !== 'Accepted' && accepted !== String(g.inq)) { accepted = String(g.inq); api.accept(); }
      if (g.phase !== 'ChampSelect') { S.runesFor = runesTried = 0; offSaid = false; }
      else if (PERSONAL) {
        // Auto pick und Auto ban: Tear wählt nur, wenn deine Aktion gerade dran ist. Warten, damit sich zwei Durchläufe nicht überholen
        if (S.opt.autoPick || S.opt.autoBan) {
          const r = await api.csAuto(S.opt.autoPick ? S.opt.picks.filter(Boolean) : [], S.opt.autoBan ? S.opt.bans.filter(Boolean) : [], S.opt.last, S.opt.pos[0]).catch(() => null);
          if (r?.kind === 'off') { if (!offSaid) { offSaid = true; toast(`Auto pick is off: you got ${ROLE_OF[r.pos.toUpperCase()] ?? r.pos}`); } }
          else if (r) toast(`${r.kind === 'ban' ? 'Banned' : 'Picked'} ${champName(r.champ)}`);
        }
        checkRunes(g);
      }
    }
    gameT = setTimeout(pollGame, BUSY.includes(S.game.phase) || S.view === 'game' ? (S.game.phase === 'ChampSelect' && (S.opt.autoPick || S.opt.autoBan) ? 500 : 1000) : 4000);
  }
  /** Auto runes: in den letzten Sekunden vor dem Spielstart, wenn kein Tausch mehr zu erwarten ist */
  let runesTried = 0;
  /** Hinweis „Auto pick is off“ nur einmal je Draft */
  let offSaid = false;
  function checkRunes(g: GameState) {
    const cs = g.cs, me = cs?.my.find((p) => p.cell === cs.me), c = me?.champ ?? 0;
    if (!S.opt.runes || !(S.caps.riot || S.caps.server) || !cs || !c || cs.tphase !== 'FINALIZATION' || cs.left > 5 || S.runesFor === c || runesTried === c) return;
    runesTried = c;
    autoRunes(c, me!.pos.toUpperCase()).then((r) => toast(r ? `Runes imported for ${champName(c)}` : `No runes for ${champName(c)} yet`)).catch(() => toast('Could not import runes'));
  }
  function onPhase(was: string, now: string) {
    if (now === 'None' || now === 'Lobby' || was === 'Closed') checkMe();
    // Nach dem Spiel: LP aufzeichnen und Bescheid geben
    if (INGAME.includes(was) && !INGAME.includes(now)) afterGame();
  }
  async function afterGame() {
    const a = S.me && accOf(S.me.puuid);
    if (!a) return;
    const before = a.solo.at(-1)?.[1];
    for (const wait of [15_000, 30_000, 60_000]) {
      await new Promise((r) => setTimeout(r, wait));
      await api.recordLp(a.puuid, a.platform);
      await loadAccounts();
      const now = accOf(a.puuid)?.solo.at(-1)?.[1];
      if (now != null && now !== before) {
        const d = before == null ? null : now - before;
        if (S.opt.notify && d != null) notify(`${a.name}: ${sg(d)} LP`);
        return;
      }
    }
  }
  async function notify(body: string) {
    const n = await import('@tauri-apps/plugin-notification');
    if (!(await n.isPermissionGranted()) && (await n.requestPermission()) !== 'granted') return;
    n.sendNotification({ title: 'Tear', body });
  }

  /* ---------- Account-Menü in der Titelleiste ---------- */
  let qBtn = $state<HTMLElement>();
  const qPos = $derived(quick && qBtn ? qBtn.getBoundingClientRect() : null);
  /** Spiele zum Wechseln in der Titelleiste, markiert ist das laufende */
  const games = $derived(GAMES.filter(([g]) => S.games.have.includes(g)));
  const playing = $derived(S.games.run.find((g) => g !== 'lol') ?? (S.game.phase !== 'Closed' ? 'lol' : ''));
  const live = $derived(!['Closed', 'Starting'].includes(S.game.phase));
  const busy = $derived(['Matchmaking', 'ReadyCheck', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(S.game.phase));
  const meAcc = $derived(S.me ? accOf(S.me.puuid) : undefined);
  $effect(() => { if (S.palette) quick = false; });
  $effect(() => { if (quick) tick().then(() => (document.querySelector('#pop [aria-checked=true], #pop button') as HTMLElement | null)?.focus()); });
  $effect(() => {
    const m = S.me;
    if (!m) { S.meIcon = 0; S.meRank = ''; return; }
    api.cached(m.puuid).then((p) => {
      if (S.me?.puuid !== m.puuid || !p) return;
      S.meIcon = p.icon;
      const r = rank(p.ranks.find((x) => x.q === 'solo'));
      S.meRank = r.none ? r.t : `${r.t} · ${r.lp} LP`;
    });
  });

  onMount(() => {
    initTips();
    checkMe();
    loadAccounts().then(() => {
      // Auto login nur in der Entwicklung, bis Riot zustimmt: Riot Client mit dem letzten Account starten
      if (PERSONAL && S.opt.login && S.accounts.length) Promise.all([api.game(), api.games()]).then(([g, l]) => { if (g.phase === 'Closed' && !l.run.length) api.clientStart(l.have.includes(S.opt.game) ? S.opt.game : 'lol'); }).catch(() => {});
    });
    pollGame();
    const meT = setInterval(checkMe, 10_000);
    const un = listen<string>('settings-copied', (e) => { const a = accOf(e.payload); if (a) toast(`Settings copied to ${a.name}`); });
    // Nach dem Start und dann alle 3 Stunden, Tear läuft oft tagelang im Tray
    const autoUpdate = () => { if (S.opt.update && !S.update) checkUpdate(false); };
    const upS = setTimeout(autoUpdate, 8000), upT = setInterval(autoUpdate, 3 * 3600_000);
    api.caps().then((c) => { S.caps = c; route(); }).catch(() => {});
    route();
    addEventListener('hashchange', route);
    // Splash wie im Mockup, aber nur bis zum ersten Bild
    const sp = document.getElementById('splash');
    api.platforms().then((p) => { S.platforms = p; });
    // Statische Daten: sofort aus der Datenbank, dann einmal täglich nachsehen
    api.staticData(false).then((d) => { if (d) S.dd = d; }).finally(() => {
      api.staticData(true).then((d) => { if (d && d.version !== S.dd?.version) S.dd = d; });
    });
    document.fonts.ready.then(() => requestAnimationFrame(() => {
      sp?.classList.add('out');
      setTimeout(() => sp?.remove(), 700);
      api.ready().then((ms) => console.info('ready after', ms, 'ms'));
    }));
    return () => { clearInterval(meT); clearTimeout(gameT); clearTimeout(upS); clearInterval(upT); un.then((f) => f()); };
  });
</script>

<svelte:window onkeydown={keys} />

<div id="win" style="--sw:76px">
  <aside id="side" class={{ shut: !open, open }} onmouseenter={sideEnter} onmouseleave={sideLeave} onfocusin={(e) => (focusIn = (e.target as HTMLElement).matches(':focus-visible'))} onfocusout={(e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) focusIn = false; }}>
    <div class="logo">{@html LOGO}<span>Tear</span></div>
    <nav class="nav" aria-label="Main navigation" bind:this={nav}><span class="pill" style="transform:translateY({Math.max(0, pillY)}px);opacity:{pillY < 0 ? 0 : 1}"></span>
      {#each NAV as [v, t], i (v)}
        {#if off(v)}<span class="ni off" aria-disabled="true" data-tip="Coming soon">{@html ic(v)}<span>{t}</span></span>{:else}
        <a class="ni" href="#{v}" aria-current={navOf() === v ? 'page' : undefined} aria-keyshortcuts={String(i + 1)}>{@html ic(v)}<span>{t}</span>{#if v === 'game' && busy}<i class="dot"></i>{/if}</a>{/if}
      {/each}
    </nav>
    <div class="side-foot">
      {#if S.me}
        <button class="acct" bind:this={qBtn} aria-haspopup="menu" aria-expanded={quick} aria-label="Active account {S.me.name} #{S.me.tag}{S.meRank ? ', ' + S.meRank : ''}. Switch account" onclick={() => (quick = !quick)}><span class="avw">{@html av(S.meIcon, S.me.name, 38)}<i class={['st', live && 'on']} data-tip={live ? 'League is running' : 'League is closed'}></i></span><span class="sp"><span class="nm">{S.me.name} <span class="mu2">#{S.me.tag}</span></span><small>{S.meRank || 'Unranked'}</small></span>{@html ic('up')}</button>
      {:else if S.accounts.length}
        <button class="acct" bind:this={qBtn} aria-haspopup="menu" aria-expanded={quick} onclick={() => (quick = !quick)}><span class="avw">{@html av(0, 'T', 38)}<i class="st"></i></span><span class="sp"><span class="nm">Accounts</span><small>League is closed</small></span>{@html ic('up')}</button>
      {:else}
        <button class="acct" onclick={() => addAccount()}><span class="avw" style="width:34px;height:34px;display:grid;place-items:center">{@html ic('plus')}</span><span class="sp"><span class="nm">Add account</span></span></button>
      {/if}
    </div>
  </aside>
  <div id="main"><div id="aura" aria-hidden="true"><i></i><i></i><i></i></div>
    <header id="top" class={{ scrolled }} data-tauri-drag-region>
      {#if S.caps.riot}<button class="sbtn" onclick={() => (S.palette = true)}>{@html ic('search')}<span>Search players, champions, pages</span><kbd>Ctrl</kbd><kbd>K</kbd></button>{/if}
      {#if S.accounts.length && games.length > 1}<Seg opts={games} cur={playing} label="Game" pick={(g) => startGame(g)} />{/if}
      {#if S.accounts.length && games.length < 2 && S.game.phase === 'Closed'}<button class="btn sm" onclick={() => startGame('lol')}>{@html ic('power')}Start client</button>
      {:else if S.game.phase === 'Starting'}<span class="tag" role="status"><span class="spin"></span>Starting</span>{/if}
      {#if S.update}<button class="btn sm pri" onclick={installUpdate}>{@html ic('down')}Update to {S.update}</button>{/if}
      <div class="wc" role="group" aria-label="Window">
        <button aria-label="Minimize" data-tip="Minimize" onclick={() => win.minimize()}><svg viewBox="0 0 16 16"><path d="M3.5 8h9" /></svg></button>
        <button aria-label="Maximize" data-tip="Maximize" onclick={() => win.toggleMaximize()}><svg viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9" rx="2.2" /></svg></button>
        <button class="cl" aria-label="Close" data-tip={S.opt.tray ? 'Close to tray' : 'Close'} onclick={() => win.close()}><svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg></button>
      </div>
    </header>
    <div id="view" bind:this={view} onscroll={() => (scrolled = view.scrollTop > 4)}><div id="wall" aria-hidden="true"></div>
      <main id="page" tabindex="-1" bind:this={main} class={{ lg: S.view === 'profile' || S.view === 'search' }}>
        {#if S.view === 'accounts'}<Accounts />
        {:else if S.view === 'game'}<Game />
        {:else if S.view === 'profile'}<Profile />
        {:else if S.view === 'search'}<Search />
        {:else}<Settings />{/if}
      </main>
    </div>
  </div>
</div>
{#if S.palette}<Palette />{/if}
<Dlg />
{#if quick && qPos}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div class="pop" id="pop" role="menu" tabindex="-1" style="left:{qPos.left}px;bottom:{innerHeight - qPos.top + 8}px;width:{Math.max(280, qPos.width)}px;transform-origin:bottom left" onkeydown={(e) => {
    const L = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button')], i = L.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length]?.focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); quick = false; qBtn?.focus(); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); (e.key === 'Home' ? L[0] : L.at(-1))?.focus(); }
  }}>
    {#each S.accounts as a (a.puuid)}
      {@const r = rank(a.ranks.find((x) => x.q === 'solo'))}
      <button class="mi" role="menuitemradio" aria-checked={isActive(a)} onclick={() => { quick = false; switchTo(a.puuid); }}>{@html av(a.icon, a.name, 30)}<span style="min-width:0">{a.name} <span class="mu2">#{a.tag}</span><small>{a.expired || !a.login ? 'Login expired' : r.none ? 'Unranked' : `${r.t} · ${r.lp} LP`}</small></span>{#if isActive(a)}<span class="chk">{@html ic('check')}</span>{/if}</button>
    {/each}
    {#if S.accounts.length}<hr>{/if}
    <button class="mi" role="menuitem" onclick={() => { quick = false; addAccount(); }}>{@html ic('plus')}<span>Add account</span></button>
    {#if S.me}<button class="mi" role="menuitem" onclick={() => { quick = false; go('profile'); }}>{@html ic('profile')}<span>Profile</span></button>{/if}
    <button class="mi" role="menuitem" onclick={() => { quick = false; go('accounts'); }}>{@html ic('accounts')}<span>Manage accounts</span></button>
  </div>
{/if}
<svelte:document onclick={(e) => { if (quick && !(e.target as Element).closest('#pop,.acct')) quick = false; }} onkeydown={(e) => { if (e.key === 'Escape' && quick && !S.palette && !D.d) { quick = false; qBtn?.focus(); } }} />
