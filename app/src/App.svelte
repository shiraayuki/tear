<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { S, NAV, route, go, saveOpt, navOf } from './lib/store.svelte';
  import { api } from './lib/api';
  import { ic } from './lib/icons';
  import { stack, ticon, av, rank } from './lib/parts';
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
    if (m?.puuid !== S.me?.puuid || m?.live !== S.me?.live) S.me = m;
  }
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
    const meT = setInterval(checkMe, 10_000);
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
    return () => clearInterval(meT);
  });
</script>

<svelte:window onkeydown={keys} />

<div id="app">
  <header id="bar" class="lens" bind:this={bar} data-tauri-drag-region>
    {#if S.me}
      <div data-tauri-drag-region><a class="acsw" href="#profile" aria-label="Your profile, {S.me.name} #{S.me.tag}">{@html av(S.meIcon, S.me.name, 26)}<span class="cut" style="min-width:0"><b>{S.me.name}</b><span class="faint"> #{S.me.tag}</span>{#if S.meRank}<span class="muted" style="margin-left:10px;font-size:13px">{S.meRank}</span>{/if}</span></a></div>
    {:else}
      <span class="disp ttl" data-tauri-drag-region>Tear</span>
    {/if}
    <div class="rt" data-tauri-drag-region>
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
