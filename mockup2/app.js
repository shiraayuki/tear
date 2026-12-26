'use strict';
/* Tear, Mockup 2: neues Design ohne Glas. Alles läuft im Browser mit Testdaten. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sg = (n) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const ago = (t) => { const m = Math.round((NOW - t) / 6e4); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const posName = (p) => ROLES.find((r) => r[0] === p)?.[1] ?? 'Fill';

/* ---------- Bilder ---------- */
const img = (src, alt = '') => `<img src="${src}" alt="${esc(alt)}" loading="lazy" onerror="this.remove()">`;
const ch = (k, s = 36, c = '') => `<span class="ch ${c}" style="--s:${s}px" aria-hidden="true">${k ? `<span class="fb">${esc(cname(k).slice(0, 2))}</span>` + img(`${DD}/cdn/${VER}/img/champion/${k}.png`) : c.includes('ban') ? '' : '?'}</span>`;
const splash = (k) => `${DD}/cdn/img/champion/splash/${k}_0.jpg`;
const av = (icon, s = 36, c = '') => `<span class="av ${c}" style="--s:${s}px" aria-hidden="true">${img(`${DD}/cdn/${VER}/img/profileicon/${icon}.png`)}</span>`;
const item = (id) => `<span class="it">${id ? img(`${DD}/cdn/${VER}/img/item/${id}.png`) : ''}</span>`;
const spell = (k) => `<span class="it">${img(`${DD}/cdn/${VER}/img/spell/${k}.png`)}</span>`;
const crest = (t, s = 40) => `<img class="crest" style="--s:${s}px" src="${CREST}${t < 0 ? 'unranked' : TIERS[t].toLowerCase()}.svg" alt="" onerror="this.style.visibility='hidden'">`;
let RUNES = {}, TREES = [];
const rune = (id) => (RUNES[id] ? img(`${DD}/cdn/img/${RUNES[id]}`) : '<img alt="">');
const runes = (r) => `<div class="rn"><span class="key">${rune(r.perks[0])}</span><span class="rg">${r.perks.slice(1, 4).map(rune).join('')}</span><i class="dv"></i><span class="rg">${r.perks.slice(4, 6).map(rune).join('')}</span><i class="dv"></i><span class="rg sh">${r.shards.map(rune).join('')}</span></div>`;
const rankTxt = (a) => (a.tier < 0 ? 'Unranked' : a.tier >= 7 ? 'Master' : `${TIERS[a.tier]} ${DIV[a.div]}`);

/* ---------- Zustand ---------- */
const saved = (() => { try { return JSON.parse(localStorage.getItem('tear2') || '{}'); } catch { return {}; } })();
const S = {
  view: 'accounts', sel: 'a1', active: 'a1', game: 'idle', q: 'solo',
  opt: Object.assign({ autostart: false, tray: true, notify: true, update: true, wall: true, motion: matchMedia('(prefers-reduced-motion: reduce)').matches, accept: true, autoPick: true, autoBan: false, login: false }, saved.opt),
  queue: saved.queue ?? '420', pos: saved.pos ?? ['MIDDLE', 'JUNGLE'], picks: saved.picks ?? ['Ahri', 'Orianna', null], bans: saved.bans ?? ['Talon', null, null],
  col: !!localStorage.getItem('tear2col'), prof: null, ptab: 'matches', pq: 'all', pc: 'all', open: null, shown: 8, csort: 'g',
  search: '', champ: null, cpos: 'MIDDLE', all: Object.keys(CH).map((k) => ({ k, n: cname(k) })),
};
const save = () => localStorage.setItem('tear2', JSON.stringify({ opt: S.opt, queue: S.queue, pos: S.pos, picks: S.picks, bans: S.bans }));
const accOf = (id) => ACC.find((a) => a.id === id);
const me = () => accOf(S.active);

/* ---------- Data Dragon: Version, alle Champions, Runen ---------- */
(async () => {
  try {
    VER = (await (await fetch(`${DD}/api/versions.json`)).json())[0];
    const [c, r] = await Promise.all([fetch(`${DD}/cdn/${VER}/data/en_US/champion.json`).then((x) => x.json()), fetch(`${DD}/cdn/${VER}/data/en_US/runesReforged.json`).then((x) => x.json())]);
    S.all = Object.values(c.data).map((x) => ({ k: x.id, n: x.name })).sort((a, b) => a.n.localeCompare(b.n));
    S.all.forEach((x) => { if (!CH[x.k]) CH[x.k] = [x.n, 'MIDDLE']; });
    TREES = r;
    for (const st of r) { RUNES[st.id] = st.icon; for (const sl of st.slots) for (const p of sl.runes) RUNES[p.id] = p.icon; }
    const dom = r.find((x) => x.id === 8100), sor = r.find((x) => x.id === 8200);
    if (dom && sor) STATS.Ahri.runes.perks = [dom.slots[0].runes[0].id, dom.slots[1].runes[0].id, dom.slots[2].runes[0].id, dom.slots[3].runes[0].id, sor.slots[1].runes[0].id, sor.slots[2].runes[1].id];
    Object.assign(RUNES, { 5008: 'perk-images/StatMods/StatModsAdaptiveForceIcon.png', 5005: 'perk-images/StatMods/StatModsAttackSpeedIcon.png', 5001: 'perk-images/StatMods/StatModsHealthPlusIcon.png' });
    render(false);
  } catch { /* offline: Kürzel statt Bilder */ }
})();

/* ---------- Seitenleiste und Titelleiste ---------- */
IC.panel = '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9.5 4v16"/>';
const NAV = [['accounts', 'Accounts', 'accounts'], ['game', 'Game', 'game'], ['profile', 'Profile', 'profile'], ['search', 'Search', 'search'], ['settings', 'Settings', 'settings']];
const LOGO = `<span class="mark" aria-hidden="true"><svg viewBox="0 0 32 32"><defs><linearGradient id="lgA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9D8CFF"/><stop offset=".55" stop-color="#6E5BFF"/><stop offset="1" stop-color="#3FB8FF"/></linearGradient><linearGradient id="lgB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#E4E0FF"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#lgA)"/><path class="drop" d="M16 6.5c3.8 4.6 6.6 8.2 6.6 11.6a6.6 6.6 0 0 1-13.2 0c0-3.4 2.8-7 6.6-11.6z" fill="url(#lgB)"/><path d="M12.9 18.6a3.2 3.2 0 0 0 2.9 3" stroke="#6E5BFF" stroke-width="1.7" fill="none" stroke-linecap="round" opacity=".55"/></svg></span>`;
function side() {
  const a = me(), live = !['closed', 'starting'].includes(S.game);
  $('#win').classList.toggle('col', !!S.col);
  $('#side').innerHTML = `<div class="logo">${LOGO}<span>Tear</span><button class="ib tog" data-a="collapse" aria-label="${S.col ? 'Expand' : 'Collapse'} sidebar" data-tip="${S.col ? 'Expand' : 'Collapse'} · Ctrl B">${ic('panel')}</button></div>
  <nav class="nav" aria-label="Main navigation"><span class="pill"></span>${NAV.map(([k, t, i], n) => `<button class="ni" data-a="nav" data-v="${k}" aria-keyshortcuts="${n + 1}" ${S.col ? `data-tip="${t}"` : ''} ${S.view === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${t}</span>${k === 'game' && ['queue', 'found', 'draft', 'live'].includes(S.game) ? '<i class="dot"></i>' : `<kbd aria-hidden="true">${n + 1}</kbd>`}</button>`).join('')}</nav>
  <div class="side-foot">
  <button class="acct" data-a="switcher" aria-haspopup="menu" ${S.col ? `data-tip="${esc(a.name)}"` : ''}><span class="avw">${av(a.icon, 34, 'rgd')}<i class="st ${live ? 'on' : ''}" data-tip="${live ? 'League is running' : 'League is closed'}"></i></span><span class="sp"><span class="nm">${esc(a.name)} <span class="mu2">#${esc(a.tag)}</span></span><small>${rankTxt(a)}${a.tier >= 0 ? ` · ${a.lp} LP` : ''}</small></span>${ic('up')}</button></div>`;
  $('#side .acct .av').style.setProperty('--c', a.color);
  pill();
}
let pillY = 0;
function pill() {
  const p = $('.nav .pill'), b = $('.ni[aria-current=page]');
  if (!p) return;
  p.style.transition = 'none'; p.style.transform = `translateY(${pillY}px)`; p.getBoundingClientRect(); p.style.transition = '';
  if (b) { pillY = b.offsetTop; p.style.opacity = 1; p.style.transform = `translateY(${pillY}px)`; } else p.style.opacity = 0;
}
let lastTitle = '';
function topbar() {
  const t = { accounts: 'Accounts', game: 'Game', profile: 'Profile', search: 'Search', settings: 'Settings' }[S.view];
  const an = t !== lastTitle; lastTitle = t;
  $('#top').innerHTML = `<h1><span ${an ? '' : 'style="animation:none"'}>${t}</span></h1><button class="sbtn" data-a="palette">${ic('search')}<span>Search players, champions, pages</span><kbd>Ctrl</kbd><kbd>K</kbd></button>
  <div class="wc" role="group" aria-label="Window"><button aria-label="Minimize" data-a="toast" data-v="Minimized to tray" data-tip="Minimize"><svg viewBox="0 0 16 16"><path d="M3.5 8h9"/></svg></button><button aria-label="Maximize" data-tip="Maximize"><svg viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9" rx="2.2"/></svg></button><button class="cl" aria-label="Close" data-a="toast" data-v="Tear keeps running in the tray" data-tip="Close to tray"><svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg></button></div>`;
}

/* ---------- Hintergrund ---------- */
let wallNow = '';
function wall(k) {
  if (!S.opt.wall) k = '';
  if (k === wallNow) return;
  wallNow = k;
  const w = $('#wall');
  $$('img', w).forEach((i) => { i.classList.remove('on'); setTimeout(() => i.remove(), 1200); });
  if (!k) return;
  const i = new Image();
  i.onload = () => { if (wallNow !== k) return; w.append(i); requestAnimationFrame(() => requestAnimationFrame(() => i.classList.add('on'))); };
  i.src = splash(k);
}

/* ---------- Hauptrender ---------- */
let lastView = '';
function render(anim = true) {
  side(); topbar();
  const p = $('#page'); p.classList.remove('gpad'); const fresh = lastView !== S.view + (S.prof?.id ?? '') + (S.champ ?? '');
  lastView = S.view + (S.prof?.id ?? '') + (S.champ ?? '');
  const html = { accounts: vAccounts, game: vGame, profile: vProfile, search: vSearch, settings: vSettings }[S.view]();
  p.innerHTML = html;
  p.classList.toggle('in', anim && fresh);
  if (anim && fresh) $('#view').scrollTop = 0;
  // Versatz für die Einblendung
  [...p.children].forEach((c, i) => c.style.setProperty('--i', i));
  if (anim && fresh) $$('.in2', p).forEach((g) => [...g.children].forEach((c, i) => { c.style.setProperty('--i', i); c.style.animation = `rise .5s var(--ease) both`; c.style.animationDelay = `${(i + 2) * 40}ms`; }));
  segs(); counts(fresh && anim); after();
  wall({ accounts: accOf(S.sel)?.main, game: S.game === 'draft' ? DRAFT.my[2].champ || DRAFT.my[2].intent : S.game === 'live' ? 'Ahri' : me().main, profile: (S.prof ?? me()).main, search: S.champ || me().main, settings: me().main }[S.view]);
  document.documentElement.classList.toggle('rm', S.opt.motion);
}
let afterFns = [];
function after() { const f = afterFns; afterFns = []; f.forEach((x) => x()); }

/* Segmente: Daumen gleitet unter den aktiven Knopf */
function segs() {
  $$('.seg').forEach((s) => {
    let th = $('.th', s);
    if (!th) { th = document.createElement('i'); th.className = 'th'; s.prepend(th); }
    const b = $('[aria-pressed=true]', s);
    if (b) { th.style.width = b.offsetWidth + 'px'; th.style.transform = `translateX(${b.offsetLeft - 3}px)`; th.style.left = '3px'; }
  });
}
const seg = (act, opts, cur, label) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button data-a="${act}" data-v="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
/* Zahlen zählen hoch */
function counts(run) {
  $$('[data-count]').forEach((el) => {
    const end = +el.dataset.count, dec = +(el.dataset.dec || 0), suf = el.dataset.suf || '';
    if (!run || S.opt.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = end.toFixed(dec) + suf; return; }
    const t0 = performance.now(), d = 900;
    const f = (t) => { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = (end * e).toFixed(dec) + suf; if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
}
const sw = (k, label, sub = '') => `<div class="opt"><div><b id="o-${k}">${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><button class="sw" role="switch" aria-checked="${!!S.opt[k]}" aria-labelledby="o-${k}" data-a="opt" data-v="${k}"></button></div>`;

/* ================= Accounts ================= */
function vAccounts() {
  const a = accOf(S.sel);
  return `<div class="acc-l">
  <section aria-label="Your accounts"><div class="row" style="margin:6px 0 12px"><h2 class="sp">Your accounts <span class="mu2">${ACC.length}</span></h2>
    <span class="row mu" style="gap:8px;font-size:12.5px" data-tip="Logs in to the last account when Tear starts">Auto login <button class="sw" role="switch" aria-checked="${S.opt.login}" aria-label="Auto login" data-a="opt" data-v="login"></button></span></div>
  <div class="al in2" id="al">${ACC.map(accRow).join('')}<button class="addr" data-a="add">${ic('plus')}Add account</button></div></section>
  <section class="card det" aria-label="${esc(a.name)}">${accDetail(a)}</section></div>`;
}
function accRow(a) {
  const on = a.id === S.active, g = a.w + a.l;
  return `<div class="ar ${a.id === S.sel ? 'cur' : ''}" style="--c:${a.color}" data-a="sel" data-v="${a.id}" draggable="true" data-id="${a.id}" role="button" tabindex="0" aria-label="${esc(a.name)}">
    <span class="grip" aria-hidden="true">${ic('grip')}</span>${av(a.icon, 44, 'rgd')}
    <span class="nm"><b>${esc(a.name)} <span class="mu2">#${esc(a.tag)}</span></b><small>${a.region} · ${a.expired ? '<span style="color:var(--warn)">Login expired</span>' : ago(a.last)}</small></span>
    <span class="rk">${crest(a.tier, 34)}<span><b>${rankTxt(a)}</b><small>${a.tier < 0 ? `<span class="plc">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < a.prov ? 'd' : ''}"></i>`).join('')}</span>` : `${a.lp} LP · <span class="${pct(a.w, g) >= 50 ? 'win' : 'loss'}">${pct(a.w, g)}%</span> <span class="mu2">${g} games</span>`}</small></span></span>
    <span class="act">${on ? `<span class="on">${ic('check')}Active</span>` : a.expired ? `<button class="btn sm" data-a="relogin" data-v="${a.id}">Log in</button>` : `<button class="btn sm" data-a="switch" data-v="${a.id}">Switch</button>`}</span>
    <button class="ib" data-a="more" data-v="${a.id}" aria-label="More for ${esc(a.name)}" aria-haspopup="menu">${ic('dots')}</button></div>`;
}
function accDetail(a) {
  const g = a.w + a.l;
  if (a.tier < 0) return `<div class="dhead">${av(a.icon, 56, 'rgd')}<div><h2>${esc(a.name)} <span class="mu2">#${a.tag}</span></h2><span class="mu">Level ${a.level}</span></div></div>
    <div class="empty">${crest(-1, 72)}<h2>Placement games</h2><div class="plc" style="gap:6px">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < a.prov ? 'd' : ''}" style="width:42px;height:8px;border-radius:4px"></i>`).join('')}</div><span>${a.prov} of 5 played</span></div>`;
  afterFns.push(() => chart(a));
  return `<div class="dhead">${av(a.icon, 56, 'rgd')}<div class="sp"><h2>${esc(a.name)} <span class="mu2">#${a.tag}</span></h2><span class="mu">Level ${a.level} · ${a.region}</span></div>${a.flex ? seg('q', [['solo', 'Solo/Duo'], ['flex', 'Flex']], S.q, 'Queue') : ''}</div>
  ${a.expired ? `<div class="warnb">${ic('lock')}<span class="sp"><b>Login expired</b><br>Log in once more to switch to this account.</span><button class="btn sm" data-a="relogin" data-v="${a.id}">Log in again</button></div>` : ''}
  <dl class="facts">
    <div class="fact"><dt>Rank</dt><dd>${S.q === 'flex' && a.flex ? `${TIERS[a.flex[0]]} ${DIV[a.flex[1]]}` : rankTxt(a)} <small>${S.q === 'flex' && a.flex ? a.flex[2] : a.lp} LP</small></dd></div>
    <div class="fact"><dt>Today</dt><dd>${a.today ? `${a.today[0]}W ${a.today[1]}L <small class="win">${sg(a.today[2])} LP</small>` : 'No games<small>&nbsp;</small>'}</dd></div>
    <div class="fact"><dt>Season</dt><dd>${a.w}W ${a.l}L <small>${pct(a.w, g)}%</small></dd></div>
    <div class="fact"><dt>Main</dt><dd>${cname(a.main)}<small>${posName(CH[a.main][1])}</small></dd></div>
  </dl>
  <div class="chart" id="chart" style="--c:${a.color}"></div>
  <div class="row mu" style="font-size:12px;margin-top:8px;gap:16px"><span class="row" style="gap:6px"><svg width="22" height="4"><line x1="0" y1="2" x2="22" y2="2" stroke="${a.color}" stroke-width="2.5"/></svg>Recorded</span><span class="row" style="gap:6px"><svg width="22" height="4"><line x1="0" y1="2" x2="22" y2="2" stroke="${a.color}" stroke-width="2.5" stroke-dasharray="4 4" opacity=".7"/></svg>Estimated from older games</span></div>`;
}
/* LP-Verlauf: gestrichelt geschätzt, durchgezogen aufgezeichnet, Linie zeichnet sich */
function chart(a) {
  const el = $('#chart'); if (!el) return;
  const P = S.q === 'flex' && a.flex ? a.hist.map((p, i) => ({ ...p, v: p.v - 520 + Math.round(Math.sin(i / 3) * 30) })) : a.hist;
  const W = el.clientWidth, Hh = el.clientHeight, pl = 8, pr = 92, pt = 10, pb = 26;
  const lo = Math.floor((Math.min(...P.map((p) => p.v)) - 20) / 100) * 100, hi = Math.ceil((Math.max(...P.map((p) => p.v)) + 20) / 100) * 100;
  const x = (i) => pl + (i / (P.length - 1)) * (W - pl - pr), y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (Hh - pt - pb);
  const path = (L) => L.map((p, j) => `${j ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const I = P.map((p, i) => ({ ...p, i })), ke = I.findIndex((p) => !p.est);
  const est = I.slice(0, ke + 1), rec = I.slice(ke);
  let grid = '';
  for (let v = lo; v <= hi; v += 100) grid += `<line x1="${pl}" x2="${W - pr + 8}" y1="${y(v)}" y2="${y(v)}"/><text x="${W - pr + 14}" y="${y(v) + 4}">${absRank(v).t}</text>`;
  const days = [0, Math.floor(P.length / 3), Math.floor((P.length * 2) / 3), P.length - 1];
  grid += days.map((i) => `<text x="${x(i)}" y="${Hh - 6}" text-anchor="${i === 0 ? 'start' : i === P.length - 1 ? 'end' : 'middle'}">${new Date(P[i].t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</text>`).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="LP history"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a.color}" stop-opacity=".28"/><stop offset="1" stop-color="${a.color}" stop-opacity="0"/></linearGradient></defs>
    <g class="grid">${grid}</g><path class="ar2" d="${path(I)}L${x(P.length - 1)},${Hh - pb}L${x(0)},${Hh - pb}Z"/>
    <path class="ln est" d="${path(est)}"/><path class="ln rec" d="${path(rec)}"/>
    <line class="hl" y1="${pt}" y2="${Hh - pb}" style="display:none"/><circle class="pt" r="5" cx="${x(P.length - 1)}" cy="${y(P[P.length - 1].v)}"/></svg><div class="ctip" style="display:none"></div>`;
  const r = $('.rec', el), L = r.getTotalLength();
  if (!S.opt.motion) { r.style.strokeDasharray = L; r.style.strokeDashoffset = L; r.getBoundingClientRect(); r.style.transition = 'stroke-dashoffset 1.3s cubic-bezier(.22,1,.36,1)'; r.style.strokeDashoffset = 0; }
  const svg = $('svg', el), tip = $('.ctip', el), hl = $('.hl', el), dot = $('.pt', el);
  svg.onmousemove = (e) => {
    const bx = svg.getBoundingClientRect(), mx = e.clientX - bx.left;
    const i = Math.max(0, Math.min(P.length - 1, Math.round(((mx - pl) / (W - pl - pr)) * (P.length - 1))));
    const p = P[i], R = absRank(p.v), d = i ? p.v - P[i - 1].v : 0;
    hl.style.display = ''; hl.setAttribute('x1', x(i)); hl.setAttribute('x2', x(i)); dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(p.v));
    tip.style.display = ''; tip.style.left = (x(i) + 180 > W ? x(i) - 170 : x(i) + 14) + 'px'; tip.style.top = Math.max(0, y(p.v) - 30) + 'px';
    tip.innerHTML = `<span class="mu">${new Date(p.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}${p.est ? ', estimated' : ''}</span><b>${R.t} · ${R.lp} LP</b>${i ? `<span class="${d < 0 ? 'loss' : 'win'}">${sg(d)} LP</span>` : ''}`;
  };
  svg.onmouseleave = () => { tip.style.display = 'none'; hl.style.display = 'none'; dot.setAttribute('cx', x(P.length - 1)); dot.setAttribute('cy', y(P[P.length - 1].v)); };
}

/* ================= Game ================= */
let gT = 0, qSec = 0, dLeft = 30, liveSec = 0, dAsk = false, locked = false, accepted = false, fLeft = 10, accT = 0, dodgeT = 0;
const DEMO = [['closed', 'Closed'], ['idle', 'No game'], ['queue', 'Queue'], ['found', 'Found'], ['draft', 'Draft'], ['live', 'Live']];
function vGame() {
  afterFns.push(() => $('#page').classList.add('gpad'));
  const demo = `<div class="demo" role="group" aria-label="Demo states"><span>DEMO</span>${DEMO.map(([k, t]) => `<button data-a="gstate" data-v="${k}" aria-pressed="${S.game === k}">${t}</button>`).join('')}</div>`;
  const body = { closed: gClosed, starting: gStarting, idle: gIdle, queue: gQueue, found: gQueue, draft: gDraft, live: gLive }[S.game]();
  return body + demo;
}
const gClosed = () => `<div class="stage"><div class="empty">${ic('power').replace('class="i"', 'class="i" style="width:40px;height:40px;color:var(--ac2)"')}<h2>League is closed</h2><p>Start the client to find a match.</p><button class="btn pri lg" data-a="start" style="margin-top:8px">Start client</button></div></div>`;
const gStarting = () => `<div class="stage"><div class="empty"><div class="spin" style="width:34px;height:34px;border-width:3px"></div><h2>League is starting</h2></div></div>`;
function gIdle() {
  const roles = ['400', '420', '440'].includes(S.queue);
  return `<div class="stage"><section class="fm" aria-label="Find a match"><h2>Find a match</h2>
  ${seg('queue', QUEUES, S.queue, 'Queue')}
  ${roles ? `<div class="roles">${(S.pos[0] === 'FILL' ? [0] : [0, 1]).map((i) => `<div class="rw"><button class="rb" data-a="role" data-v="${i}" aria-haspopup="dialog" aria-label="${i ? 'Secondary' : 'Primary'} role: ${posName(S.pos[i])}">${role(posName(S.pos[i]))}</button><small>${posName(S.pos[i])}</small></div>`).join('')}</div>` : '<div style="height:24px"></div>'}
  <div class="go"><button class="btn pri lg" data-a="find" style="width:220px">Find match</button></div>
  <div class="autos">${autos()}</div>
  </section></div>`;
}
function autos() {
  return `${sw('accept', 'Auto accept')}
  ${[['autoPick', 'picks', 'Auto pick'], ['autoBan', 'bans', 'Auto ban']].map(([k, L, t]) => `<div class="opt ${S.opt[k] ? '' : 'off'}"><div><b id="o-${k}">${t}</b></div><div class="slots">${[0, 1, 2].map((i) => `<button class="slot" data-a="cslot" data-v="${L}:${i}" data-cpk aria-label="${t} ${i + 1}: ${S[L][i] ? cname(S[L][i]) : 'empty'}" ${S[L][i] ? `data-tip="${esc(cname(S[L][i]))}"` : ''}>${S[L][i] ? ch(S[L][i], 46) : ic('plus')}<span class="n">${i + 1}</span></button>`).join('')}</div><button class="sw" role="switch" aria-checked="${S.opt[k]}" aria-labelledby="o-${k}" data-a="opt" data-v="${k}"></button></div>`).join('')}`;
}
function gQueue() {
  const f = S.game === 'found';
  afterFns.push(focusFound);
  return `${f ? '' : `<div class="stage"><div class="qv"><div class="ring q"><span class="wave"></span><span class="wave"></span><svg viewBox="0 0 220 220"><circle class="tr" cx="110" cy="110" r="106"/><circle class="pr" cx="110" cy="110" r="106" pathLength="691"/></svg><span class="tm num" id="qt">${mmss(qSec)}</span></div>
    <h2>In queue</h2><span class="mu">${QUEUES.find((q) => q[0] === S.queue)[1]} · Estimated 1:45</span><button class="btn" data-a="cancel" style="margin-top:14px">Cancel</button>
    <div class="qa2"><b id="o-acq">Auto accept</b><button class="sw" role="switch" aria-checked="${S.opt.accept}" aria-labelledby="o-acq" data-a="opt" data-v="accept"></button></div></div></div>`}
    ${f ? `<div class="found" role="dialog" aria-modal="true" aria-label="Match found"><div class="box"><h2>Match found</h2><div class="ring"><svg viewBox="0 0 250 250"><circle class="tr" cx="125" cy="125" r="120"/><circle class="pr" id="fr" cx="125" cy="125" r="120" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100 - (fLeft / 10) * 100}"/></svg>
    <button class="acc-btn ${accepted ? 'ok' : ''}" data-a="accept" ${accepted ? 'aria-label="Accepted"' : ''}>${accepted ? ic('check').replace('class="i"', 'class="i" style="width:46px;height:46px;stroke-width:2.6"') : 'Accept'}</button></div><span class="mu" role="status">${accepted ? 'Waiting for the other players' : S.opt.accept ? 'Auto accept is on' : '10 seconds to accept'}</span></div></div>` : ''}`;
}
function focusFound() { const b = $('.found .acc-btn'); if (b && !b.classList.contains('ok')) { $('#side').inert = true; b.focus(); } else $('#side').inert = false; }
function gDraft() {
  const D = DRAFT, low = dLeft <= 8;
  const slot = (p, i, en) => {
    const c = p.champ || p.intent, mine = p.me;
    const cnts = en && p.champ ? beaters(p.champ) : [];
    const nm = en ? `<span class="nm"><b>${p.champ ? cname(p.champ) : 'Picking…'}</b><small>${p.champ ? posName(CH[p.champ][1]) : ''}</small></span>` : `<span class="nm"><b>${esc(p.name)}${mine ? ' <span class="tag ac">You</span>' : ''}</b><small>${c ? cname(c) + (p.champ ? '' : ' · hovering') : 'Picking…'}</small></span>`;
    const cn = en ? `<span class="cnt" aria-label="Counters">${cnts.map((k) => `<button data-a="sel-sugg" data-v="${k}" aria-label="Pick ${esc(cname(k))}" data-tip="${esc(cname(k))} beats ${esc(cname(p.champ))}">${ch(k, 30)}</button>`).join('')}</span>` : '<span></span>';
    return en ? `<div class="slotr">${cn}${nm}${ch(p.champ, 54)}<span></span></div>`
      : `<div class="slotr ${mine ? 'me' : ''} ${mine && locked ? 'lock' : ''}">${role(posName(p.pos))}${ch(c, 54, p.champ ? '' : 'intent')}${nm}<span></span></div>`;
  };
  const sel = DRAFT.sel || D.my[2].champ || D.my[2].intent || 'Ahri', st = STATS.Ahri;
  return `<div class="dr"><section class="card strip" aria-label="Champion select">
    <div class="bans" aria-label="Your bans">${D.bansA.map((b) => `<span ${b ? `data-tip="Banned: ${esc(cname(b))}"` : ''}>${ch(b, 36, 'ban')}</span>`).join('')}</div>
    <div class="dtm"><div class="dring ${low ? 'low' : ''}"><svg viewBox="0 0 64 64"><circle class="tr" cx="32" cy="32" r="29"/><circle class="pr" id="dr" cx="32" cy="32" r="29" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100 - (dLeft / 30) * 100}"/></svg><b id="dl" role="timer">${dLeft}</b></div>
      <button class="dodge ${dAsk ? 'ask' : ''}" data-a="dodge">${dAsk ? 'Confirm dodge' : 'Dodge'}</button></div>
    <div class="bans e" aria-label="Enemy bans">${D.bansE.map((b) => `<span ${b ? `data-tip="Banned: ${esc(cname(b))}"` : ''}>${ch(b, 36, 'ban')}</span>`).join('')}</div></section>
  <div class="teams"><section class="card" aria-label="Your team"><div class="ch2"><h2>Your team</h2></div>${D.my.map((p, i) => slot(p, i)).join('')}</section>
    <section class="card en" aria-label="Enemy team"><div class="ch2"><h2 style="text-align:right">Enemy</h2></div>${D.their.map((p, i) => slot(p, i, true)).join('')}</section></div>
  <div class="lower"><section class="card" aria-label="Suggestions"><div class="ch2"><h2>Suggestions</h2><span class="mu" style="font-size:12px">vs Talon</span></div>
      <div class="sug">${SUGG.map(([k, wr, g, you]) => `<button class="sg" data-a="sel-sugg" data-v="${k}" aria-pressed="${sel === k}">${ch(k, 40)}<b>${cname(k)}</b><span class="l"><span>vs Opp</span><b>${wr}%</b></span><span class="l"><span>You</span><b>${you}%</b></span><span class="l"><span>Games</span><b>${g}</b></span></button>`).join('')}</div></section>
    <section class="card" aria-label="Runes"><div class="ch2"><h2>Runes · ${cname(sel)}</h2><button class="btn sm ${DRAFT.imp === sel ? '' : 'pri'}" data-a="import">${DRAFT.imp === sel ? ic('check') + 'Imported' : 'Import'}</button></div>
      ${runes(st.runes)}<div class="row" style="margin-top:14px"><span class="mu" style="font-size:12px;width:52px">Spells</span>${st.spells.map(spell).join('')}</div></section>
    <section class="card mix" aria-label="Team check"><div class="ch2" style="margin:0"><h2>Team check</h2></div>
      <div><div class="row" style="justify-content:space-between"><small>Damage</small><small>48% AD · 52% AP</small></div><div class="dmg"><i style="width:48%;background:#FB923C"></i><i style="width:52%;background:#60A5FA"></i></div></div>
      <div class="row" style="justify-content:space-between"><small>Frontline</small><span class="pips">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < 2 ? 'f' : ''}"></i>`).join('')}</span></div>
      <div class="row" style="justify-content:space-between"><small>Engage</small><span class="pips">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < 3 ? 'f' : ''}"></i>`).join('')}</span></div></section></div></div>`;
}
const BEAT = { Talon: ['Galio', 'Malzahar', 'Lissandra'], Sejuani: ['Lillia', 'Kindred', 'Graves'], Kaisa: ['Caitlyn', 'Draven', 'Varus'], Garen: ['Vayne', 'Quinn', 'Teemo'] };
const beaters = (k) => BEAT[k] ?? ['Galio', 'Annie', 'Vex'];
/* Live: wie u.gg, eine breite Zeile pro Spieler mit Zaubern, Runen, Rang, Werten und Form */
const KEYS = { TOP: [8010, 8000, 8400], JUNGLE: [8128, 8100, 8000], MIDDLE: [8112, 8100, 8200], BOTTOM: [8021, 8000, 8100], UTILITY: [8439, 8400, 8300] };
function liveP(p, i) {
  const [k, name, t, d, wr, games, pos, isMe] = p, r = rng(31 + i * 7), K = KEYS[pos];
  const g = 80 + Math.floor(r() * 300), w = Math.round((g * wr) / 100);
  return { i, k, name, t, d, wr, games, pos, isMe, hid: !name, lp: Math.floor(r() * 100), lvl: 30 + Math.floor(r() * 500), g, w,
    cwr: 44 + Math.floor(r() * 20), kda: [4 + r() * 5, 3 + r() * 4, 4 + r() * 9], mast: Math.round(games * (8000 + r() * 4000)),
    form: Array.from({ length: 10 }, () => r() < wr / 100), spells: SPELLS[pos], key: K[0], prim: K[1], sec: K[2] };
}
const LV0 = [[2, 1, 3, 98], [3, 2, 6, 71], [4, 1, 6, 104], [3, 1, 2, 112], [0, 2, 9, 14], [2, 2, 1, 96], [3, 3, 2, 68], [2, 3, 1, 101], [1, 2, 2, 95], [0, 0, 3, 18]];
const LVL0 = [10, 9, 11, 9, 7, 9, 8, 10, 8, 7];
function liveNow(i) {
  const f = liveSec / 754, [k, d, a, cs] = LV0[i];
  return { k: Math.floor(k * f), d: Math.floor(d * f), a: Math.floor(a * f), cs: Math.floor(cs * f), lvl: Math.min(18, Math.floor(LVL0[i] * Math.sqrt(f))) };
}
function liveSum() {
  const P = Array.from({ length: 10 }, (_, i) => liveNow(i)), bk = P.slice(0, 5).reduce((s, x) => s + x.k, 0), rk = P.slice(5).reduce((s, x) => s + x.k, 0);
  const me = P[2], op = P[7], min = liveSec / 60;
  return { P, bk, rk, me, op, min, kp: Math.round(((me.k + me.a) / Math.max(1, bk)) * 100), gold: Math.round(500 + liveSec * 2.1 + me.k * 300 + me.a * 150 + me.cs * 21), vis: Math.round(min * 0.9) };
}
function livePanel() {
  const L = liveSum(), m = L.me, o = L.op, mn = Math.max(1, L.min);
  const vs = (t, a, b, lo = false) => { const sum = a + b || 1, good = lo ? a <= b : a >= b; return `<div class="vsr"><span class="${good ? 'win' : ''}">${a}</span><div><small>${t}</small><span class="vsb"><i style="width:${(a / sum) * 100}%"></i><i style="width:${(b / sum) * 100}%"></i></span></div><span class="${good ? '' : 'loss'}">${b}</span></div>`; };
  const tile = (t, v, x = '') => `<div class="lst"><small>${t}</small><b>${v}</b>${x ? `<small>${x}</small>` : ''}</div>`;
  return [`<section class="card lsc" aria-label="Score"><div class="lsk"><b class="bl">${L.bk}</b><span>Kills</span><b class="rd">${L.rk}</b></div>
      <div class="lob">${[['Towers', 2, 1], ['Dragons', 1, 0], ['Grubs', 2, 1]].map(([t, a, b]) => `<span><b class="bl">${a}</b><small>${t}</small><b class="rd">${b}</b></span>`).join('')}</div></section>
    <section class="card" aria-label="You"><div class="ch2"><h2>You</h2><span class="mu" style="font-size:12px">${ch('Ahri', 22)} Level ${m.lvl}</span></div>
      <div class="lsg">${tile('KDA', `${m.k}/${m.d}/${m.a}`, ((m.k + m.a) / Math.max(1, m.d)).toFixed(1) + ' ratio')}${tile('CS/min', (m.cs / mn).toFixed(1), m.cs + ' CS')}${tile('Kill part.', L.kp + '%')}${tile('Gold', (L.gold / 1000).toFixed(1) + 'k')}${tile('Vision', L.vis)}${tile('Level', m.lvl)}</div></section>`,
    `<section class="card lvs" aria-label="Against your lane opponent"><div class="ch2"><h2>vs ${ch('Talon', 22)} Talon</h2></div>
      ${vs('CS/min', +(m.cs / mn).toFixed(1), +(o.cs / mn).toFixed(1))}${vs('Kills', m.k, o.k)}${vs('Deaths', m.d, o.d, true)}${vs('Assists', m.a, o.a)}${vs('Level', m.lvl, o.lvl)}${vs('Vision', L.vis, Math.max(0, L.vis - 2))}</section>`];
}
function liveTick() {
  const L = liveSum();
  $$('.pc2 [data-lv]').forEach((e) => { const x = L.P[+e.dataset.lv]; e.innerHTML = `<b>${x.k}/${x.d}/${x.a}</b><span>${x.cs} CS</span><span>Lv ${x.lvl}</span>`; });
  $$('.pc2 [data-lvb]').forEach((e) => (e.textContent = L.P[+e.dataset.lvb].lvl));
  const a = $('#lpa'), b = $('#lpb'); if (a) { const [x, y] = livePanel(); a.innerHTML = x; b.innerHTML = y; }
}
const liveStats = (P, g, kda) => `<div class="ps"><div class="wl"><span class="win">${P.w}W</span><span class="bar2"><i style="width:${P.wr}%"></i></span><span class="loss">${g - P.w}L</span></div><small><b class="${P.wr >= 50 ? 'win' : 'loss'}">${P.wr}%</b> ranked</small></div>
        <div class="ps"><div class="pcs"><b class="${P.cwr >= 50 ? 'win' : 'loss'}">${P.cwr}%</b><small>${P.games} games</small></div><small><b style="color:var(--tx)">${kda}</b> KDA on ${esc(cname(P.k))}</small></div>
        <span class="form">${P.form.map((x) => `<i class="${x ? 'w' : ''}"></i>`).join('')}</span>`;
function livePerks(P) {
  // Runenseite passend zum Hauptbaum und Nebenbaum des Spielers
  const tp = TREES.find((t) => t.id === P.prim), ts = TREES.find((t) => t.id === P.sec), n = P.i ?? 0;
  const SH = { TOP: [5005, 5008, 5001], JUNGLE: [5005, 5008, 5001], MIDDLE: [5008, 5008, 5001], BOTTOM: [5005, 5008, 5001], UTILITY: [5008, 5008, 5001] }[P.pos];
  if (!tp || !ts) return { perks: [P.key, P.prim, P.prim, P.prim, P.sec, P.sec], shards: SH };
  const pick = (sl, j) => sl.runes[(n + j) % sl.runes.length].id;
  return { perks: [P.key, pick(tp.slots[1], 0), pick(tp.slots[2], 1), pick(tp.slots[3], 2), pick(ts.slots[1], 0), pick(ts.slots[2 + (n % 2)], 1)], shards: SH };
}
function gLive() {
  const card = (P) => {
    const g = P.g, kda = ((P.kda[0] + P.kda[2]) / P.kda[1]).toFixed(2), fl = S.lopen === P.k, rp = livePerks(P);
    return `<div class="pc2 ${P.isMe ? 'me' : ''} ${P.hid ? 'hid' : ''} ${fl ? 'fl' : ''}" data-k="${P.k}" data-a="lopen" data-v="${P.k}" role="button" tabindex="0" aria-pressed="${fl}" aria-label="${P.hid ? 'Hidden player' : esc(P.name)}, ${cname(P.k)}">
      ${P.isMe ? '<span class="youb">You</span>' : ''}<div class="pin">
      <div class="pf">
        <div class="part"><img src="${DD}/cdn/img/champion/loading/${P.k}_0.jpg" alt="" loading="lazy" onerror="this.src='${splash(P.k)}'"></div>
        <div class="pt"><span class="lch">${ch(P.k, 60)}<span class="lv2" data-lvb="${P.i}">${liveNow(P.i).lvl}</span></span><span class="lsp">${P.spells.map(spell).join('')}</span><span class="lrn"><span class="k">${rune(P.key)}</span><span class="s">${rune(P.sec)}</span></span></div>
        <div class="pn"><b>${P.hid ? 'Hidden player' : esc(P.name)}</b><small>${cname(P.k)}<span class="prl"> · ${role(posName(P.pos))}${posName(P.pos)}</span></small></div>
        <div class="plv" data-lv="${P.i}"></div>
        <div class="pk">${P.hid ? crest(-1, 38) + '<span><b class="mu">Unknown</b><small>Hidden by Riot</small></span>' : `${crest(P.t, 38)}<span><b style="color:${TIERC[P.t]}">${TIERS[P.t]} ${DIV[P.d]}</b><small>${P.lp} LP · Lv ${P.lvl}</small></span>`}</div>
        ${P.hid ? liveStats({ ...P, w: 1, wr: 50, cwr: 50, games: 1, form: Array(10).fill(0) }, 1, '1.00').replace(/class="(ps|form)/g, 'style="visibility:hidden" class="$1') : liveStats(P, g, kda)}
      </div>
      <div class="pb" ${fl ? '' : 'inert'}>
        <div class="pbh">${esc(cname(P.k))}<span class="row" style="gap:4px">${P.spells.map(spell).join('')}</span></div>
        <div class="pbr"><span class="key">${rune(rp.perks[0])}</span><span class="rg">${rp.perks.slice(1, 4).map(rune).join('')}</span></div>
        <div class="pbr sm"><span class="rg">${rp.perks.slice(4, 6).map(rune).join('')}</span><i class="dv"></i><span class="rg sh">${rp.shards.map(rune).join('')}</span></div>
        ${P.hid ? '<p class="mu" style="font-size:12.5px">Hidden by Riot</p>' : `<dl class="lxd"><div><dt>KDA</dt><dd>${P.kda.map((x) => x.toFixed(1)).join('/')}</dd></div><div><dt>Games</dt><dd>${P.games}</dd></div><div><dt>Win rate</dt><dd class="${P.cwr >= 50 ? 'win' : 'loss'}">${P.cwr}%</dd></div></dl>`}
        ${P.hid ? '' : `<button class="btn sm" data-a="openp" data-v="${esc(P.name)}">${ic('profile')}Profile</button>`}
      </div></div></div>`;
  };
  const team = (c, L) => `<div class="lteam ${c}">${L.map((p, i) => card(liveP(p, i + (c === 'red' ? 5 : 0)))).join('')}</div>`;
  afterFns.push(liveTick);
  return `<div class="lv"><div class="lvt"><span class="row" style="gap:10px"><b>Ranked Solo/Duo</b><span class="mu">Summoner's Rift</span></span><b class="num" id="lt" style="font:700 20px var(--title)">${mmss(liveSec)}</b></div>
  ${team('blue', LIVE.blue)}<aside class="lpn a" id="lpa" aria-label="Score and your stats"></aside>${team('red', LIVE.red)}<aside class="lpn b" id="lpb" aria-label="Against your lane opponent"></aside></div>`;
}
/* Spielablauf im Demo */
function setGame(g) {
  clearInterval(gT); clearTimeout(gT); clearTimeout(accT); clearTimeout(dodgeT); S.game = g; dAsk = false;
  if (g === 'queue') { qSec = 0; gT = setInterval(() => { qSec++; const e = $('#qt'); if (e) e.textContent = mmss(qSec); if (qSec === 6) { setGame('found'); if (S.view === 'game') render(false); } }, 1000); }
  if (g === 'found') {
    accepted = false; fLeft = 10;
    gT = setInterval(() => { fLeft--; const r = $('#fr'); if (r) r.style.strokeDashoffset = 100 - (fLeft / 10) * 100; const st = $('.found [role=status]'); if (st && !accepted && !S.opt.accept) st.textContent = `${fLeft} seconds to accept`; if (S.opt.accept && fLeft === 9 && !accepted) doAccept(); if (fLeft <= 0) { clearInterval(gT); if (!accepted) { toast('Match declined'); setGame('idle'); if (S.view === 'game') render(false); } } }, 1000);
  }
  if (g === 'draft') {
    dLeft = 30; locked = false; DRAFT.my[2].champ = null; DRAFT.their[2].champ = null; DRAFT.their[4].champ = null; DRAFT.sel = null;
    gT = setInterval(() => {
      dLeft = Math.max(0, dLeft - 1);
      const e = $('#dl'), r = $('#dr');
      if (e) { e.textContent = dLeft; r.style.strokeDashoffset = 100 - (dLeft / 30) * 100; e.closest('.dring').classList.toggle('low', dLeft <= 8); }
      if (dLeft === 26) { DRAFT.their[2].champ = 'Syndra'; if (S.view === 'game') render(false); }
      if (dLeft === 22 && S.opt.autoPick && !locked) { const taken = [...DRAFT.my, ...DRAFT.their].map((p) => p.champ); const k = S.picks.find((x) => x && !DRAFT.bansA.includes(x) && !DRAFT.bansE.includes(x) && !taken.includes(x)); if (k) { DRAFT.my[2].champ = k; locked = true; toast(`Picked ${cname(k)}`, 'check'); if (S.view === 'game') render(false); } }
      if (dLeft === 16) { DRAFT.their[4].champ = 'Lulu'; if (S.view === 'game') render(false); }
      if (dLeft === 0) { setGame('live'); if (S.view === 'game') render(); }
    }, 1000);
  }
  if (g === 'live') { liveSec = 754; gT = setInterval(() => { liveSec++; const e = $('#lt'); if (e) e.textContent = mmss(liveSec); if (liveSec % 5 === 0) liveTick(); }, 1000); }
  if (g === 'starting') gT = setTimeout(() => { setGame('idle'); if (S.view === 'game') render(); }, 1800);
}
function doAccept() { if (accepted) return; accepted = true; const b = $('.found .acc-btn'); if (b) { b.classList.add('ok'); b.setAttribute('aria-label', 'Accepted'); b.innerHTML = ic('check').replace('class="i"', 'class="i" style="width:46px;height:46px;stroke-width:2.6"'); $('.found [role=status]').textContent = 'Waiting for the other players'; $('#side').inert = false; } accT = setTimeout(() => { if (S.game === 'found' && accepted) { setGame('draft'); if (S.view === 'game') render(); } }, 1400); }

/* ================= Profil ================= */
function vProfile() {
  const a = S.prof ?? me(), M = MATCHES, own = !S.prof || ACC.includes(S.prof);
  const W = M.filter((m) => m.win).length, K = M.reduce((s, m) => [s[0] + m.k, s[1] + m.d, s[2] + m.a], [0, 0, 0]);
  const champs = Object.entries(M.reduce((o, m) => { const c = (o[m.champ] ??= { g: 0, w: 0, k: 0, d: 0, a: 0, cs: 0 }); c.g++; c.w += m.win; c.k += m.k; c.d += m.d; c.a += m.a; c.cs += m.cs / (m.dur / 60); return o; }, {})).sort((x, y) => y[1].g - x[1].g);
  const FL = M.filter((m) => (S.pq === 'all' || m.queue === S.pq) && (S.pc === 'all' || m.champ === S.pc)), L = FL.slice(0, S.shown);
  const C = 2 * Math.PI * 36, wr = pct(W, M.length);
  afterFns.push(() => { const d = $('.donut .pr'); if (d) requestAnimationFrame(() => (d.style.strokeDashoffset = C * (1 - wr / 100))); });
  const head = `<div class="ph"><span style="position:relative">${av(a.icon, 92, 'rgd')}<span class="lvl">${a.level}</span></span><div class="sp"><h1>${esc(a.name)} <small>#${esc(a.tag)}</small></h1><div class="row" style="margin-top:6px"><span class="tag">${a.region ?? 'EUW'}</span>${own ? '<span class="tag ac">Your account</span>' : ''}<span class="mu" style="font-size:12.5px">Updated 2 min ago</span></div></div>
    <button class="btn" data-a="refresh">${ic('refresh')}Refresh</button></div>`;
  if (S.ptab === 'champs') {
    const sorted = [...champs].sort((x, y) => S.csort === 'n' ? cname(x[0]).localeCompare(cname(y[0])) : S.csort === 'w' ? y[1].w / y[1].g - x[1].w / x[1].g : S.csort === 'k' ? (y[1].k + y[1].a) / Math.max(1, y[1].d) - (x[1].k + x[1].a) / Math.max(1, x[1].d) : y[1].g - x[1].g);
    const th = (k, t) => `<button class="th2 ${S.csort === k ? 'on' : ''}" data-a="csort" data-v="${k}" aria-pressed="${S.csort === k}">${t}${S.csort === k ? ' ↓' : ''}</button>`;
    return `${head}<section class="card" aria-label="All champions"><div class="ch2"><button class="btn sm" data-a="ptab" data-v="matches">${ic('left')}Back</button><h2>All champions</h2></div>
      <div class="tr hd" style="grid-template-columns:36px minmax(0,1fr) 90px 90px 90px 90px;padding:7px 8px">${'<span></span>'}${th('n', 'Champion')}${th('g', 'Games')}${th('w', 'Win rate')}${th('k', 'KDA')}<span class="th2">CS/min</span></div>
      <div class="in2">${sorted.map(([k, c]) => `<div class="tr" style="grid-template-columns:36px minmax(0,1fr) 90px 90px 90px 90px;padding:7px 8px">${ch(k, 32)}<b class="n">${cname(k)}</b><span>${c.g}</span><span class="${pct(c.w, c.g) >= 50 ? 'win' : 'loss'}">${pct(c.w, c.g)}%</span><span>${((c.k + c.a) / Math.max(1, c.d)).toFixed(2)}</span><span>${(c.cs / c.g).toFixed(1)}</span></div>`).join('')}</div></section>`;
  }
  const rkc = (t, tier, div, lp, w, l) => `<section class="card rkc" aria-label="${t}">${crest(tier, 56)}<div><small>${t}</small><b>${tier < 0 ? 'Unranked' : `${TIERS[tier]} ${DIV[div]}`}</b>${tier < 0 ? '' : `<small>${lp} LP</small>`}</div>${tier < 0 ? '' : `<div class="wrp"><b class="${pct(w, w + l) >= 50 ? 'win' : 'loss'}">${pct(w, w + l)}%</b><small>${w}W ${l}L</small></div>`}</section>`;
  return `${head}<div class="pg"><div class="col">
    ${rkc('Ranked Solo', a.tier, a.div, a.lp, a.w, a.l)}${a.flex ? rkc('Ranked Flex', a.flex[0], a.flex[1], a.flex[2], 31, 26) : rkc('Ranked Flex', -1)}
    <section class="card" aria-label="Last ${M.length} games"><div class="ch2"><h2>Last ${M.length} games</h2></div><div class="l20"><div class="donut"><svg viewBox="0 0 86 86" width="86" height="86"><circle cx="43" cy="43" r="36" fill="none" stroke="var(--losss)" stroke-width="8"/><circle class="pr" cx="43" cy="43" r="36" fill="none" stroke="var(--win)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg><b><span data-count="${wr}" data-suf="%">${wr}%</span></b></div>
      <dl><dt>KDA</dt><dt>Kill part.</dt><dt>CS/min</dt><dd>${((K[0] + K[2]) / K[1]).toFixed(2)}</dd><dd>${Math.round(M.reduce((x, m) => x + m.kp, 0) / M.length)}%</dd><dd>${(M.reduce((x, m) => x + m.cs / (m.dur / 60), 0) / M.length).toFixed(1)}</dd></dl></div>
      <div class="streak">${M.slice().reverse().map((m, i) => `<i class="${m.win ? 'w' : ''}" style="--i:${i}" data-tip="${m.win ? 'Win' : 'Loss'} · ${cname(m.champ)}"></i>`).join('')}</div></section>
    <section class="card" aria-label="Champions"><div class="ch2"><h2>Champions</h2><button class="btn sm" data-a="ptab" data-v="champs" aria-label="All champions">All</button></div><div class="cl">${champs.slice(0, 5).map(([k, c]) => `<button class="cr" data-a="pc" data-v="${k}">${ch(k, 36)}<span><b>${cname(k)}</b><small>${c.g} games · ${((c.k + c.a) / Math.max(1, c.d)).toFixed(1)} KDA</small></span><span class="r"><b class="${pct(c.w, c.g) >= 50 ? 'win' : 'loss'}">${pct(c.w, c.g)}%</b></span></button>`).join('')}</div></section>
    <section class="card" aria-label="Played with"><div class="ch2"><h2>Played with</h2></div><div class="cl">${DUOS.map((d) => `<button class="cr" data-a="openp" data-v="${d.name}">${av(d.icon, 36)}<span><b>${d.name} <span class="mu2">#${d.tag}</span></b><small>${d.g} games together</small></span><span class="r"><b class="${pct(d.w, d.g) >= 50 ? 'win' : 'loss'}">${pct(d.w, d.g)}%</b></span></button>`).join('')}</div></section>
  </div>
  <section aria-label="Matches"><div class="filters"><select class="sel" data-a="pq" aria-label="Queue"><option value="all">All queues</option>${['Ranked Solo/Duo', 'Ranked Flex', 'Normal Draft'].map((q) => `<option ${S.pq === q ? 'selected' : ''}>${q}</option>`).join('')}</select>
    <select class="sel" data-a="pcs" aria-label="Champion"><option value="all">All champions</option>${champs.map(([k]) => `<option value="${k}" ${S.pc === k ? 'selected' : ''}>${cname(k)}</option>`).join('')}</select>
    ${S.pq !== 'all' || S.pc !== 'all' ? '<button class="btn ghost sm" data-a="pclear">Show all</button>' : ''}</div>
    <div class="ml in2" id="ml">${L.length ? L.map(matchRow).join('') : '<div class="card empty"><h2>No matches found</h2><button class="btn sm" data-a="pclear">Show all</button></div>'}</div>
    ${S.shown < FL.length ? '<div class="load"><button class="btn" data-a="more-m">Load more</button></div>' : ''}</section></div>`;
}
function matchRow(m) {
  const min = m.dur / 60, open = S.open === m.id;
  return `<article class="mr ${m.win ? 'w' : ''} ${open ? 'open' : ''}" data-id="${m.id}"><button class="mh" data-a="mopen" data-v="${m.id}" aria-expanded="${open}">
    <span class="st"></span>${ch(m.champ, 54)}
    <span class="res"><b class="${m.win ? 'win' : 'loss'}">${m.win ? 'Victory' : 'Defeat'}</b><small>${m.queue.replace('Ranked ', '')}</small><small>${Math.floor(min)} min · ${ago(m.at)}</small></span>
    <span class="kda"><b>${m.k} / <span class="loss">${m.d}</span> / ${m.a}</b><small>${((m.k + m.a) / Math.max(1, m.d)).toFixed(2)} KDA · ${(m.cs / min).toFixed(1)} CS/min</small></span>
    <span class="items"><span class="sp2">${m.spells.map(spell).join('')}</span>${m.items.map(item).join('')}</span>
    <span class="lp">${m.lp != null ? `<b class="${m.lp < 0 ? 'loss' : 'win'}">${sg(m.lp)} LP</b>` : '<b class="mu2">–</b>'}<small>${m.kp}% KP</small></span>
    <span class="chev">${ic('down')}</span></button>
    <div class="mb"><div>${open ? matchDetail(m) : ''}</div></div></article>`;
}
function matchDetail(m) {
  const tbl = (L, t, w) => `<div class="tt" role="table" aria-label="${t}"><div class="tr hd"><span></span><span>${t} <span class="${w ? 'win' : 'loss'}">${w ? 'Win' : 'Loss'}</span></span><span>KDA</span><span>Damage</span><span>CS</span></div>${L.map((p) => `<div class="tr ${p.me ? 'me' : ''}">${ch(p.champ, 28)}<span class="n" style="color:var(--tx)">${esc(p.me ? (S.prof ?? me()).name : p.name)}</span><span>${p.k}/${p.d}/${p.a}</span><span>${(p.dmg / 1000).toFixed(1)}k</span><span>${p.cs}</span></div>`).join('')}</div>`;
  const G = m.gold, W = 800, Hh = 140, mx = Math.max(1000, ...G.map(Math.abs));
  const pts = G.map((g, i) => `${(i / (G.length - 1)) * W},${Hh / 2 - (g / mx) * (Hh / 2 - 10)}`).join(' ');
  afterFns.push(() => { const p = $(`.mr[data-id="${m.id}"] .gl`); if (p && !S.opt.motion) { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.getBoundingClientRect(); p.style.transition = 'stroke-dashoffset 1s .2s var(--ease)'; p.style.strokeDashoffset = 0; } });
  return `<div class="mbi">${tbl(m.blue, 'Your team', m.win)}${tbl(m.red, 'Enemy team', !m.win)}
    <div class="gold"><h3 style="margin-bottom:6px">Gold difference</h3><svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${Hh / 2}" y2="${Hh / 2}" stroke="var(--line2)" stroke-dasharray="3 5"/><polyline class="gl" points="${pts}" fill="none" stroke="${m.win ? 'var(--win)' : 'var(--loss)'}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg></div>
    <div><h3 style="margin-bottom:8px">Skills</h3><div class="row" style="gap:4px;flex-wrap:wrap">${'QWEQQRQWQWRWWEEREE'.split('').map((s, i) => `<span class="tag ${s === 'R' ? 'ac' : ''}" style="width:26px;justify-content:center">${s}</span>`).join('')}</div></div>
    <div><h3 style="margin-bottom:8px">Runes</h3>${runes(STATS.Ahri.runes)}</div></div>`;
}

/* ================= Suche ================= */
function vSearch() {
  if (S.champ) return champPage(S.champ);
  afterFns.push(() => { const q = $('#sq'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } sdrop(); });
  return `<div class="shome"><h1>Find any <span>player</span> or <span>champion</span></h1>
  <div class="sbox"><div class="sq">${ic('search')}<input id="sq" placeholder="Name#Tag or champion" autocomplete="off" spellcheck="false" value="${esc(S.search)}" aria-label="Search players and champions"><select class="sel" aria-label="Server" style="height:40px"><option>EUW</option><option>EUNE</option><option>NA</option><option>KR</option></select></div><div id="sdrop"></div></div>
  <div class="recent">${RECENT.map((r) => r.champ ? `<button class="chipb" data-a="champ" data-v="${r.champ}">${ch(r.champ, 26)}${cname(r.champ)}</button>` : `<button class="chipb" data-a="openp" data-v="${r.name}">${av(r.icon, 26)}${r.name} <span class="mu2">#${r.tag}</span></button>`).join('')}</div></div>`;
}
function sdrop() {
  const q = S.search.trim().toLowerCase(), d = $('#sdrop'); if (!d) return;
  if (!q) { d.innerHTML = ''; return; }
  const pl = [...ACC, ...RECENT.filter((r) => r.name), ...DUOS].filter((p, i, A) => p.name.toLowerCase().includes(q.split('#')[0]) && A.findIndex((x) => x.name === p.name) === i).slice(0, 4);
  const cs = S.all.filter((c) => c.n.toLowerCase().replace(/[^a-z]/g, '').includes(q.replace(/[^a-z]/g, ''))).slice(0, 5);
  d.innerHTML = `<div class="sdrop" role="group" aria-label="Results">${pl.length ? '<div style="padding:6px 10px 4px;font-size:11.5px;font-weight:700;color:var(--mu2)">Players</div>' : ''}${pl.map((p) => `<button class="mi" data-a="openp" data-v="${esc(p.name)}">${av(p.icon, 30)}<span>${esc(p.name)} <span class="mu2">#${esc(p.tag)}</span><small>${p.tier != null ? rankTxt(p) : p.rank ?? 'EUW'}</small></span></button>`).join('')}
    ${!pl.length && q.includes('#') ? `<button class="mi" data-a="openp" data-v="${esc(S.search)}">${ic('search')}<span>Search ${esc(S.search)} on EUW</span></button>` : ''}
    ${cs.length ? '<div style="padding:8px 10px 4px;font-size:11.5px;font-weight:700;color:var(--mu2)">Champions</div>' : ''}${cs.map((c) => `<button class="mi" data-a="champ" data-v="${c.k}">${ch(c.k, 30)}<span>${esc(c.n)}<small>${posName(CH[c.k]?.[1])}</small></span></button>`).join('')}
    ${!pl.length && !cs.length && !q.includes('#') ? '<div class="mu" style="padding:14px">Nothing found. Players need their #tag.</div>' : ''}</div>`;
}
function champPage(k) {
  const st = { ...STATS.Ahri, ...(STATS[k] ?? {}) }, mine = ACC.filter((a) => a.tier >= 0).slice(0, 3);
  const mu = (L, good) => L.map(([c, w]) => `<div class="mu-r">${ch(c, 32)}<b>${cname(c)}</b><div class="bar"><i style="width:${(w - 40) * 5}%;background:${good ? 'var(--win)' : 'var(--loss)'}"></i></div><b class="${good ? 'win' : 'loss'}" style="text-align:right">${w}%</b></div>`).join('');
  return `<div class="chp-h">${ch(k, 96)}<div class="sp"><button class="btn ghost sm" data-a="sback" style="margin-left:-10px">${ic('left')}Search</button><h1>${esc(cname(k))}</h1><span class="mu">Emerald and above · EUW · ${st.games.toLocaleString('en')} games</span></div>
    ${seg('cpos', ROLES.slice(0, 5).map(([v, t]) => [v, t]), S.cpos, 'Role')}</div>
  <dl class="kpis in2"><div class="kpi"><dt>Win rate</dt><dd><span data-count="${st.wr}" data-dec="1" data-suf="%">${st.wr}%</span></dd></div><div class="kpi"><dt>Pick rate</dt><dd><span data-count="${st.pr}" data-dec="1" data-suf="%">${st.pr}%</span></dd></div><div class="kpi"><dt>Ban rate</dt><dd><span data-count="${st.br}" data-dec="1" data-suf="%">${st.br}%</span></dd></div><div class="kpi"><dt>Your games</dt><dd><span data-count="64">64</span> <small>58% win rate</small></dd></div></dl>
  <div class="cgrid">
    <section class="card" aria-label="Build"><div class="ch2"><h2>Build</h2><span class="mu" style="font-size:12px">Most common, completed items</span></div><div class="build">${st.items.map((id, i) => item(id) + (i < 5 ? `<span class="arr">${ic('right')}</span>` : '')).join('')}</div><div class="row" style="margin-top:14px"><span class="mu" style="font-size:12px;width:60px">Spells</span>${st.spells.map(spell).join('')}</div></section>
    <section class="card" aria-label="Runes"><div class="ch2"><h2>Runes</h2><button class="btn sm ${S.cimp === k ? '' : 'pri'}" data-a="cimport" data-v="${k}">${S.cimp === k ? ic('check') + 'Imported' : 'Import'}</button></div>${runes(st.runes)}</section>
    <section class="card" aria-label="Strong against"><div class="ch2"><h2>Strong against</h2></div><div class="mu-l">${mu(st.strong, true)}</div></section>
    <section class="card" aria-label="Weak against"><div class="ch2"><h2>Weak against</h2></div><div class="mu-l">${mu(st.weak, false)}</div></section>
    <section class="card" aria-label="Your accounts" style="grid-column:1/-1"><div class="ch2"><h2>Your accounts</h2></div><div class="cl" style="grid-template-columns:repeat(3,minmax(0,1fr))">${mine.map((a, i) => `<button class="cr" data-a="openp" data-v="${a.name}">${av(a.icon, 36)}<span><b>${esc(a.name)}</b><small>${[38, 17, 9][i]} games · ${[3.4, 2.9, 2.1][i]} KDA</small></span><span class="r"><b class="${[58, 53, 44][i] >= 50 ? 'win' : 'loss'}">${[58, 53, 44][i]}%</b></span></button>`).join('')}</div></section>
  </div>`;
}

/* ================= Einstellungen ================= */
function vSettings() {
  return `<div class="st"><div class="grid"><section class="card" aria-label="App"><h2>App</h2>${sw('autostart', 'Start with Windows')}${sw('tray', 'Keep running in the tray')}${sw('notify', 'Notify after a game')}${sw('update', 'Automatic updates')}
    <div class="opt"><div><b>Version 0.1.0</b><small id="upd">Up to date</small></div><button class="btn sm" data-a="check">Check now</button></div></section>
  <section class="card" aria-label="Game"><h2>Game</h2><div class="opt"><div><b>Riot Client</b><small>C:\\Riot Games\\Riot Client</small></div><button class="btn sm" data-a="toast" data-v="Riot Client found">Find again</button></div></section></div>
  <div class="grid"><section class="card" aria-label="Champion select"><h2>Champion select</h2>${autos()}</section>
  <section class="card" aria-label="Look"><h2>Look</h2>${sw('wall', 'Champion wallpaper')}${sw('motion', 'Reduce motion')}</section></div>
  <p class="legal">Tear isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.</p></div>`;
}

/* ================= Ebenen: Menüs, Dialoge, Palette, Toasts ================= */
const layer = $('#layer');
let lastFocus = null, dlgGen = 0;
function closeLayer() {
  const had = !!layer.innerHTML; dlgGen++; layer.innerHTML = ''; $('#win').inert = false;
  $$('[aria-expanded=true]:not(.mh)').forEach((e) => e.setAttribute('aria-expanded', 'false'));
  if (had && lastFocus?.isConnected) lastFocus.focus(); lastFocus = null;
}
function holdFocus() { if (!layer.innerHTML) lastFocus = document.activeElement; }
function popAt(html, el, cls = '', w = 0) {
  const r = el.getBoundingClientRect();
  holdFocus(); el.setAttribute?.('aria-expanded', 'true'); $('#tip').classList.remove('on');
  layer.innerHTML = `<div class="pop ${cls}" role="menu">${html}</div>`;
  const p = layer.firstElementChild, pw = w || p.offsetWidth, ph = p.offsetHeight;
  let x = r.left, y = r.bottom + 8;
  if (cls.includes('center')) x = r.left + r.width / 2 - pw / 2;
  if (cls.includes('above') || y + ph > innerHeight - 8) { y = r.top - ph - 8; p.style.transformOrigin = 'bottom left'; }
  if (cls.includes('right')) x = r.right - pw;
  p.style.left = Math.max(8, Math.min(x, innerWidth - pw - 8)) + 'px'; p.style.top = Math.max(8, y) + 'px';
  requestAnimationFrame(() => p.querySelector('input,button[aria-pressed=true],button')?.focus());
  return p;
}
function toast(t, icon = 'check') {
  $$('#toasts .toast').forEach((x) => { if (x.textContent === t) x.remove(); });
  const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = ic(icon) + esc(t);
  $('#toasts').append(el); setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 2600);
}
function dialog(html) { dlgGen++; holdFocus(); $('#win').inert = true; layer.innerHTML = `<div class="scrim" data-a="scrim"><div class="dlg" role="dialog" aria-modal="true">${html}</div></div>`; $('.dlg button.pri, .dlg button', layer)?.focus(); }
const STEPS = (cur, L) => `<div class="steps">${L.map((t, i) => `<div class="step ${i < cur ? 'ok' : i === cur ? 'now' : ''}"><span class="b">${i < cur ? ic('check') : ''}</span>${t}</div>`).join('')}</div>`;
function switchTo(id) {
  const a = accOf(id), L = ['Closing League', `Logging in as ${a.name}`, 'Starting League'];
  let s = 0;
  const step = () => {
    dialog(`<h2>Switching to ${esc(a.name)}</h2><p>Tear logs you in through the Riot Client. Your password stays with Riot.</p>${STEPS(s, L)}<div class="acts"><button class="btn ghost" data-a="close">Cancel</button></div>`);
    if (s < 3) { s++; const gen = dlgGen; setTimeout(() => { if (gen === dlgGen && $('.dlg')) step(); }, 900); } else { closeLayer(); S.active = id; S.sel = id; render(false); toast(`Now playing on ${a.name}`); }
  };
  step();
}
function addFlow(relog) {
  dialog(`<h2>${relog ? 'Log in again' : 'Add account'}</h2><p>Log in in the Riot Client and tick “Stay signed in”. Tear never asks for your password.</p><div class="row" style="margin-top:18px;gap:12px"><div class="spin"></div><span class="mu">Waiting for login</span></div><div class="acts"><button class="btn ghost" data-a="close">Cancel</button></div>`);
  const gen = dlgGen;
  setTimeout(() => {
    if (gen !== dlgGen || !$('.dlg')) return;
    if (relog) { const a = accOf(relog); a.expired = false; closeLayer(); render(false); toast(`${a.name} is logged in again`); return; }
    dialog(`<h2>Account found</h2><div class="row" style="margin:16px 0 0;gap:14px">${av(1234, 52, 'rgd')}<div><b style="font-size:16px">Sunburst <span class="mu2">#EUW</span></b><div class="mu">Level 54 · Gold II</div></div></div><div class="acts"><button class="btn ghost" data-a="close">Discard</button><button class="btn pri" data-a="saveacc">Save account</button></div>`);
  }, 1800);
}
/* Befehlspalette */
let palSel = 0;
function palette() {
  holdFocus(); $('#win').inert = true;
  layer.innerHTML = `<div class="scrim" data-a="scrim" style="background:rgba(4,4,7,.55)"></div><div class="pal" role="dialog" aria-modal="true" aria-label="Search"><div class="q">${ic('search')}<input id="pq" aria-label="Search players, champions, pages" placeholder="Search players, champions, pages" autocomplete="off"><kbd>Esc</kbd></div><div class="res" id="pres"></div></div>`;
  const i = $('#pq'); i.focus(); palSel = 0; palList();
  i.oninput = () => { palSel = 0; palList(); };
}
function palItems() {
  const q = ($('#pq')?.value ?? '').toLowerCase();
  const pages = NAV.map(([k, t, i]) => ({ g: 'Pages', a: 'nav', v: k, h: `${ic(i)}<span>${t}</span>`, t }));
  const accs = ACC.map((a) => ({ g: 'Accounts', a: a.id === S.active ? 'openp' : 'switch', v: a.id === S.active ? a.name : a.id, h: `${av(a.icon, 26)}<span>${esc(a.name)} <span class="mu2">#${a.tag}</span><small>${a.id === S.active ? 'Active · open profile' : 'Switch to this account'}</small></span>`, t: a.name }));
  const cs = S.all.map((c) => ({ g: 'Champions', a: 'champ', v: c.k, h: `${ch(c.k, 26)}<span>${esc(c.n)}</span>`, t: c.n }));
  const all = [...pages, ...accs, ...cs].filter((x) => !q || x.t.toLowerCase().includes(q));
  return q ? all.slice(0, 12) : [...pages, ...accs];
}
function palList() {
  const L = palItems(); let g = '';
  $('#pres').innerHTML = L.length ? L.map((x, i) => (x.g !== g ? `<div class="grp">${(g = x.g)}</div>` : '') + `<button class="mi ${i === palSel ? 'sel' : ''}" data-a="${x.a}" data-v="${esc(x.v)}" data-pal>${x.h}</button>`).join('') : '<div class="mu" style="padding:18px">Nothing found</div>';
  $('#pres .mi.sel')?.scrollIntoView({ block: 'nearest' });
}

/* ================= Ereignisse ================= */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-a]');
  if (!t) { if (!e.target.closest('.pop,.pal,.dlg')) closeLayer(); return; }
  const a = t.dataset.a, v = t.dataset.v;
  if (!t.closest('.pop,.pal,.dlg') && !['scrim'].includes(a) && layer.innerHTML && !t.hasAttribute('data-cpk') && a !== 'role') closeLayer();
  if (t.hasAttribute('data-pal') || t.closest('.pop')) closeLayer();
  switch (a) {
    case 'nav': go(v); break;
    case 'scrim': if (e.target === t) closeLayer(); break;
    case 'close': closeLayer(); break;
    case 'toast': toast(v); break;
    case 'palette': palette(); break;
    case 'collapse': S.col = !S.col; localStorage.setItem('tear2col', S.col ? '1' : ''); tip.classList.remove('on'); side(); setTimeout(() => { segs(); if (S.view === 'accounts') chart(accOf(S.sel)); }, 420); break;
    case 'opt': S.opt[v] = !S.opt[v]; save(); if (v === 'wall' || v === 'motion' || v === 'autoPick' || v === 'autoBan') render(false); else t.setAttribute('aria-checked', S.opt[v]); break;
    case 'switcher': {
      popAt(`${ACC.map((x) => `<button class="mi" data-a="${x.id === S.active ? 'close' : x.expired ? 'relogin' : 'switch'}" data-v="${x.id}">${av(x.icon, 30)}<span>${esc(x.name)} <span class="mu2">#${x.tag}</span><small>${x.expired ? 'Login expired' : rankTxt(x)}</small></span>${x.id === S.active ? `<span class="chk">${ic('check')}</span>` : ''}</button>`).join('')}<hr><button class="mi" data-a="add">${ic('plus')}<span>Add account</span></button><button class="mi" data-a="nav" data-v="accounts">${ic('accounts')}<span>Manage accounts</span></button>`, t, 'above', 0).style.width = t.offsetWidth + 'px';
      break;
    }
    // Accounts
    case 'sel': if (S.sel !== v) { S.sel = v; render(false); } break;
    case 'switch': e.stopPropagation(); switchTo(v); break;
    case 'relogin': e.stopPropagation(); addFlow(v); break;
    case 'add': addFlow(); break;
    case 'saveacc': closeLayer(); ACC.push({ id: 'a' + Date.now(), name: 'Sunburst', tag: 'EUW', region: 'EUW', icon: 1234, level: 54, tier: 3, div: 2, lp: 33, w: 41, l: 37, flex: null, last: NOW - H, main: 'Lux', color: '#38BDF8', today: null, hist: [] }); ACC.at(-1).hist = lpHistory(ACC.at(-1), 77); render(false); toast('Sunburst added'); break;
    case 'more': e.stopPropagation(); popAt(`<button class="mi" data-a="openp" data-v="${accOf(v).name}">${ic('profile')}<span>Profile</span></button><button class="mi" data-a="copyset" data-v="${v}">${ic('copy')}<span>Copy settings</span></button>${v === S.active ? '' : `<hr><button class="mi" data-a="remove" data-v="${v}" style="color:var(--loss)">${ic('trash')}<span>Remove</span></button>`}`, t, 'right'); break;
    case 'copyset': dialog(`<h2>Copy settings</h2><p>Copies key bindings and game settings from ${esc(accOf(v).name)} to the accounts you choose. They change at the next login.</p><div class="grid" style="gap:4px;margin-top:14px">${ACC.filter((x) => x.id !== v).map((x) => `<label class="mi" style="cursor:pointer"><input type="checkbox" checked style="accent-color:var(--ac);width:16px;height:16px"> ${av(x.icon, 26)}<span>${esc(x.name)}</span></label>`).join('')}</div><div class="acts"><button class="btn ghost" data-a="close">Cancel</button><button class="btn pri" data-a="docopy">Copy</button></div>`); break;
    case 'docopy': { const n = $$('.dlg input:checked').length; closeLayer(); toast(`Copying to ${n} account${n === 1 ? '' : 's'} at next login`); break; }
    case 'remove': dialog(`<h2>Remove ${esc(accOf(v).name)}?</h2><p>Tear forgets this account and its saved login. Your Riot account stays as it is.</p><div class="acts"><button class="btn ghost" data-a="close">Cancel</button><button class="btn pri" style="background:var(--loss);box-shadow:none" data-a="doremove" data-v="${v}">Remove</button></div>`); break;
    case 'doremove': { const i = ACC.findIndex((x) => x.id === v); const n = ACC[i].name; closeLayer(); const row = $(`.ar[data-id="${v}"]`); if (row) { row.style.transition = 'all .35s var(--ease)'; row.style.opacity = 0; row.style.transform = 'translateX(-20px)'; } setTimeout(() => { ACC.splice(i, 1); if (S.active === v) S.active = ACC[0].id; if (S.sel === v || !accOf(S.sel)) S.sel = S.active; render(false); toast(`${n} removed`); }, 320); break; }
    case 'q': S.q = v; render(false); break;
    // Game
    case 'gstate': setGame(v); render(); break;
    case 'start': setGame('starting'); render(); break;
    case 'queue': S.queue = v; save(); render(false); break;
    case 'role': {
      const i = +v;
      if ($('.rpk')) { const same = $('.rpk').dataset.i === v; closeLayer(); if (same) break; }
      const p = popAt(ROLES.filter(([k]) => !(i === 1 && k === 'FILL')).map(([k, n], j) => `<button data-a="setrole" data-v="${i}:${k}" aria-pressed="${S.pos[i] === k}" aria-label="${n}" data-tip="${n}" style="--i:${j}">${role(n)}</button>`).join(''), t.closest('.rw'), 'rpk center above'); p.dataset.i = v;
      t.setAttribute('aria-expanded', 'true'); p.setAttribute('role', 'dialog');
      break;
    }
    case 'setrole': { const [i, k] = v.split(':'); const P = [...S.pos]; if (k !== 'FILL' && P[1 - i] === k) P[1 - i] = P[i] === 'FILL' ? ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'].find((r) => r !== k) : P[i]; P[i] = k; S.pos = P; save(); render(false); break; }
    case 'cslot': {
      const [L, i] = v.split(':');
      if ($('.cpk')?.dataset.v === v) { closeLayer(); break; }
      const p = popAt(`<div class="cpq">${ic('search')}<input id="cq" placeholder="Search champions" autocomplete="off" aria-label="Search champions"></div><div class="cpg" id="cpg" role="group"></div>`, t, 'cpk');
      p.dataset.v = v; p.setAttribute('role', 'dialog');
      const fill = () => { const q = $('#cq').value.toLowerCase().replace(/[^a-z]/g, ''); const cur = S[L][i]; const list = S.all.filter((c) => c.n.toLowerCase().replace(/[^a-z]/g, '').includes(q)); $('#cpg').innerHTML = (cur ? `<button class="cpc" data-a="cpick" data-v="${v}:"><span class="ch" style="--s:42px">${ic('x')}</span><span>None</span></button>` : '') + list.map((c) => `<button class="cpc" data-a="cpick" data-v="${v}:${c.k}" aria-pressed="${c.k === cur}">${ch(c.k, 42)}<span>${esc(c.n)}</span></button>`).join(''); };
      fill(); $('#cq').oninput = fill; $('#cq').focus();
      $('#cq').onkeydown = (ev) => { if (ev.key === 'Enter') ev.preventDefault(), $$('#cpg .cpc').find((b) => !b.dataset.v.endsWith(':'))?.click(); };
      break;
    }
    case 'cpick': { const [L, i, k] = v.split(':'); const A = [...S[L]]; const j = A.indexOf(k); if (k && j >= 0) A[j] = null; A[+i] = k || null; S[L] = A; save(); closeLayer(); render(false); const s = $(`[data-v="${L}:${i}"]`); s?.classList.add('just'); s?.focus(); break; }
    case 'find': { t.innerHTML = '<span class="spin" style="border-top-color:#fff"></span>'; setTimeout(() => { setGame('queue'); render(); }, 450); break; }
    case 'cancel': setGame('idle'); render(); toast('Search cancelled', 'x'); break;
    case 'accept': if (!accepted) doAccept(); break;
    case 'dodge': if (!dAsk) { dAsk = true; render(false); clearTimeout(dodgeT); dodgeT = setTimeout(() => { if (dAsk) { dAsk = false; if (S.game === 'draft' && S.view === 'game') render(false); } }, 3000); } else { dAsk = false; setGame('idle'); render(); toast('You left champion select', 'x'); } break;
    case 'sel-sugg': DRAFT.sel = v; if (!DRAFT.my[2].champ) DRAFT.my[2].intent = v; render(false); break;
    case 'import': DRAFT.imp = DRAFT.sel || DRAFT.my[2].champ || DRAFT.my[2].intent; render(false); toast('Runes imported'); break;
    // Profil
    case 'openp': S.prof = ACC.find((x) => x.name === v) || (() => { const d = [...DUOS, ...RECENT].find((x) => x.name === v) || { name: v.split('#')[0], tag: v.split('#')[1] || 'EUW', icon: 588 }; return { id: 'g-' + d.name, name: d.name, tag: d.tag, icon: d.icon, level: 214, tier: 6, div: 1, lp: 12, w: 201, l: 176, flex: null, main: 'Viego', region: 'EUW' }; })(); if (S.prof.id === S.active) S.prof = null; S.ptab = 'matches'; S.pq = 'all'; S.pc = 'all'; S.shown = 8; S.open = null; go('profile', true); break;
    case 'refresh': { const i = $('.i', t); i.style.transition = 'transform .8s var(--ease)'; i.style.transform = 'rotate(360deg)'; setTimeout(() => toast('Profile updated'), 700); break; }
    case 'ptab': S.ptab = v; render(); break;
    case 'csort': S.csort = v; render(false); break;
    case 'pc': S.pc = v; render(false); break;
    case 'pclear': S.pq = 'all'; S.pc = 'all'; render(false); break;
    case 'lopen': { S.lopen = S.lopen === v ? null : v; $$('.pc2').forEach((x) => { const on = x.dataset.k === S.lopen; x.classList.toggle('fl', on); x.setAttribute('aria-pressed', on); $('.pb', x).inert = !on; }); break; break; }
    case 'mopen': { S.open = S.open === v ? null : v; const r = t.closest('.mr'); if (S.open) { $$('.mr.open').forEach((x) => { x.classList.remove('open'); }); $('.mb>div', r).innerHTML = matchDetail(MATCHES.find((m) => m.id === v)); requestAnimationFrame(() => { r.classList.add('open'); after(); }); } else r.classList.remove('open'); t.setAttribute('aria-expanded', !!S.open); break; }
    case 'more-m': { const ml = $('#ml'); for (let i = 0; i < 3; i++) ml.insertAdjacentHTML('beforeend', '<div class="skel" style="height:80px;border-radius:16px"></div>'); t.disabled = true; setTimeout(() => { S.shown += 4; render(false); }, 700); break; }
    // Suche
    case 'champ': S.champ = v; S.cpos = CH[v]?.[1] ?? 'MIDDLE'; go('search'); break;
    case 'sback': S.champ = null; render(); break;
    case 'cpos': S.cpos = v; render(false); break;
    case 'cimport': S.cimp = v; render(false); toast('Runes imported'); break;
    // Einstellungen
    case 'check': { t.innerHTML = '<span class="spin"></span>'; setTimeout(() => { t.textContent = 'Check now'; $('#upd').textContent = 'Up to date · checked just now'; toast('Tear is up to date'); }, 1200); break; }
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.a === 'pq') { S.pq = t.value === 'All queues' ? 'all' : t.value; render(false); }
  if (t.dataset.a === 'pcs') { S.pc = t.value; render(false); }
});
document.addEventListener('input', (e) => { if (e.target.id === 'sq') { S.search = e.target.value; sdrop(); } });
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); $('[data-a=collapse]').click(); return; }
  if ($('.dlg', layer) && e.key !== 'Escape' && e.key !== 'Tab') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('.pal') ? closeLayer() : palette(); return; }
  if (e.key === 'Escape') { if (layer.innerHTML) { closeLayer(); return; } if (S.view === 'search' && S.search) { S.search = ''; render(false); } return; }
  const box = $('.pop,.dlg,.pal', layer);
  if (box && e.key === 'Tab') {
    const F = $$('button:not([disabled]),input,select', box).filter((x) => x.offsetParent);
    if (F.length) { const i = F.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === F.length - 1) { e.preventDefault(); F[e.shiftKey ? F.length - 1 : 0].focus(); } }
    if ($('.pop', layer)) { e.preventDefault(); closeLayer(); }
    return;
  }
  if ($('.pop', layer) && /^(ArrowDown|ArrowUp|ArrowLeft|ArrowRight|Home|End)$/.test(e.key) && !e.target.matches('input')) {
    const F = $$('.pop button', layer), i = F.indexOf(document.activeElement);
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? F.length - 1 : (i + d + F.length) % F.length;
    e.preventDefault(); F[j]?.focus(); return;
  }
  if ($('.pal')) {
    const L = palItems();
    if (!L.length && /^Arrow/.test(e.key)) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = (palSel + 1) % L.length; palList(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel - 1 + L.length) % L.length; palList(); }
    if (e.key === 'Enter') { e.preventDefault(); $('#pres .mi.sel')?.click(); }
    return;
  }
  if (e.target.id === 'sq' && e.key === 'Enter') { const b = $('#sdrop .mi'); if (b) b.click(); return; }
  if (e.target.matches('input,select,textarea')) return;
  if (/^[1-5]$/.test(e.key) && !e.ctrlKey && !e.altKey) go(NAV[+e.key - 1][0]);
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('ar')) { e.preventDefault(); e.target.click(); }
  if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && e.target.classList.contains('ar')) {
    e.preventDefault(); const i = ACC.findIndex((a) => a.id === e.target.dataset.id), j = i + (e.key === 'ArrowUp' ? -1 : 1);
    if (j < 0 || j >= ACC.length) return; ACC.splice(j, 0, ACC.splice(i, 1)[0]); const id = e.target.dataset.id; render(false); $(`.ar[data-id="${id}"]`)?.focus();
  }
});
/* Lichtkegel: Karten leuchten dort, wo die Maus ist */
document.addEventListener('pointermove', (e) => {
  const el = e.target.closest?.('.card,.ar,.mr,.lr,.kpi,.sg,.fact,.acct,.pc,.pf');
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--mx', e.clientX - r.left + 'px'); el.style.setProperty('--my', e.clientY - r.top + 'px');
});
/* Start: Logo erscheint kurz, dann die App */
setTimeout(() => { const sp = $('#splash'); sp?.classList.add('out'); setTimeout(() => sp?.remove(), 700); }, 950);
/* Tooltips */
const tip = $('#tip');
const showTip = (e) => {
  const t = e.target.closest?.('[data-tip]');
  if (!t) { tip.classList.remove('on'); return; }
  tip.textContent = t.dataset.tip; const r = t.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(r.left + r.width / 2 - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - 8)) + 'px';
  tip.style.top = (r.top - tip.offsetHeight - 8 < 0 ? r.bottom + 8 : r.top - tip.offsetHeight - 8) + 'px';
  tip.classList.add('on');
};
document.addEventListener('mouseover', showTip); document.addEventListener('focusin', showTip);
document.addEventListener('focusout', () => tip.classList.remove('on'));
/* Accounts per Ziehen ordnen, mit gleitender Animation */
let dragId = null;
document.addEventListener('dragstart', (e) => { const r = e.target.closest?.('.ar'); if (!r) return; dragId = r.dataset.id; r.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; });
document.addEventListener('dragend', () => { dragId = null; $$('.ar.drag').forEach((r) => r.classList.remove('drag')); });
document.addEventListener('dragover', (e) => {
  const r = e.target.closest?.('.ar'); if (!r || !dragId || r.dataset.id === dragId) return; e.preventDefault();
  const from = ACC.findIndex((a) => a.id === dragId), to = ACC.findIndex((a) => a.id === r.dataset.id);
  const before = new Map($$('.ar').map((x) => [x.dataset.id, x.getBoundingClientRect().top]));
  ACC.splice(to, 0, ACC.splice(from, 1)[0]);
  const al = $('#al'); ACC.forEach((a) => al.insertBefore($(`.ar[data-id="${a.id}"]`), $('.addr', al)));
  $$('.ar').forEach((x) => { const d = before.get(x.dataset.id) - x.getBoundingClientRect().top; if (d) { x.style.transition = 'none'; x.style.transform = `translateY(${d}px)`; requestAnimationFrame(() => { x.style.transition = ''; x.style.transform = ''; }); } });
});
document.addEventListener('drop', (e) => e.preventDefault());

function go(v, keep = false) { if (v === 'profile' && !keep) { S.prof = null; S.pq = 'all'; S.pc = 'all'; S.shown = 8; } S.view = v; closeLayer(); render(); }
$('#view').addEventListener('scroll', () => $('#top').classList.toggle('scrolled', $('#view').scrollTop > 4));
addEventListener('resize', () => { segs(); pill(); if (S.view === 'accounts') chart(accOf(S.sel)); });
render();
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('pc2')) { e.preventDefault(); e.target.click(); } });
