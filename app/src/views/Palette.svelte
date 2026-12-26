<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { S, NAV, go, platLabel, remember } from '../lib/store.svelte';
  import { api, errText, type Recent } from '../lib/api';
  import { ic } from '../lib/icons';
  import { av, rank, ch } from '../lib/parts';
  import { esc, clamp } from '../lib/fmt';
  import { hideTip } from '../lib/ui';

  type Item = { g: string; t: string; sub: string; i: string; f: () => void | Promise<void> };

  let dlg: HTMLDialogElement;
  let input: HTMLInputElement;
  let q = $state('');
  let cur = $state(0);
  let busy = $state(-1);
  let err = $state('');
  let recent = $state<Recent[]>([]);

  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ']/g, '');
  const hit = (s: string) => norm(q).trim().split(/\s+/).every((w) => norm(s).includes(w));

  function openProfile(platform: string, puuid: string, name = '', tag = '', icon = 0) {
    if (name) remember({ k: 'p', platform, puuid, name, tag, icon });
    close();
    go(`profile/${platform}/${puuid}`);
  }

  const items = $derived.by(() => {
    const R: Item[] = [];
    const m = q.match(/^\s*(.+?)\s*#\s*([^#\s][^#]*?)\s*$/);
    if (m) {
      const [, name, tag] = m;
      R.push({
        g: 'Players', t: `${name} #${tag}`, sub: platLabel(S.platform), i: ic('search'),
        f: async () => {
          const puuid = await api.lookup(name, tag, S.platform);
          openProfile(S.platform, puuid, name, tag);
        },
      });
    }
    for (const r of recent) {
      const t = `${r.name} #${r.tag}`;
      if (m && norm(t) === norm(`${m[1]} #${m[2]}`) && r.platform === S.platform) continue;
      if (!q || hit(t)) {
        const solo = r.ranks?.find((x) => x.q === 'solo');
        R.push({ g: 'Players', t, sub: `${platLabel(r.platform)}, ${rank(solo).t}`, i: av(r.icon, r.name, 28), f: () => openProfile(r.platform, r.puuid, r.name, r.tag, r.icon) });
      }
    }
    const qs = q.trim().toLowerCase();
    if (qs) for (const [v, t] of NAV) if (t.toLowerCase().startsWith(qs)) R.push({ g: 'Sections', t, sub: '', i: ic(v), f: () => { close(); go(v); } });
    if (q.trim() && !m && S.dd) for (const [id, [, n]] of Object.entries(S.dd.champs).sort((a, b) => a[1][1].localeCompare(b[1][1])).filter(([, [, n]]) => hit(n)).slice(0, 6))
      R.push({ g: 'Champions', t: n, sub: '', i: ch(+id, 28), f: () => { remember({ k: 'c', id: +id }); close(); go('search/' + id); } });
    for (const [v, t] of NAV) if ((!q || hit(t)) && !(qs && t.toLowerCase().startsWith(qs))) R.push({ g: 'Sections', t, sub: '', i: ic(v), f: () => { close(); go(v); } });
    return R;
  });

  $effect(() => { cur = clamp(cur, 0, Math.max(0, items.length - 1)); });
  $effect(() => { localStorage.setItem('tear.platform', S.platform); });

  async function run(i: number) {
    const it = items[i];
    if (!it || busy >= 0) return;
    err = '';
    busy = i;
    (window as any).tearT0 = performance.now();
    try { await it.f(); } catch (e) { err = errText(e); } finally { busy = -1; }
  }

  function close() {
    S.palette = false;
  }

  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = items.length || 1;
      cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      tick().then(() => document.getElementById('r' + cur)?.scrollIntoView({ block: 'nearest' }));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(cur);
    }
  }

  onMount(() => {
    // Fokus kommt nach dem Schließen zurück, wo er vorher war
    const prev = document.activeElement as HTMLElement | null;
    dlg.showModal();
    input.focus();
    hideTip();
    api.recent().then((r) => (recent = r));
    return () => { if (prev?.isConnected) prev.focus(); };
  });
</script>

<dialog class="cmd" bind:this={dlg} aria-labelledby="dh" oncancel={(e) => { e.preventDefault(); close(); }} onclick={(e) => { if (e.target === dlg) close(); }}>
  <h2 class="sr" id="dh">Search</h2>
  <div class="q">
    {@html ic('search')}
    <input bind:this={input} bind:value={q} oninput={() => { cur = 0; err = ''; }} onkeydown={key} role="combobox" aria-expanded="true" aria-controls="rs" aria-autocomplete="list" aria-activedescendant={items.length ? 'r' + cur : ''} aria-label="Search" placeholder="Player, champion or section" autocomplete="off" spellcheck="false" />
    <label class="sr" for="srv">Server</label>
    <select class="sel" id="srv" bind:value={S.platform}>
      {#each S.platforms as [c, l] (c)}<option value={c}>{l}</option>{/each}
    </select>
    <kbd>Esc</kbd>
  </div>
  <div class="rs" id="rs" role="listbox" aria-label="Results">
    {#if err}<p class="err" role="alert">{err}</p>{/if}
    {#each items as r, i (r.g + r.t + r.sub)}
      {#if i === 0 || items[i - 1].g !== r.g}<div class="gr" role="presentation">{r.g}</div>{/if}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <div class="mi" role="option" id="r{i}" tabindex="-1" aria-selected={i === cur} style="cursor:pointer" onclick={() => run(i)} onpointermove={() => (cur = i)}>
        {#if busy === i}<span class="spin"></span>{:else}{@html r.i}{/if}<span>{r.t}{#if r.sub}<small>{r.sub}</small>{/if}</span>
      </div>
    {:else}
      {#if !err}<p style="padding:22px 12px">Nothing found</p>{/if}
    {/each}
  </div>
</dialog>
