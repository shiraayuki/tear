<script lang="ts">
  import type { Match } from '../lib/api';
  import { ic } from '../lib/icons';
  import { ch, champName, itm, setup, queueName } from '../lib/parts';
  import { ago, kr, mmss, nf, esc } from '../lib/fmt';
  import { meOf, res, teams, laneOpp } from '../lib/stats';
  import MatchDetail from './MatchDetail.svelte';

  let { m, puuid, platform, open, toggle }: { m: Match; puuid: string; platform: string; open: boolean; toggle: () => void } = $props();

  const me = $derived(meOf(m, puuid));
  const r = $derived(res(m, me));
  const T = $derived(teams(m, me));
  const opp = $derived(laneOpp(m, me));
  const min = $derived(m.dur / 60);

  function click(e: MouseEvent) {
    if (m.remake || (e.target as Element).closest('a,button')) return;
    toggle();
  }
</script>

<article class={["mx", r[0], { open }]} id="m-{m.id}">
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="mrow" onclick={click}>
    <div class="mm"><b class={r[2]}>{r[1]}</b><span>{queueName(m.queue)}</span><span>{ago(m.start)}</span><span>{mmss(Math.floor(m.dur / 60), m.dur % 60)}</span></div>
    <div class="mc"><span class="cw">{@html ch(me.champ, 56)}<i class="lvl">{me.lv}</i></span>{@html setup(me, 26)}</div>
    <div class="mk"><b>{me.k} / <span class="loss">{me.d}</span> / {me.a}</b><span>{m.remake ? '–' : kr(me.k, me.d, me.a) + ' KDA'}</span></div>
    <div class="ms"><span>{me.cs} CS <small>{nf(me.cs / (min || 1), 1)}/min</small></span>{#if !m.remake}<span>{me.kp}% <small>kill part.</small></span><span>{me.vis} <small>vision</small></span>{/if}</div>
    <div class="mi6" role="img" aria-label="{me.items.slice(0, 6).filter(Boolean).length} items">{@html [0, 1, 2, 6, 3, 4, 5].map((i) => itm(me.items[i])).join('')}</div>
    <div class="mt">
      {#each T as team, ti (ti)}
        <span class="tm">{#each team as p (p.puuid)}<span class={{ you: p.puuid === puuid }}>{@html ch(p.champ, 17)}{#if p.puuid === puuid}<b class="cut">{p.name}</b>{:else}<a class="cut" href="#profile/{platform}/{p.puuid}">{p.name}</a>{/if}</span>{/each}</span>
      {/each}
    </div>
    {#if m.remake}<span></span>{:else}<button class="ib" aria-expanded={open} aria-label="{r[1]}, {champName(me.champ)} vs {champName(opp?.champ ?? 0)}, details" onclick={toggle}>{@html ic(open ? 'up' : 'down')}</button>{/if}
  </div>
  {#if open && !m.remake}<div class="mxb"><MatchDetail {m} {me} {opp} {platform} /></div>{/if}
</article>
