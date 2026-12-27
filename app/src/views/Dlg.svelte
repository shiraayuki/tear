<script lang="ts">
  // Ein Dialog für Wechsel, Hinzufügen, Entfernen und „Copy settings“, wie im Mockup.
  import { tick } from 'svelte';
  import { S } from '../lib/store.svelte';
  import { D, rid, closeDlg, switchTo, saveLogin, removeAccount, isActive } from '../lib/acc.svelte';
  import { api, errText } from '../lib/api';
  import { av, emb, rank, stack } from '../lib/parts';
  import { ic } from '../lib/icons';
  import { toast } from '../lib/ui';

  let el: HTMLDialogElement;
  const STEP = ['Close client', 'Switch account', 'Start client'];
  const WHAT: [string, string][] = [['k', 'Keybinds'], ['g', 'Game'], ['i', 'Interface'], ['s', 'Sound']];
  let what = $state<string[]>(['k', 'g', 'i', 's']);
  let to = $state<string[]>([]);
  // Auto copy: Einstellungen des Main-Accounts gehen bei jedem Wechsel automatisch auf die anderen
  let auto = $state('');
  function setAuto(v: string) {
    auto = v;
    api.copyAutoSet(v || null).then(() => toast(v ? `Auto copy from ${S.accounts.find((a) => a.puuid === v)?.name}` : 'Auto copy off')).catch((e) => toast(errText(e)));
  }

  const from = $derived(S.accounts.find(isActive));
  $effect(() => {
    const d = D.d;
    if (!el) return;
    if (d && !el.open) {
      if (d.k === 'copy') { what = ['k', 'g', 'i', 's']; to = S.accounts.filter((a) => a !== from).map((a) => a.puuid); api.copyAuto().then((m) => (auto = m && S.accounts.some((a) => a.puuid === m) ? m : '')).catch(() => {}); }
      el.showModal();
      tick().then(() => { ((el.querySelector('[autofocus]') ?? el.querySelector('.foot .pri') ?? el.querySelector('.foot button')) as HTMLElement | null)?.focus(); });
    } else if (!d && el.open) el.close();
  });

  const r1 = (a: { ranks: any[] }) => rank(a.ranks.find((x) => x.q === 'solo'));
  const cancel = () => { if (D.d?.k !== 'switch') closeDlg(); };

  async function copy() {
    if (!to.length || !what.length) return toast('Pick at least one of each');
    const t = [...to];
    try {
      await api.copySettings(t, what);
      closeDlg();
      toast(`Copying to ${t.length} ${t.length === 1 ? 'account' : 'accounts'} at next login`, 'Undo', () => { api.copyCancel(t); toast('Old settings kept'); });
    } catch (e) { toast(errText(e)); }
  }
  const toggle = (L: string[], v: string) => (L.includes(v) ? L.filter((x) => x !== v) : [...L, v]);
</script>

<dialog id="dlg" bind:this={el} aria-labelledby="dh" oncancel={(e) => { e.preventDefault(); cancel(); }} onclick={(e) => { if (e.target === el) cancel(); }}>
  {#if D.d?.k === 'switch'}
    {@const a = D.d.to}
    <h2 id="dh">Switching to {a.name}</h2>
    <div class="row" style="gap:12px;margin-top:14px">{@html av(a.icon, a.name, 40)}<div><b>{rid(a)}</b><div class="sub">{r1(a).t}</div></div></div>
    <ol class="steps" aria-live="polite">
      {#each STEP as s, i (s)}
        {@const st = D.d.step}
        <li class={i < st ? 'ok' : i === st ? 'do' : ''} aria-current={i === st ? 'step' : undefined}>{@html i < st ? ic('check') : i === st ? '<span class="spin"></span>' : '<span></span>'}<span>{s}</span>{@html stack(0, { n: 12, h: 9 })}</li>
      {/each}
    </ol>
  {:else if D.d?.k === 'leave'}
    {@const d = D.d}
    <h2 id="dh">{d.ingame ? 'Leave this game?' : 'Leave champion select?'}</h2>
    <p>{d.ingame ? 'This counts as AFK.' : 'This counts as a dodge and costs LP.'}</p>
    <div class="foot"><button class="btn" autofocus onclick={closeDlg}>Stay</button><button class="btn dng" onclick={() => { const id = d.to.puuid; closeDlg(); switchTo(id, true); }}>Switch</button></div>
  {:else if D.d?.k === 'close'}
    {@const d = D.d}
    <h2 id="dh">Close {d.game}?</h2>
    <p>It is still running. Leaving a match counts as AFK.</p>
    <div class="foot"><button class="btn" autofocus onclick={closeDlg}>Stay</button><button class="btn dng" onclick={() => { const go = d.go; closeDlg(); go(); }}>Close it</button></div>
  {:else if D.d?.k === 'wait'}
    <h2 id="dh">{D.d.relog ? `Log in as ${D.d.relog.name}` : 'Log in to the Riot Client'}</h2>
    <p>{D.d.hint ?? 'Tick “Stay signed in”.'}</p>
    <div class="row" style="margin-top:22px"><span class="spin"></span><b role="status">Waiting for login</b></div>
    <div class="foot"><button class="btn" onclick={closeDlg}>Cancel</button></div>
  {:else if D.d?.k === 'found'}
    {@const st = D.d.st}
    <h2 id="dh">Account found</h2>
    <div class="row" style="gap:14px;margin:14px 0 4px">{@html av(0, st.name ?? '', 46)}<div class="sp"><b style="font-size:16px">{st.name} <span class="faint">#{st.tag}</span></b></div></div>
    <div class="foot"><button class="btn" onclick={closeDlg}>Discard</button><button class="btn pri" onclick={() => saveLogin()}>Save account</button></div>
  {:else if D.d?.k === 'remove'}
    {@const d = D.d}
    <h2 id="dh">Remove {d.a.name}?</h2>
    <p>Deletes the login and the LP history from this PC.</p>
    <div class="foot"><button class="btn" autofocus onclick={closeDlg}>Keep</button><button class="btn dng" onclick={() => removeAccount(d.a)}>Remove</button></div>
  {:else if D.d?.k === 'copy' && from}
    <h2 id="dh">Copy settings</h2>
    <p>From {rid(from)}</p>
    <div class="cols">
      <fieldset><legend>What</legend>
        {#each WHAT as [v, t] (v)}<label class="ck2"><input type="checkbox" checked={what.includes(v)} onchange={() => (what = toggle(what, v))}><span>{t}</span></label>{/each}
      </fieldset>
      <fieldset><legend>To</legend>
        {#each S.accounts.filter((a) => a !== from) as a (a.puuid)}<label class="ck2"><input type="checkbox" checked={to.includes(a.puuid)} onchange={() => (to = toggle(to, a.puuid))}>{@html av(a.icon, a.name, 26)}<span>{a.name}</span></label>{/each}
      </fieldset>
    </div>
    <label class="autoc"><span><b>Auto copy</b><small>From your main to the others on every switch</small></span><select class="sel" value={auto} onchange={(e) => setAuto(e.currentTarget.value)}><option value="">Off</option>{#each S.accounts as a (a.puuid)}<option value={a.puuid}>{a.name}</option>{/each}</select></label>
    <div class="foot"><button class="btn" onclick={closeDlg}>Cancel</button><button class="btn pri" onclick={copy}>Copy</button></div>
  {:else if D.d?.k === 'copy'}
    <h2 id="dh">Copy settings</h2>
    <p>Start League with the account to copy from.</p>
    <label class="autoc"><span><b>Auto copy</b><small>From your main to the others on every switch</small></span><select class="sel" value={auto} onchange={(e) => setAuto(e.currentTarget.value)}><option value="">Off</option>{#each S.accounts as a (a.puuid)}<option value={a.puuid}>{a.name}</option>{/each}</select></label>
    <div class="foot"><button class="btn" onclick={closeDlg}>OK</button></div>
  {/if}
</dialog>
