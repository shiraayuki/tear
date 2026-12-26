<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { listen } from '@tauri-apps/api/event';
  import { S, NAV, route, go, saveOpt, navOf, accOf, DEV, PERSONAL } from './lib/store.svelte';
  import { api } from './lib/api';
  import { D, loadAccounts, switchTo, addAccount, isActive } from './lib/acc.svelte';
  import { checkUpdate } from './lib/update';
  import { toast } from './lib/ui';
  import { sg } from './lib/fmt';
  import Dlg from './views/Dlg.svelte';
  import { ic } from './lib/icons';
  import { stack, ticon, av, rank, champName, champKey } from './lib/parts';
  import { initTips, lens, wall, hideTip, reduced } from './lib/ui';
  import Accounts from './views/Accounts.svelte';
  import Game from './views/Game.svelte';
  import Profile from './views/Profile.svelte';
  import Settings from './views/Settings.svelte';
  import Search from './views/Search.svelte';
  import Palette from './views/Palette.svelte';

  const win = getCurrentWindow();
  let main: HTMLElement;
  let bar: HTMLElement;
  let nav: HTMLElement;
  let scrolled = $state(false);

  const titles: Record<string, string> = Object.fromEntries(NAV);

  // Ansicht wechselt: oben anfangen, kurze Einblendung wie im Mockup
  let lastKey = '';
  $effect(() => {
    const key = S.view + '/' + S.sub;
    document.title = `${titles[navOf()]} – Tear`;
    if (key !== lastKey && main) {
      lastKey = key;
      main.scrollTop = 0;
      main.classList.remove('enter');
      void main.offsetWidth;
      main.classList.add('enter');
      hideTip();
    }
  });

  // Auswahl in der Seitenleiste gleitet zur neuen Position
  let thY: number | null = null;
  $effect(() => {
    navOf();
    tick().then(() => {
      const t = nav?.querySelector('.th') as HTMLElement | null;
      const y = (t?.parentElement as HTMLElement | null)?.offsetTop ?? null;
      if (t && y != null && thY != null && thY !== y && !reduced())
        t.animate([{ transform: `translateY(${thY - y}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,1.25,.45,1)' });
      thY = y;
    });
  });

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
    document.documentElement.classList.toggle('solid', S.opt.solid);
    wall(S.opt.wall && !S.opt.solid ? S.wall ?? '' : '');
    saveOpt();
    tick().then(() => { lens(bar, 'bar'); lens(nav, 'nav'); });
  });

  function keys(e: KeyboardEvent) {
    const el = document.activeElement as HTMLElement;
    const typing = el?.matches('input,select,textarea');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); S.palette = !S.palette; return; }
    if (typing || S.palette || e.ctrlKey || e.altKey || e.metaKey) return;
    if (/^[1-5]$/.test(e.key)) go(NAV[+e.key - 1][0]);
  }

  // Eigener Account: beim Start und alle 10 s aus dem League-Client
  async function checkMe() {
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
      // Auto pick und Auto ban: Tear wählt nur, wenn deine Aktion gerade dran ist
      if (PERSONAL && g.phase === 'ChampSelect' && (S.opt.autoPick || S.opt.autoBan)) {
        api.csAuto(S.opt.autoPick ? S.opt.picks.filter(Boolean) : [], S.opt.autoBan ? S.opt.bans.filter(Boolean) : [])
          .then((r) => { if (r) toast(`${r.kind === 'ban' ? 'Banned' : 'Picked'} ${champName(r.champ)}`); }).catch(() => {});
      }
    }
    gameT = setTimeout(pollGame, BUSY.includes(S.game.phase) || S.view === 'game' ? 1000 : 4000);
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
  let quick = $state(false);
  let qBtn = $state<HTMLElement>();
  const qPos = $derived(quick && qBtn ? qBtn.getBoundingClientRect() : null);
  const meAcc = $derived(S.me ? accOf(S.me.puuid) : undefined);
  $effect(() => { if (quick) tick().then(() => (document.querySelector('#pop [aria-checked=true], #pop button') as HTMLElement | null)?.focus()); });
  $effect(() => {
    const m = S.me;
    if (!m) { S.meIcon = 0; S.meRank = ''; return; }
    api.cached(m.puuid).then((p) => {
      if (S.me?.puuid !== m.puuid || !p) return;
      S.meIcon = p.icon;
      const r = rank(p.ranks.find((x) => x.q === 'solo'));
      S.meRank = r.none ? r.t : `${r.t}, ${r.lp} LP`;
    });
  });

  onMount(() => {
    initTips();
    checkMe();
    loadAccounts().then(() => {
      // Auto login nur in der Entwicklung, bis Riot zustimmt: Riot Client mit dem letzten Account starten
      if (PERSONAL && S.opt.login && S.accounts.length) api.game().then((g) => { if (g.phase === 'Closed') api.clientStart(); });
    });
    pollGame();
    const meT = setInterval(checkMe, 10_000);
    const un = listen<string>('settings-copied', (e) => { const a = accOf(e.payload); if (a) toast(`Settings copied to ${a.name}`); });
    if (S.opt.update) setTimeout(() => checkUpdate(false), 8000);
    route();
    addEventListener('hashchange', route);
    // Splash wie im Mockup, aber nur bis zum ersten Bild
    const sp = document.getElementById('splash');
    if (sp) sp.innerHTML = ticon(64) + stack(0, { n: 16, h: 9 });
    api.platforms().then((p) => { S.platforms = p; });
    // Statische Daten: sofort aus der Datenbank, dann einmal täglich nachsehen
    api.staticData(false).then((d) => { if (d) S.dd = d; }).finally(() => {
      api.staticData(true).then((d) => { if (d && d.version !== S.dd?.version) S.dd = d; });
    });
    document.fonts.ready.then(() => requestAnimationFrame(() => {
      sp?.classList.add('off');
      setTimeout(() => sp?.remove(), 250);
      api.ready().then((ms) => console.info('ready after', ms, 'ms'));
    }));
    return () => { clearInterval(meT); clearTimeout(gameT); un.then((f) => f()); };
  });
</script>

<svelte:window onkeydown={keys} />

<div id="app">
  <header id="bar" class="lens" bind:this={bar} data-tauri-drag-region>
    {#if S.me}
      <div data-tauri-drag-region><button class="acsw" bind:this={qBtn} aria-haspopup="menu" aria-expanded={quick} aria-label="Active account {S.me.name} #{S.me.tag}{S.meRank ? ', ' + S.meRank : ''}. Switch account" onclick={() => (quick = !quick)}>{@html av(S.meIcon, S.me.name, 26)}<span class="cut" style="min-width:0"><b>{S.me.name}</b><span class="faint">&nbsp;#{S.me.tag}</span>{#if S.meRank}<span class="muted" style="margin-left:10px;font-size:13px">{S.meRank}</span>{/if}</span>{@html ic('down')}</button></div>
    {:else if S.accounts.length}
      <div data-tauri-drag-region><button class="acsw" bind:this={qBtn} aria-haspopup="menu" aria-expanded={quick} onclick={() => (quick = !quick)}><b style="padding-left:8px">Tear</b>{@html ic('down')}</button></div>
    {:else}
      <span class="disp ttl" data-tauri-drag-region>Tear</span>
    {/if}
    <div class="rt" data-tauri-drag-region>
      {#if S.accounts.length && S.game.phase === 'Closed'}<button class="chip" onclick={() => { api.clientStart(); S.game = { phase: 'Starting' }; }}>{@html ic('power')}Start client</button>
      {:else if S.game.phase === 'Starting'}<span class="chip" role="status"><span class="spin"></span>Client is starting</span>{/if}
      <button class="ib sbtn" aria-label="Search" data-tip="Ctrl K" onclick={() => (S.palette = true)}>{@html ic('search')}</button>
      <div class="wc" role="group" aria-label="Window">
        <button aria-label="Minimize" onclick={() => win.minimize()}><svg viewBox="0 0 12 12"><path d="M2 6h8" /></svg></button>
        <button aria-label="Maximize" onclick={() => win.toggleMaximize()}><svg viewBox="0 0 12 12"><rect x="2" y="2" width="8" height="8" rx="2.2" /></svg></button>
        <button class="close" aria-label="Close" onclick={() => win.close()}><svg viewBox="0 0 12 12"><path d="m2.5 2.5 7 7M9.5 2.5l-7 7" /></svg></button>
      </div>
    </div>
  </header>
  <nav id="nav" class="lens" aria-label="Main navigation" bind:this={nav}>
    {#each NAV as [v, t], i (v)}
      <a href="#{v}" aria-current={navOf() === v ? 'page' : undefined} data-tip="Key {i + 1}">
        {#if navOf() === v}<span class="th"></span>{/if}{@html ic(v)}<span>{t}</span>
      </a>
    {/each}
  </nav>
  <div id="edge" class={{ on: scrolled }}></div>
  <main id="main" tabindex="-1" bind:this={main} onscroll={() => (scrolled = main.scrollTop > 6)}>
    {#if S.view === 'accounts'}<Accounts />
    {:else if S.view === 'game'}<Game />
    {:else if S.view === 'profile'}<Profile />
    {:else if S.view === 'search'}<Search />
    {:else}<Settings />{/if}
  </main>
</div>
{#if S.palette}<Palette />{/if}
<Dlg />
{#if quick && qPos}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div class="pop" id="pop" role="menu" tabindex="-1" style="left:{qPos.left}px;top:{qPos.bottom + 6}px;width:300px" onkeydown={(e) => {
    const L = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button')], i = L.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length]?.focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); quick = false; qBtn?.focus(); }
  }}>
    {#each S.accounts as a (a.puuid)}
      {@const r = rank(a.ranks.find((x) => x.q === 'solo'))}
      <button class="mi" role="menuitemradio" aria-checked={isActive(a)} onclick={() => { quick = false; switchTo(a.puuid); }}>{@html av(a.icon, a.name, 30)}<span style="min-width:0">{a.name}<span class="faint">&nbsp;#{a.tag}</span><small>{a.expired || !a.login ? 'Login expired' : r.none ? 'Unranked' : `${r.t}, ${r.lp} LP`}</small></span>{#if isActive(a)}<span class="chk">{@html ic('check')}</span>{/if}</button>
    {/each}
    {#if S.accounts.length}<hr>{/if}
    <button class="mi" role="menuitem" onclick={() => { quick = false; addAccount(); }}>{@html ic('plus')}<span>Add account</span></button>
    {#if S.me}<button class="mi" role="menuitem" onclick={() => { quick = false; go('profile'); }}>{@html ic('profile')}<span>Profile</span></button>{/if}
    <button class="mi" role="menuitem" onclick={() => { quick = false; go('accounts'); }}>{@html ic('accounts')}<span>Manage accounts</span></button>
  </div>
{/if}
<svelte:document onclick={(e) => { if (quick && !(e.target as Element).closest('#pop,.acsw')) quick = false; }} onkeydown={(e) => { if (e.key === 'Escape' && quick) { quick = false; qBtn?.focus(); } }} />
