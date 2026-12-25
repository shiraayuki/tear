const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=(x,d=0)=>Number(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const sg=(x,d=0)=>(x>0?'+':x<0?'\u2212':'\u00b1')+nf(Math.abs(x),d);
const pct=(w,g)=>g?Math.round(w/g*100):0;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;

const IC={
 accounts:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.6c1.9.9 3 2.8 3 5.4"/>',
 overview:'<path d="M3 3v18h18"/><path d="m7 15 4-5 4 3 5-7"/>',
 draft:'<rect x="3" y="4" width="6" height="16" rx="1"/><rect x="15" y="4" width="6" height="16" rx="1"/><path d="M12 8v8"/>',
 game:'<path d="M7 7.5h10a5 5 0 0 1 4.9 6l-.6 2.9a2.4 2.4 0 0 1-4.3.9l-1.6-2.3H8.6L7 17.3a2.4 2.4 0 0 1-4.3-.9l-.6-2.9a5 5 0 0 1 4.9-6z"/><path d="M8 9.8v3M6.5 11.3h3M15.5 10.3h.01M17.6 12.2h.01"/>',live:'<circle cx="12" cy="12" r="2.6"/><path d="M7.4 16.6a6.5 6.5 0 0 1 0-9.2M16.6 7.4a6.5 6.5 0 0 1 0 9.2M4.6 19.4a10.5 10.5 0 0 1 0-14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8"/>',tower:'<path d="M7 21V9L5 7V3h3v2h2.5V3h3v2H16V3h3v4l-2 2v12z"/>',drake:'<path d="M4 20c1-7 4-11 9-12l-1-4 4 3 4 1-2 3c-4 0-5 2-5 4 3 0 4 2 4 5z"/>',ext:'<path d="M13 4h7v7M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
 profile:'<circle cx="12" cy="8" r="4"/><path d="M4 20.5c0-4 3.4-6.5 8-6.5s8 2.5 8 6.5"/>',
 matches:'<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 5v2M3 11v2M3 17v2"/>',
 settings:'<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
 search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',plus:'<path d="M12 5v14M5 12h14"/>',
 star:'<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
 grip:'<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="2.8"/>',
 check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',x:'<path d="M6 6l12 12M18 6 6 18"/>',down:'<path d="m6 9 6 6 6-6"/>',up:'<path d="m6 15 6-6 6 6"/>',left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 alert:'<path d="M12 4 2.8 20h18.4z"/><path d="M12 10v4.5M12 17.3v.01"/>',lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
 off:'<path d="M3 3l18 18"/><path d="M8.6 5.6A7 7 0 0 1 18.5 10a4.5 4.5 0 0 1 2.3 7M16 19H7a4.8 4.8 0 0 1-1-9.4"/>',
 power:'<path d="M12 3v8"/><path d="M6.5 6.8a8 8 0 1 0 11 0"/>',refresh:'<path d="M20 5v5h-5"/><path d="M19.5 10A8 8 0 1 0 20 14"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
 dots:'<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>',tag:'<path d="M3.5 12.5v-9h9l8 8-9 9z"/><path d="M8 8h.01" stroke-width="2.8"/>',key:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14h8"/>',eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'
};
const ic=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const ROLEP={'Top': '<path opacity="0.5" fill-rule="evenodd" d="M21,14H14v7h7V14Zm5-3V26L11.014,26l-4,4H30V7.016Z"/><polygon points="4 4 4.003 28.045 9 23 9 9 23 9 28.045 4.003 4 4"/>', 'Jungle': '<path fill-rule="evenodd" d="M25,3c-2.128,3.3-5.147,6.851-6.966,11.469A42.373,42.373,0,0,1,20,20a27.7,27.7,0,0,1,1-3C21,12.023,22.856,8.277,25,3ZM13,20c-1.488-4.487-4.76-6.966-9-9,3.868,3.136,4.422,7.52,5,12l3.743,3.312C14.215,27.917,16.527,30.451,17,31c4.555-9.445-3.366-20.8-8-28C11.67,9.573,13.717,13.342,13,20Zm8,5a15.271,15.271,0,0,1,0,2l4-4c0.578-4.48,1.132-8.864,5-12C24.712,13.537,22.134,18.854,21,25Z"/>', 'Mid': '<path opacity="0.5" fill-rule="evenodd" d="M30,12.968l-4.008,4L26,26H17l-4,4H30ZM16.979,8L21,4H4V20.977L8,17,8,8h8.981Z"/><polygon points="25 4 4 25 4 30 9 30 30 9 30 4 25 4"/>', 'Bot': '<path opacity="0.5" fill-rule="evenodd" d="M13,20h7V13H13v7ZM4,4V26.984l3.955-4L8,8,22.986,8l4-4H4Z"/><polygon points="29.997 5.955 25 11 25 25 11 25 5.955 29.997 30 30 29.997 5.955"/>', 'Support': '<path fill-rule="evenodd" d="M26,13c3.535,0,8-4,8-4H23l-3,3,2,7,5-2-3-4h2ZM22,5L20.827,3H13.062L12,5l5,6Zm-5,9-1-1L13,28l4,3,4-3L18,13ZM11,9H0s4.465,4,8,4h2L7,17l5,2,2-7Z"/>'};
const role=r=>r?`<svg class="role" viewBox="0 0 34 34" fill="currentColor" aria-hidden="true">${ROLEP[r]}</svg>`:'';

/* ---------- Zustand ---------- */
const clone=a=>({...a,tags:[...a.tags]});
const S={look:null,rn:new Set(),view:'accounts',sub:null,preview:'normal',accounts:BASE.map(clone),active:'nacht',client:'ready',api:'ok',loading:0,
 mf:{champ:'',q:'all'},shown:10,sq:'',srole:'all',champ:null,crole:null,recent:['p:pmossgrave','c:Ahri','p:pfernbyte','c:Viego','p:pambergully'],open:null,mtab:'score',ptab:'over',cs:['g',-1],upd:null,side:'blue',death:0,
 draft:{locked:false,sel:null,t:27},w:{m:35,s:30,o:35},
 opt:{autostart:true,tray:true,notify:true,anim:true,wall:true,solid:false,accept:false,login:false,update:true},q:84,pop:false,icon:null,version:FALLBACK_VERSION,checking:false,retryIn:30,retryN:1};
/* Auf der Accounts-Seite angesehener Account, unabhängig vom aktiven */
const looked=()=>S.accounts.find(a=>a.id===S.look)||acc();
const acc=id=>S.accounts.find(a=>a.id===(id||S.active));
const rid=a=>`${a.name}#${a.tag}`;
const rank=abs=>{if(abs==null)return{t:'Unranked',lp:0,none:true};const ti=Math.floor(abs/400),d=Math.floor(abs%400/100);return{ti,d,t:`${TIERS[ti]} ${DIV[d]}`,s:DIV[d],c:TIERC[ti],lp:abs%100,next:d===3?`${TIERS[ti+1]} IV`:`${TIERS[ti]} ${DIV[d+1]}`}};
function ago(t){if(!t)return'Never played';const h=String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0');const a=new Date(NOW).setHours(0,0,0,0),b=new Date(t).setHours(0,0,0,0),d=Math.round((a-b)/DAY);return d===0?`Today, ${h}`:d===1?`Yesterday, ${h}`:d<14?`${d} days ago`:dfmt(t)}
const agoL=t=>ago(t).replace(/^[TYN]/,c=>c.toLowerCase());
const dfmt=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short'});

/* ---------- Bausteine ---------- */
const ticon=(s,alt='')=>`<span class="tear" style="--s:${s}px" ${alt?`role="img" aria-label="${alt}"`:'aria-hidden="true"'}>${S.icon?`<img src="${S.icon}" alt="" draggable="false">`:'T'}</span>`;
const pic=(src,cls='')=>`<img src="${src}" class="${cls}" alt="" draggable="false" decoding="sync" onerror="this.remove()">`;
const champImg=n=>`${DD}/cdn/${S.version}/img/champion/${CKEY[n]||n}.png`;
const itm=id=>pic(`${DD}/cdn/${S.version}/img/item/${id}.png`,'itm');
const ch=(n,s=34,c='')=>n?`<span class="ch ${c}" style="--h:${CH[n][1]};--s:${s}px" aria-hidden="true">${CH[n][0]}${pic(champImg(n))}</span>`:`<span class="ch none" style="--s:${s}px" aria-hidden="true">?</span>`;
const av=(a,s=36)=>`<span class="av" style="--s:${s-4}px;--c:${a.color}" aria-hidden="true">${esc(a.name.slice(0,1))}${a.pic?pic(`${DD}/cdn/${S.version}/img/profileicon/${a.pic}.png`):''}</span>`;
const emb=(abs)=>{const r=rank(abs);return `<span class="emb" aria-hidden="true"><svg viewBox="0 0 22 25" aria-hidden="true"><path d="M2 3.5 11 1l9 2.5V14c0 5-4 8.2-9 10-5-1.8-9-5-9-10z" fill="${r.none?'none':r.c}" ${r.none?'stroke="#68758A" stroke-width="1.6" stroke-dasharray="3 2.4"':''}/>${r.none?'':`<text x="11" y="15.6" text-anchor="middle" font-size="10" font-weight="800" fill="#0B0F16" font-family="var(--data)">${r.s}</text>`}</svg>${pic(CREST+(r.none?"unranked":CRESTS[r.ti])+".svg")}</span>`};
function stack(v,{n=20,max=100,gain=0,h=10,label}={}){
 let o='';for(let i=0;i<n;i++){const lo=i/n*max,hi=(i+1)/n*max,f=clamp((v-lo)/(hi-lo),0,1);const g=gain>0&&f>0&&hi>v-gain+.001,l=gain<0&&f===0&&lo<v-gain;o+=`<i class="${g?'g':l?'l':''}" style="--f:${f};--n:${i}"></i>`}
 return `<span class="stk" style="--sh:${h}px" ${label?`role="img" aria-label="${esc(label)}"`:'aria-hidden="true"'}>${o}</span>`}
const seg=(act,opts,cur,label)=>`<div class="seg" role="group" aria-label="${label}">${opts.map(([v,t])=>`<button data-a="${act}" data-v="${v}" aria-pressed="${String(v)===String(cur)}">${String(v)===String(cur)?'<span class="th"></span>':''}<span>${t}</span></button>`).join('')}</div>`;
const lastSolo=a=>matches(a).find(m=>m.lp!=null);
const empty=(i,h,p,b='')=>`<section class="panel empty">${ic(i)}<h2>${h}</h2>${p?`<p>${p}</p>`:''}${b?`<div class="row wrap" style="margin-top:8px">${b}</div>`:''}</section>`;

/* ---------- Rahmen ---------- */
const NAV=[['accounts','Accounts'],['game','Game'],['profile','Profile'],['search','Search'],['settings','Settings']];
const PREV=[['normal','Normal'],['first','First start'],['loading','Loading'],['closed','Client closed'],['expired','Login expired'],['nomatches','No matches'],['queue','In queue'],['ingame','In game'],['red','In game, red side'],['idle','No game running'],['api','Riot API down']];
function frame(){
 const a=acc(), wc=`<div class="wc" role="group" aria-label="Window"><button data-a="min" aria-label="Minimize"><svg viewBox="0 0 12 12"><path d="M2 6h8"/></svg></button><button data-a="max" aria-label="Maximize"><svg viewBox="0 0 12 12"><rect x="2" y="2" width="8" height="8" rx="2.2"/></svg></button><button class="close" data-a="min" data-v="close" aria-label="Close"><svg viewBox="0 0 12 12"><path d="m2.5 2.5 7 7M9.5 2.5l-7 7"/></svg></button></div>`;
 if(S.pop) return $('#bar').innerHTML=`<span class="disp" style="padding-left:16px;font-size:16px">Live game</span><div class="wc"><button class="close" data-a="popclose" aria-label="Close"><svg viewBox="0 0 12 12"><path d="m2.5 2.5 7 7M9.5 2.5l-7 7"/></svg></button></div>`;
 const nv=navOf(); $('#nav').innerHTML=NAV.map(([v,t],i)=>`<a href="#${v}" ${nv===v?'aria-current="page"':''} data-tip="Key ${i+1}">${nv===v?'<span class="th"></span>':''}${ic(v)}<span>${t}</span></a>`).join('');
 if(!a) return $('#bar').innerHTML=`<span class="disp" style="padding-left:16px;font-size:16px">Tear</span><div class="rt">${wc}</div>`;
 const r=rank(a.abs);
 $('#bar').innerHTML=`<div data-tauri-drag-region><button class="acsw" data-a="quick" aria-haspopup="menu" aria-expanded="false" aria-label="Active account ${esc(rid(a))}, ${r.t}. Switch account">${av(a,26)}<span class="cut" style="min-width:0"><b>${esc(a.name)}</b><span class="faint"> #${esc(a.tag)}</span><span class="muted" style="margin-left:10px;font-size:13px">${r.t}${r.none?'':`, ${r.lp} LP`}</span></span>${ic('down')}</button></div>
  <div class="rt" data-tauri-drag-region>${S.client==='closed'?`<button class="chip" data-a="cstart">${ic('power')}Start client</button>`:S.client==='starting'?`<span class="chip" role="status"><span class="spin"></span>Client is starting</span>`:''}${S.view==='game'&&S.client==='ingame'?`<button class="ib sbtn" data-a="popout" aria-label="Open in its own window" data-tip="Own window">${ic('ext')}</button>`:''}<button class="ib sbtn" data-a="palette" aria-label="Search" data-tip="Ctrl K">${ic('search')}</button>${wc}</div>`;
}
function banner(){
 const a=acc(); if(!a||S.view==='settings') return '';
 if(S.api==='down') return `<div class="panel ban2" role="status">${ic('off')}<p><b>Riot API is down.</b> <span class="muted" id="retry">${retryText()}</span></p><button class="btn sm" data-a="retry" ${S.checking?'disabled':''}>${S.checking?'<span class="spin"></span>Connecting':ic('refresh')+'Try now'}</button></div>`;
 if(a.expired) return `<div class="panel ban2" role="status">${ic('lock')}<p><b>Login expired</b></p><button class="btn sm" data-a="relogin" data-v="${a.id}">Log in again</button></div>`;
 return '';
}
const retryText=()=>S.checking?'':`Next try in ${S.retryIn} s`;

/* ---------- 1 Accounts ---------- */
function hero(a){
 const r=rank(a.abs), M=matches(a), solo=M.filter(m=>m.lp!=null);
 const top=`<div class="row" style="gap:16px;margin-bottom:18px">${av(a,52)}<div class="sp" style="min-width:0"><h1 class="name cut"><a href="#profile/${a.id}">${esc(a.name)} <span>#${esc(a.tag)}</span></a></h1><div class="row" style="margin-top:5px;gap:8px">${emb(a.abs)}<b>${r.t}</b>${r.none?'':`<span class="muted">${r.lp} LP</span>`}</div></div>`;
 if(r.none) return `<section class="panel hero" aria-label="${esc(a.name)}">${top}</div><div class="plc">${stack(0,{n:5,max:5,h:36,label:'0 of 5 placement games'})}<p class="sub" style="margin-top:9px">0 of 5 placement games</p></div></section>`;
 const day=solo.filter(m=>new Date(m.t).toDateString()===NOW.toDateString()), dl=day.reduce((s,m)=>s+m.lp,0), dw=day.filter(m=>m.win).length;
 const avg=w=>{const L=solo.slice(0,20).filter(m=>m.win===w);return L.length?Math.round(L.reduce((s,m)=>s+m.lp,0)/L.length):null}, up=avg(true), dn=avg(false);
 return `<section class="panel hero" aria-label="${esc(a.name)}">${top}
  <dl class="facts"><div><dt>Today</dt><dd>${day.length?`${dw}W ${day.filter(m=>!m.win&&!m.remake).length}L <span class="${dl<0?'loss':'win'}">${sg(dl)} LP</span>`:'No games'}</dd></div><div><dt>Season</dt><dd>${a.wins}W ${a.games-a.wins}L <span class="muted">${pct(a.wins,a.games)}%</span></dd></div><div data-tip="Average of the last 20 ranked games"><dt>LP per game</dt><dd>${up==null?'':`<span class="win">${sg(up)}</span>`} ${dn==null?'':`<span class="loss">${sg(dn)}</span>`}</dd></div></dl></div>
  <div class="chart lpg" id="lpg"></div></section>`;
}
const accList=()=>S.accounts;
const played=t=>{const s=agoL(t);return 'Played '+s.split(',')[0]};
function status(a){
 if(a.expired) return ['warn','Login expired',played(a.last)];
 if(a.id===S.active){const c=S.client;return c==='closed'?['off','Client closed','']:c==='starting'?['warn','Client is starting','']:c==='ingame'?['live','In game','']:c==='champselect'?['live','Champion select','']:['on','Online',a.last?played(a.last):'']}
 return ['off','Ready',a.last?played(a.last):'Never played'];
}
function form(a){
 const M=a._L||matches(a).slice(0,20); if(!M.length) return '<span class="sub">No games yet</span>';
 const n=k=>M.filter(m=>res(m)[0]===k).length;
 return `<span class="form" role="img" aria-label="Last ${M.length} games: ${n('w')} wins, ${n('n')} losses, ${n('d')} remakes">${[...M].reverse().map(m=>`<i class="${res(m)[0]}" data-tip="${res(m)[1]}, ${m.champ} vs ${m.opp}"></i>`).join('')}</span>`;
}
function vAccounts(){
 return `<div class="page acp"><h1 class="sr">Accounts</h1>${hero(looked())}
 <section class="panel list" aria-label="Your accounts"><header><h2>Your accounts</h2><span class="tag">${S.accounts.length}</span><span class="sp"></span><span class="alog" data-tip="Logs in to the last account when Tear starts">${swi('login','Auto login')}</span>${S.accounts.length>1?`<button class="btn" data-a="copyset">${ic('copy')}Copy settings</button>`:''}<button class="btn pri" data-a="add">${ic('plus')}Add account</button></header>
 <div role="table" aria-label="Accounts"><div class="ah" role="row">${['<span class="sr">Move</span>','Account','Server','Status','Rank','Win rate','Last 20','<span class="sr">Switch</span>','<span class="sr">More</span>'].map(h=>`<span role="columnheader">${h}</span>`).join('')}</div>
 <div class="al" id="al" role="rowgroup">${S.accounts.map(accRow).join('')}</div></div></section></div>`;
}
function accRow(a){
 const r=rank(a.abs),on=a.id===S.active,n=esc(rid(a)),[sc,st,ss]=status(a);
 return `<div class="ar ${on?'on':''} ${a.id===looked().id?'look':''}" role="row" data-id="${a.id}">
  <span role="cell"><button class="ib grip hov" data-grip="${a.id}" aria-label="Move ${n}, arrow up or down" style="width:26px">${ic('grip')}</button></span>
  <span role="cell" style="min-width:0"><button class="row id" data-a="look" data-v="${a.id}" aria-pressed="${a.id===looked().id}" aria-label="Show ${n}">${av(a,40)}<span style="min-width:0"><b class="cut" style="display:block">${esc(a.name)}</b><span class="sub">#${esc(a.tag)}</span></span></button></span>
  <span role="cell">${a.region}</span>
  <span role="cell" class="stt"><i class="dot ${sc}"></i><b class="nw">${st}</b>${ss?`<small>${ss}</small>`:''}</span>
  <span class="row" role="cell" style="gap:8px">${emb(a.abs)}<span><b class="nw">${r.t}</b><small class="nw">${r.none?'0 of 5 placements':r.lp+' LP'}</small></span></span>
  <span role="cell">${a.games?`<b>${pct(a.wins,a.games)}%</b><small class="nw"><span class="win">${a.wins}W</span> <span class="loss">${a.games-a.wins}L</span></small>`:'<span class="faint">–</span>'}</span>
  <span role="cell" style="min-width:0">${form(a)}</span>
  <span class="act" role="cell">${on?`<span class="isact">${ic('check')}Active</span>`:a.expired?`<button class="btn sm" data-a="relogin" data-v="${a.id}">Log in</button>`:`<button class="btn sm" data-a="switch" data-v="${a.id}" aria-label="Switch to ${n}">Switch</button>`}</span>
  <span role="cell"><button class="ib hov" data-a="more" data-v="${a.id}" aria-haspopup="menu" aria-label="More for ${n}">${ic('dots')}</button></span></div>`;
}

/* ---------- Diagramm ---------- */
const path=(pts)=>'M'+pts.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L');
function hoverLayer(host,n,X,H0,H1,html,ml,mr){
 const svg=$('svg',host), W=host.clientWidth, line=$('.xh',svg), tip=document.createElement('div'); tip.className='ctip'; tip.hidden=true; host.append(tip); let cur=null;
 const show=i=>{cur=i;const x=X(i);line.setAttribute('x1',x);line.setAttribute('x2',x);line.style.opacity=1;tip.innerHTML=html(i);tip.hidden=false;const w=tip.offsetWidth;tip.style.left=(x+w+18>W?x-w-14:x+14)+'px';tip.style.top=H0+'px'};
 const hide=()=>{line.style.opacity=0;tip.hidden=true;cur=null};
 svg.addEventListener('pointermove',e=>{const x=e.clientX-host.getBoundingClientRect().left;show(clamp(Math.round((x-ml)/(W-ml-mr)*(n-1)),0,n-1))});
 svg.addEventListener('pointerleave',hide); svg.addEventListener('blur',hide); svg.addEventListener('focus',()=>{if(svg.matches(':focus-visible'))show(n-1)});
 svg.addEventListener('keydown',e=>{const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(d){e.preventDefault();show(clamp((cur??n-1)+d,0,n-1))}});
}
function drawGold(){
 const host=$('#gold'); if(!host) return; const m=curMatch(); if(!m||m.remake) return; const d=detail(m), W=host.clientWidth, H=360, PB=276, ml=62, mr=18, mt=12, n=d.dur+1;
 const X=i=>ml+i/(n-1)*(W-ml-mr); let g='';
 const nice=v=>[500,1000,2000,2500,4000,5000].find(s=>v/s<=5)||10000;
 let hi=Math.max(...d.g,...d.og); const lo=0, step=nice(hi); hi=Math.ceil(hi/step)*step;
 const Y=v=>mt+(1-(v-lo)/(hi-lo))*(PB-mt);
 for(let v=lo;v<=hi;v+=step) g+=`<line x1="${ml}" x2="${W-mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v===0?'rgba(255,255,255,.3)':'rgba(255,255,255,.09)'}"/><text x="${ml-9}" y="${Y(v)+4}" text-anchor="end">${nf(v)}</text>`;
 for(let t=0;t<=d.dur;t+=5) g+=`<text x="${X(t)}" y="${PB+20}" text-anchor="middle">${t?t+' min':'Start'}</text>`;
 const L=(a,c)=>`<path d="${path(a.map((v,i)=>[X(i),Y(v)]))}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round"/>`;
 const body=L(d.og,'#B4C0D4')+L(d.g,'#4C8DFF');
 const ly=PB+58, sel=d.deaths[S.death], sx=sel?X(sel.min+sel.sec/60):0;
 host.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="Gold over ${d.dur} minutes. At the end ${nf(last(d.g))} for ${esc(who(m))} and ${nf(last(d.og))} for ${esc(m.opp)}. Arrow keys show single minutes.">${g}<line x1="${ml}" x2="${W-mr}" y1="${ly}" y2="${ly}" stroke="rgba(255,255,255,.24)" stroke-width="2"/><text x="${ml-9}" y="${ly+4}" text-anchor="end">Deaths</text>${sel?`<line x1="${sx}" x2="${sx}" y1="${mt}" y2="${ly}" stroke="#D47C83" stroke-width="1.5" stroke-dasharray="4 4" opacity=".75"/>`:''}${body}<line class="xh" y1="${mt}" y2="${PB}" stroke="#C6D2E6" style="opacity:0"/><rect x="${ml}" y="0" width="${W-ml-mr}" height="${PB}" fill="transparent"/></svg>`+d.deaths.map((x,i)=>`<button class="dm" data-a="death" data-v="${i}" aria-pressed="${i===S.death}" aria-label="Death at ${x.min}:${String(x.sec).padStart(2,'0')}, ${x.where}" style="left:${X(x.min+x.sec/60)}px;top:${ly}px"><svg viewBox="0 0 14 14"><path d="M3 3l8 8M11 3l-8 8"/></svg></button>`).join('');
 hoverLayer(host,n,X,14,PB,i=>`<span class="muted">Minute ${i}</span>`+(`<div><span class="ln" style="background:#4C8DFF"></span>${esc(who(m))}, ${m.champ}<b>${nf(d.g[i])}</b></div><div><span class="ln" style="background:#B4C0D4"></span>${m.opp}<b>${nf(d.og[i])}</b></div><div>Difference<b>${sg(d.g[i]-d.og[i])}</b></div>`),ml,mr);
}

/* LP-Verlauf: jeder Punkt ist der Stand nach einem Ranglistenspiel */
function drawLp(){
 const host=$('#lpg'); if(!host) return; const a=looked(), G=matches(a).filter(m=>m.lp!=null).reverse(), W=host.clientWidth, H=host.clientHeight; if(!G.length||H<60) return;
 const V=[G[0].before,...G.map(m=>m.after)], n=V.length, ml=92, mr=12, mt=10, PB=H-26, lo=Math.floor(Math.min(...V)/100)*100, hi=Math.max(lo+100,Math.ceil(Math.max(...V)/100)*100), st=[100,200,400].find(x=>(PB-mt)*x/(hi-lo)>=32)||800;
 const X=i=>ml+i/(n-1)*(W-ml-mr), Y=v=>mt+(1-(v-lo)/(hi-lo))*(PB-mt), day=t=>new Date(t).toLocaleDateString('en',{day:'numeric',month:'short'}); let g='';
 for(let v=Math.ceil(lo/st)*st;v<=hi;v+=st) g+=`<line x1="${ml}" x2="${W-mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(255,255,255,.1)"/><text x="${ml-12}" y="${Y(v)+4}" text-anchor="end">${rank(v).t}</text>`;
 const k=Math.min(6,n-1); for(let j=0;j<k;j++){const q=Math.round(j*(n-1)/k);g+=`<text x="${X(q)}" y="${H-5}" text-anchor="${j?'middle':'start'}">${day(G[q].t)}</text>`} g+=`<text x="${W-mr}" y="${H-5}" text-anchor="end">${day(last(G).t)}</text>`;
 const L=path(V.map((v,i)=>[X(i),Y(v)])), e=last(V);
 host.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="LP over the last ${G.length} ranked games, from ${rank(V[0]).t} ${rank(V[0]).lp} LP to ${rank(e).t} ${rank(e).lp} LP. Arrow keys show single games."><defs><linearGradient id="lpf" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5E99FF" stop-opacity=".38"/><stop offset="1" stop-color="#5E99FF" stop-opacity="0"/></linearGradient></defs>${g}<path d="${L}L${X(n-1)} ${PB}L${ml} ${PB}Z" fill="url(#lpf)"/><path d="${L}" fill="none" stroke="#7FB0FF" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(n-1)}" cy="${Y(e)}" r="5" fill="#fff" stroke="#4C8DFF" stroke-width="2.5"/><line class="xh" y1="${mt}" y2="${PB}" stroke="#C6D2E6" style="opacity:0"/><rect x="${ml}" y="0" width="${W-ml-mr}" height="${PB}" fill="transparent"/></svg>`;
 hoverLayer(host,n,X,mt,PB,i=>{const m=G[i-1],r=rank(V[i]);return `<span class="muted">${day((m||G[0]).t)}</span><div>${r.t}<b>${r.lp} LP</b></div>${m?`<div>${m.champ} vs ${m.opp}<b class="${m.win?'win':'loss'}">${sg(m.lp)}</b></div>`:''}`},ml,mr);
}
