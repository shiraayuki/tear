<script lang="ts">
  import { untrack } from 'svelte';
  import { S, go, platLabel, remember, recentSearches, type RecentItem } from '../lib/store.svelte';
  import { api, errText, type ChampStats, type Profile } from '../lib/api';
  import Seg from '../lib/Seg.svelte';
  import { toast } from '../lib/ui';
  import { ic } from '../lib/icons';
  import { av, ch, champ, champName, champKey, itm, rune, runeName, shard, spell, wr, DD, POS_OF, ROLE_OF } from '../lib/parts';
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
  // Hintergrund: auf der Champion-Seite der Champion, auf der Suche dein meistgespielter
  $effect(() => {
    const id = cid, m = S.me;
    if (id) S.wall = champKey(id);
    else if (m) api.cached(m.puuid).then((p) => { if (!cid && p?.mastery?.[0]) S.wall = champKey(p.mastery[0][0]); }).catch(() => {});
  });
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

  /* ---------- Werte aller Spieler vom eigenen Server ---------- */
  let cs = $state<ChampStats | null>(null);
  let crole = $state('');
  $effect(() => { cid; crole = ''; });
  $effect(() => {
    const id = cid, R = crole;
    if (!id) { cs = null; return; }
    api.champStats(id, POS_OF[R]).then((v) => { if (cid === id && crole === R) cs = v.g ? v : null; }).catch(() => { if (cid === id) cs = null; });
  });
  const MIN = 5;
  /** Rollen mit mindestens 10 % der Spiele */
  const roles = $derived(cs?.roles ? cs.roles.filter((r) => r[1] >= cs!.g * 0.1).map((r) => ROLE_OF[r[0]]).filter(Boolean) : []);
  const curRole = $derived(ROLE_OF[cs?.pos ?? ''] ?? '');
  const vsRate = $derived((cs?.vs ?? []).filter((x) => x[1] >= MIN).map(([c, g, w]) => [c, g, (w / g) * 100] as [number, number, number]));
  const strong = $derived(vsRate.filter((x) => x[2] > 50).sort((a, b) => b[2] - a[2]).slice(0, 5));
  const weak = $derived(vsRate.filter((x) => x[2] < 50).sort((a, b) => a[2] - b[2]).slice(0, 5));
  const rp = $derived(cs?.runes?.[0]);

  /** Eigene Accounts mit diesem Champion, aus dem Zwischenspeicher */
  let accs = $state<{ a: (typeof S.accounts)[number]; g: number; w: number; k: number; d: number; as: number }[]>([]);
  $effect(() => {
    const id = cid, L = S.accounts;
    if (!id) return;
    Promise.all(L.map(async (a) => {
      const p = await api.cached(a.puuid).catch(() => null);
      const M = (p?.matches ?? []).filter((x) => !x.remake).map((x) => meOf(x, a.puuid)).filter((x) => x.champ === id);
      return { a, g: M.length, w: M.filter((x) => x.win).length, k: M.reduce((s, x) => s + x.k, 0), d: M.reduce((s, x) => s + x.d, 0), as: M.reduce((s, x) => s + x.a, 0) };
    })).then((R) => { if (cid === id) accs = R.filter((x) => x.g).sort((x, y) => y.g - x.g); });
  });

  async function importRunes() {
    if (!rp) return;
    try {
      await api.importRunes(champName(cid), rp.styles, [...rp.perks, ...rp.shards]);
      toast('Runes imported');
    } catch (e) { toast(errText(e)); }
  }
</script>

{#if cid && champ(cid)}
  {const c = $derived(champ(cid)!)}
  <div class="page"><section class="panel chd">
      <div class="art"><img src="{DD}/cdn/img/champion/splash/{c[0]}_0.jpg" alt="" draggable="false" onerror={(e) => e.currentTarget.remove()} /></div>
      <a class="btn sm bk" href="#search">{@html ic('left')}Search</a>
      <div class="row" style="gap:18px;align-items:flex-end">{@html ch(cid, 76)}<div class="sp" style="min-width:0"><h1>{c[1]}</h1>
        {#if cs}
          <div class="row" style="margin-top:10px">{#if roles.length > 1}<Seg opts={roles.map((x) => [x, x])} cur={curRole} label="Role" pick={(v) => (crole = v)} />{:else if curRole}<span class="tag">{curRole}</span>{/if}</div>
        {/if}
        </div>
        {#if cs}
          <dl class="facts">
            <div><dt>Win rate</dt><dd>{wr(((cs.pw ?? 0) / (cs.pg || 1)) * 100)}</dd></div>
            <div><dt>Pick rate</dt><dd>{wr(cs.pick ?? 0)}</dd></div>
            <div><dt>Ban rate</dt><dd>{wr(cs.ban ?? 0)}</dd></div>
            <div><dt>Your games</dt><dd>{st.g || 'None'}{#if st.g}{' '}<small>{pct(st.w, st.g)}%</small>{/if}</dd></div>
          </dl>
        {:else if st.g || ms}
          <dl class="facts">
            {#if st.g}<div><dt>Your games</dt><dd>{st.g}</dd></div><div><dt>Win rate</dt><dd>{pct(st.w, st.g)}%</dd></div><div><dt>KDA</dt><dd>{kr(st.k, st.d, st.a)} <small>{nf(st.k, 1)} / {nf(st.d, 1)} / {nf(st.a, 1)}</small></dd></div>{/if}
            {#if ms}<div><dt>Mastery</dt><dd>Level {ms[1]} <small>{kpt(ms[2])}</small></dd></div>{/if}
          </dl>
        {/if}
      </div>
    </section>
    {#if cs}
      <div class="pg"><div class="col">
        <section class="panel"><header><h2>Build</h2></header>
          <div class="bld">{#each (cs.items ?? []).slice(0, 6) as [x, g] (x)}<span data-tip="{pct(g, cs.pg ?? 1)}% of games">{@html itm(x)}</span>{/each}</div>
          {#if cs.spells?.[0]}<div class="row" style="margin-top:16px;gap:8px">{@html spell(cs.spells[0][0], 32)}{@html spell(cs.spells[0][1], 32)}</div>{/if}
        </section>
        {#if rp}
          <section class="panel"><header><h2>Runes</h2></header>
            <ul class="rnl"><li class="ks">{@html rune(rp.perks[0], 36)}<b class="cut">{runeName(rp.perks[0])}</b></li>{#each rp.perks.slice(1, 4) as x (x)}<li>{@html rune(x, 24)}<span class="cut">{runeName(x)}</span></li>{/each}</ul>
            <ul class="rnl">{#each rp.perks.slice(4, 6) as x (x)}<li>{@html rune(x, 24)}<span class="cut">{runeName(x)}</span></li>{/each}</ul>
            <div class="shd">{#each rp.shards as x, i (i)}{@html shard(x, 24)}{/each}</div>
            <div class="row" style="margin-top:16px"><button class="btn" onclick={importRunes}>{@html ic('down')}Import runes</button></div>
          </section>
        {/if}
      </div><div class="col">
        <div class="mu2">
          {#each [{ t: 'Strong against', L: strong, k: 'win' }, { t: 'Weak against', L: weak, k: 'loss' }] as { t, L, k } (t)}
            <section class="panel cl7" aria-label={t}><header><h2>{t}</h2></header>
              {#each L as [x, g, v] (x)}<a href="#search/{x}">{@html ch(x, 36)}<span class="sp" style="min-width:0"><b class="cut">{champName(x)}</b><small>{nf(g)} {g === 1 ? 'game' : 'games'}</small></span><span class="num"><b class={k}>{wr(v)}</b><small>win rate</small></span></a>{:else}<p class="sub">Not enough games yet</p>{/each}
            </section>
          {/each}
        </div>
        <section class="panel cl7" aria-label="Your accounts"><header><h2>Your accounts</h2></header>
          {#each accs as x (x.a.puuid)}<a href="#profile/{x.a.platform}/{x.a.puuid}">{@html av(x.a.icon, x.a.name, 36)}<span class="sp" style="min-width:0"><b class="cut">{x.a.name}</b><small>{x.g} {x.g === 1 ? 'game' : 'games'}</small></span><span class="kt">{kr(x.k, x.d, x.as)}<small>{nf(x.k / x.g, 1)} / {nf(x.d / x.g, 1)} / {nf(x.as / x.g, 1)}</small></span><span class="num"><b>{pct(x.w, x.g)}%</b><small>win rate</small></span></a>{:else}<p class="sub">No games on {c[1]}</p>{/each}
        </section>
      </div></div>
    {:else if mine && games.length}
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
