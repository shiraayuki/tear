<script lang="ts">
  import { untrack } from 'svelte';
  import { S, go, platLabel, remember, recentSearches, type RecentItem } from '../lib/store.svelte';
  import { api, errText, type Profile } from '../lib/api';
  import { ic } from '../lib/icons';
  import { av, ch, champ, champName, champKey, DD } from '../lib/parts';
  import { nf, pct, kr, kpt } from '../lib/fmt';
  import { meOf } from '../lib/stats';
  import MatchRow from './MatchRow.svelte';

  type Item = { g: string; key: string; i: string; t: string; tag?: string; s: string; run: () => void | Promise<void> };

  let q = $state('');
  let input = $state<HTMLInputElement>();
  let box = $state<HTMLElement>();
  let busy = $state('');
  let err = $state('');

  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'\s.]/g, '');

  function openPlayer(platform: string, puuid: string, name: string, tag: string, icon = 0) {
    remember({ k: 'p', platform, puuid, name, tag, icon });
    go(`profile/${platform}/${puuid}`);
  }
  const openChamp = (id: number) => go('search/' + id);

  const fromRecent = (x: RecentItem): Item | null => {
    if (x.k === 'c') {
      const c = champ(x.id);
      return c && { g: 'Recent', key: 'c' + x.id, i: ch(x.id, 32), t: c[1], s: 'Champion', run: () => openChamp(x.id) };
    }
    return { g: 'Recent', key: 'p' + x.puuid, i: av(x.icon, x.name, 32), t: x.name, tag: x.tag, s: platLabel(x.platform), run: () => openPlayer(x.platform, x.puuid, x.name, x.tag, x.icon) };
  };

  /** Bekannte Spieler aus der Datenbank (zuletzt geöffnet), für die Suche ohne #Tag */
  let known = $state<{ platform: string; puuid: string; name: string; tag: string; icon: number }[]>([]);
  api.recent().then((L) => (known = L)).catch(() => {});

  const items = $derived.by(() => {
    const R: Item[] = [];
    const t = q.trim();
    if (!t) {
      const L = recentSearches.map(fromRecent).filter((x): x is Item => !!x);
      // Noch keine eigenen Suchen: die eigenen Accounts anbieten
      return L.length ? L : S.accounts.slice(0, 5).map((a) => fromRecent({ k: 'p', platform: a.platform, puuid: a.puuid, name: a.name, tag: a.tag, icon: a.icon })!);
    }
    const m = t.match(/^(.+?)\s*#\s*([^#\s][^#]*?)$/);
    if (m) {
      const [, name, tag] = m;
      R.push({
        g: 'Players', key: 'lookup', i: ic('search'), t: name, tag, s: platLabel(S.platform),
        run: async () => openPlayer(S.platform, await api.lookup(name, tag, S.platform), name, tag),
      });
    }
    const Q = norm(t.split('#')[0]);
    const seen = new Set<string>();
    const pool: RecentItem[] = [
      ...recentSearches,
      ...S.accounts.map((a) => ({ k: 'p' as const, platform: a.platform, puuid: a.puuid, name: a.name, tag: a.tag, icon: a.icon })),
      ...known.map((a) => ({ k: 'p' as const, ...a })),
    ];
    for (const x of pool) {
      if (x.k !== 'p' || seen.has(x.puuid) || !norm(x.name).includes(Q) || (m && norm(x.name) === norm(m[1]) && norm(x.tag) === norm(m[2]))) continue;
      seen.add(x.puuid);
      const it = fromRecent(x);
      if (it && R.filter((r) => r.g === 'Players').length < 6) R.push({ ...it, g: 'Players' });
    }
    if (!m && S.dd) {
      const C = Object.entries(S.dd.champs).filter(([, [, n]]) => norm(n).includes(Q)).sort((a, b) => a[1][1].localeCompare(b[1][1])).slice(0, 6);
      for (const [id, [, n]] of C) R.push({ g: 'Champions', key: 'c' + id, i: ch(+id, 32), t: n, s: 'Champion', run: () => { remember({ k: 'c', id: +id }); openChamp(+id); } });
    }
    return R;
  });

  async function run(it: Item) {
    if (busy) return;
    err = '';
    busy = it.key;
    try { await it.run(); } catch (e) { err = errText(e); } finally { busy = ''; }
  }

  function key(e: KeyboardEvent) {
    const L = [...(box?.querySelectorAll<HTMLElement>('.sdrop button') ?? [])];
    const i = L.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const j = i + (e.key === 'ArrowDown' ? 1 : -1);
      (j < 0 ? input : L[Math.min(j, L.length - 1)])?.focus();
    } else if (e.key === 'Enter' && document.activeElement === input && items[0]) {
      e.preventDefault();
      run(items[0]);
    } else if (e.key === 'Escape') {
      (document.activeElement as HTMLElement)?.blur();
    }
  }

  /* ---------- Champion: nur echte Daten, also die eigenen Spiele ---------- */
  const cid = $derived(+S.sub || 0);
  // Hintergrund: auf der Champion-Seite der Champion, auf der Suche keiner
  $effect(() => { S.wall = cid ? champKey(cid) : null; });
  let mine = $state<Profile | null>(null);
  let open = $state<string | null>(null);
  let shown = $state(10);
  $effect(() => {
    const id = cid, m = S.me;
    open = null; shown = 10;
    if (id) untrack(() => remember({ k: 'c', id }));
    if (id && m) api.cached(m.puuid).then((p) => { if (cid === id) mine = p; });
    else mine = null;
  });
  const games = $derived(mine && cid ? mine.matches.filter((x) => meOf(x, mine!.puuid).champ === cid) : []);
  const st = $derived.by(() => {
    const P = games.filter((x) => !x.remake), me = P.map((x) => meOf(x, mine!.puuid)), n = me.length || 1;
    return { g: P.length, w: me.filter((x) => x.win).length, k: me.reduce((a, x) => a + x.k, 0) / n, d: me.reduce((a, x) => a + x.d, 0) / n, a: me.reduce((a, x) => a + x.a, 0) / n };
  });
  const ms = $derived(mine?.mastery.find((x) => x[0] === cid));
</script>

{#if cid && champ(cid)}
  {const c = $derived(champ(cid)!)}
  <div class="page"><section class="panel chd">
      <div class="art"><img src="{DD}/cdn/img/champion/splash/{c[0]}_0.jpg" alt="" draggable="false" onerror={(e) => e.currentTarget.remove()} /></div>
      <a class="btn sm bk" href="#search">{@html ic('left')}Search</a>
      <div class="row" style="gap:18px;align-items:flex-end">{@html ch(cid, 76)}<div class="sp" style="min-width:0"><h1>{c[1]}</h1></div>
        {#if st.g || ms}
          <dl class="facts">
            {#if st.g}<div><dt>Your games</dt><dd>{st.g}</dd></div><div><dt>Win rate</dt><dd>{pct(st.w, st.g)}%</dd></div><div><dt>KDA</dt><dd>{kr(st.k, st.d, st.a)} <small>{nf(st.k, 1)} / {nf(st.d, 1)} / {nf(st.a, 1)}</small></dd></div>{/if}
            {#if ms}<div><dt>Mastery</dt><dd>Level {ms[1]} <small>{kpt(ms[2])}</small></dd></div>{/if}
          </dl>
        {/if}
      </div>
    </section>
    {#if mine && games.length}
      <div id="ml">
        {#each games.slice(0, shown) as m (m.id)}
          <MatchRow {m} puuid={mine.puuid} platform={mine.platform} open={open === m.id} toggle={() => (open = open === m.id ? null : m.id)} />
        {/each}
      </div>
      {#if games.length > shown}<button class="btn more" onclick={() => (shown += 10)}>Load more</button>{/if}
    {:else}
      <section class="panel pe">{@html ch(cid, 48)}<h2>No games on {champName(cid)}</h2></section>
    {/if}
  </div>
{:else}
  <div class="page shome"><h1 class="sr">Search</h1>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="sbox" bind:this={box} onkeydown={key}>
      <div class="sq">{@html ic('search')}
        <input id="sq" bind:this={input} bind:value={q} oninput={() => (err = '')} placeholder="Name#Tag or champion" role="combobox" aria-expanded="false" aria-controls="sres" aria-label="Search players and champions" autocomplete="off" spellcheck="false" />
        <label class="sr" for="ssrv">Server</label>
        <select class="sel" id="ssrv" bind:value={S.platform} onchange={() => localStorage.setItem('tear.platform', S.platform)}>
          {#each S.platforms as [c, l] (c)}<option value={c}>{l}</option>{/each}
        </select>
      </div>
      <div class={["sdrop", { on: items.length || err }]} id="sres" role="listbox" aria-label="Results">{#if err}<p class="err" role="alert">{err}</p>{/if}{#each items as it, i (it.key)}{#if i === 0 || items[i - 1].g !== it.g}<div class="gr">{it.g}</div>{/if}<button role="option" aria-selected="false" onclick={() => run(it)}>{#if busy === it.key}<span class="spin"></span>{:else}{@html it.i}{/if}<span class="sp cut"><b>{it.t}</b>{#if it.tag}<span class="faint">&nbsp;#{it.tag}</span>{/if}</span><small>{it.s}</small></button>{/each}</div>
    </div>
  </div>
{/if}
