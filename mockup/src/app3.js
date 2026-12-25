/* ---------- Rendern ---------- */
const VIEWS={accounts:vAccounts,game:vGame,profile:vProfile,search:vSearch,settings:vSettings};
let lastKey='';
const thPos={}, VH=()=>document.body.clientHeight;
function render(){
 const f=document.activeElement, ds=f?.dataset, fsel=!f||f===document.body?null:f.id&&f.tagName!=='MAIN'?'#'+CSS.escape(f.id):ds.a?`[data-a="${ds.a}"]${ds.v!=null?`[data-v="${CSS.escape(ds.v)}"]`:''}`:ds.grip?`[data-grip="${ds.grip}"]`:ds.c?`[data-c="${ds.c}"]`:ds.w?`[data-w="${ds.w}"]`:f.getAttribute('href')?`a[href="${f.getAttribute('href')}"]`:null, inDlg=f?.closest?.('dialog');
 const main=$('#main'), key=S.view+'/'+(S.sub||''), y=main.scrollTop, alY=$('#al')?.scrollTop||0, solo=!S.accounts.length, H=document.documentElement.classList;
 $('#app').classList.toggle('solo',solo); H.toggle('noanim',!S.opt.anim); H.toggle('solid',S.opt.solid); frame(); wall();
 main.innerHTML=solo?vFirst():S.loading&&S.view!=='settings'?vLoading():banner()+VIEWS[S.view]();
 main.classList.remove('enter'); if(key!==lastKey){void main.offsetWidth; main.classList.add('enter')} main.scrollTop=key===lastKey?y:0;
 main.style.setProperty('--sb',main.offsetWidth-main.clientWidth+'px'); edge();
 const al=$('#al'); if(al){al.style.paddingRight=9-(al.offsetWidth-al.clientWidth)+'px';if(key===lastKey)al.scrollTop=alY;const more=()=>al.classList.toggle('fade',al.scrollTop+al.clientHeight<al.scrollHeight-4);al.addEventListener('scroll',more,{passive:true});more()}
 thumbs(key===lastKey); lastKey=key; lens($('#bar'),'bar'); if(!solo)lens($('#nav'),'nav');
 document.title=solo?'Tear':`${S.view==='search'&&S.champ?S.champ:NAV.find(n=>n[0]===navOf())[1]} – Tear`;
 drawGold();drawLp(); hideTip();
 if(fsel&&!inDlg){const n=$(fsel); if(n&&document.activeElement!==n) n.focus({preventScroll:true}); if(n?.closest('#al')) n.closest('.ar').scrollIntoView({block:'nearest'})}
}
const edge=()=>$('#edge').classList.toggle('on',$('#main').scrollTop>6);
/* Auswahl gleitet zur neuen Position statt zu springen */
function thumbs(same){
 $$('.th').forEach(t=>{const p=t.parentElement,g=p.closest('.seg,#nav'),k=g.id||g.getAttribute('aria-label'),n={x:p.offsetLeft,y:p.offsetTop,w:p.offsetWidth},o=thPos[k];thPos[k]=n;
  if(o&&(same||g.id)&&S.opt.anim&&!reduced()&&(o.x!==n.x||o.y!==n.y)) t.animate([{transform:`translate(${o.x-n.x}px,${o.y-n.y}px) scaleX(${o.w/n.w})`},{transform:'none'}],{duration:300,easing:'cubic-bezier(.3,1.25,.45,1)'})});
}
/* Hintergrund wechselt mit dem aktiven Account */
let wallNow='';
function wall(){
 const a=acc()||BASE[0], c=S.opt.wall&&!S.opt.solid&&a.ch[0]?.[0], k=c?(CKEY[c]||c):''; if(k===wallNow) return; wallNow=k; const w=$('#wall');
 const out=()=>$$('img',w).forEach(i=>{if(i.dataset.k!==wallNow){i.classList.remove('on');setTimeout(()=>i.remove(),650)}});
 if(!k) return out(); const i=new Image(); i.alt='';i.dataset.k=k;i.crossOrigin='anonymous'; i.onload=()=>{if(k!==wallNow)return;i.style.setProperty('--wb',wallDim(i));w.append(i);void i.offsetWidth;i.classList.add('on');out()}; i.onerror=out; i.src=`${DD}/cdn/img/champion/splash/${k}_0.jpg`;
}
/* Helle Bilder werden stärker abgedunkelt, damit Text auf dem Glas immer lesbar bleibt */
function wallDim(i){
 try{const c=document.createElement('canvas');c.width=48;c.height=28;const x=c.getContext('2d');x.drawImage(i,0,0,48,28);const d=x.getImageData(0,0,48,28).data,L=[];
  for(let k=0;k<d.length;k+=4)L.push((.2126*d[k]+.7152*d[k+1]+.0722*d[k+2])/255);L.sort((a,b)=>a-b);return clamp(.41/L[Math.floor(L.length*.93)],.36,.9).toFixed(2)}catch{return .45}
}
/* Linse: verschiebt den Hintergrund am Rand nach innen, wie dickes Glas. Nur Chromium und WebView2, sonst einfache Unschärfe */
const LENS=!!window.chrome&&CSS.supports('backdrop-filter','url(#a) blur(1px)'), lensC={}; document.documentElement.classList.toggle('nolens',!LENS);
function lens(el,id){
 if(!LENS||!el||S.opt.solid) return; const w=el.offsetWidth,h=el.offsetHeight; if(!w||!h) return; const r=Math.min(parseFloat(getComputedStyle(el).borderRadius)||0,w/2,h/2), key=[w,h,r].join();
 if(lensC[id]!==key){lensC[id]=key; const q=2,cw=Math.ceil(w/q),ck=Math.ceil(h/q),c=document.createElement('canvas');c.width=cw;c.height=ck;const x=c.getContext('2d'),im=x.createImageData(cw,ck),band=Math.min(20,h/2.4);
  for(let j=0;j<ck;j++)for(let i=0;i<cw;i++){const px=(i+.5)*q-w/2,py=(j+.5)*q-h/2,ax=Math.abs(px)-(w/2-r),ay=Math.abs(py)-(h/2-r);let nx=0,ny=0,d;
   if(ax>0&&ay>0){const l=Math.hypot(ax,ay);d=r-l;nx=ax/l;ny=ay/l}else if(ax>ay){d=r-ax;nx=1}else{d=r-ay;ny=1}
   const t=clamp(1-d/band,0,1),m=t*t*(d<-1?0:1),o=(j*cw+i)*4;im.data[o]=128-Math.sign(px)*nx*m*127;im.data[o+1]=128-Math.sign(py)*ny*m*127;im.data[o+2]=128;im.data[o+3]=255}
  x.putImageData(im,0,0); let f=$('#lens-'+id); if(!f){f=document.createElementNS('http://www.w3.org/2000/svg','filter');f.id='lens-'+id;$('#lenses').append(f)}
  for(const [k,v] of Object.entries({x:0,y:0,width:w,height:h,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'}))f.setAttribute(k,v);
  f.innerHTML=`<feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="58" xChannelSelector="R" yChannelSelector="G"/>`}
 if(el.dataset.lens!==id){el.dataset.lens=id;lensRO.observe(el)}
 el.style.setProperty('--lens',`blur(${el.id==='bar'||el.id==='nav'?16:14}px) url(#lens-${id})`);
}
const lensRO=new ResizeObserver(L=>L.forEach(({target:t})=>{if(t.isConnected&&t.offsetWidth)lens(t,t.dataset.lens)}));
document.addEventListener('mouseout',e=>{if(!e.relatedTarget)document.documentElement.classList.remove('lit')});
/* Titelleiste und Seitenleiste teilen sich einen Lichtfleck */
document.addEventListener('pointermove',e=>{const l=e.target.closest?.('.lens'),fr=l&&(l.id==='bar'||l.id==='nav');document.documentElement.classList.toggle('lit',!!fr);
 if(fr){for(const x of [$('#bar'),$('#nav')]){const r=x.getBoundingClientRect();x.style.setProperty('--mx',e.clientX-r.left+'px');x.style.setProperty('--my',e.clientY-r.top+'px')}return}
 if(l){const r=l.getBoundingClientRect();l.style.setProperty('--mx',e.clientX-r.left+'px');l.style.setProperty('--my',e.clientY-r.top+'px')}},{passive:true});
function route(){const [v,...r]=(location.hash.slice(1)||'accounts').split('/');const nv=v==='matches'?'profile':v==='draft'||v==='live'?'game':VIEWS[v]?v:'accounts',q=nv==='profile'&&r.join('/')||'',pid=q.split('-')[0]||null,mid=q.includes('-')?q:null,ns=pid&&pid!==S.active&&(acc(pid)||guestById(pid))?pid:null;
 const nc=nv==='search'&&r.length?decodeURIComponent(r.join('/')):null; S.champ=nc&&CH[nc]?nc:null; const rk=ns&&guestById(ns)?'p:'+ns:S.champ?'c:'+S.champ:null; if(rk)S.recent=[rk,...S.recent.filter(x=>x!==rk)].slice(0,5);
 if(ns!==S.sub||S.view!==nv){S.mf={champ:'',q:'all'};S.shown=10;S.ptab='over';S.open=null} if(nv!=='accounts')S.look=null; S.view=nv;S.sub=ns;
 if(mid){S.open=mid;S.death=0;S.ptab='over';S.mf={champ:'',q:'all'};S.shown=Math.max(10,(+mid.split('-')[1]||0)+1)}
 const c=S.client, free=S.accounts.length&&!S.loading;
 if(nv==='game'&&free){
  if(v==='live'){if(c==='ready'||c==='champselect')S.client='ingame'}
  else if(c==='ready'&&S.preview!=='idle'||v==='draft'&&c==='ingame'){S.draft={locked:false,sel:null,t:27};S.rn.clear();S.client='champselect'}
  if(v!=='game')history.replaceState(null,'','#game')}
 closePop(); render(); if(mid) $('#m-'+CSS.escape(mid))?.scrollIntoView({block:'start'})}
const go=h=>{if(location.hash==='#'+h) route(); else location.hash=h};

/* ---------- Hinweise ---------- */
function toast(t,act,fn){const d=document.createElement('div');d.className='toast';d.innerHTML=`<span>${t}</span>${act?`<button>${act}</button>`:''}`;if(act)$('button',d).onclick=()=>{fn();d.remove()};$('#toasts').append(d);while($('#toasts').children.length>3)$('#toasts').firstChild.remove();setTimeout(()=>d.remove(),act?7000:4000)}
const say=t=>{$('#live').textContent='';setTimeout(()=>$('#live').textContent=t,30)};
const tip=()=>$('#tip'); const hideTip=()=>tip().classList.remove('on');
function showTip(e){const t=e.target.closest?.('[data-tip]');if(!t)return hideTip();const b=tip();b.textContent=t.dataset.tip;const r=t.getBoundingClientRect(),w=b.offsetWidth,h=b.offsetHeight;let x=r.left+r.width/2-w/2,y=r.top-h-8;if(t.closest('#nav')){x=r.right+8;y=r.top+r.height/2-h/2}else if(y<40)y=r.bottom+8;b.style.left=clamp(x,8,innerWidth-w-8)+'px';b.style.top=y+'px';b.classList.add('on')}
document.addEventListener('pointerover',showTip); document.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))showTip(e)}); document.addEventListener('focusout',hideTip);

/* ---------- Menüs ---------- */
let popA=null,popSel=null;
function openPop(anchor,html,{align='left',menu=true,w}={}){
 closePop(); const p=document.createElement('div');p.className='pop';p.id='pop';if(menu)p.setAttribute('role','menu');else{p.setAttribute('role','dialog')}p.innerHTML=html;if(w)p.style.width=w+'px';document.body.append(p);
 popA=anchor;popSel=`[data-a="${anchor.dataset.a}"]${anchor.dataset.v!=null?`[data-v="${CSS.escape(anchor.dataset.v)}"]`:''}`;anchor.setAttribute('aria-expanded','true');
 const r=anchor.getBoundingClientRect();p.style.left=clamp(align==='right'?r.right-p.offsetWidth:r.left,8,innerWidth-p.offsetWidth-8)+'px';p.style.top=(r.bottom+6+p.offsetHeight>VH()-8?Math.max(8,r.top-p.offsetHeight-6):r.bottom+6)+'px';
 lens(p,'pop');
 (p.querySelector('input,[aria-checked=true]')||p.querySelector('button'))?.focus({preventScroll:true}); hideTip();
}
function closePop(back){const p=$('#pop');if(!p)return;p.remove();const a=popA?.isConnected?popA:$(popSel);a?.setAttribute('aria-expanded','false');if(back)a?.focus();popA=null}
const mi=(a,v,t,{i='',r='menuitem',on,sub='',c=''}={})=>`<button class="mi ${c}" role="${r}" data-a="${a}" data-v="${v}" ${on!=null?`aria-checked="${on}"`:''}>${i}<span style="min-width:0">${t}${sub?`<small>${sub}</small>`:''}</span>${on?`<span class="chk">${ic('check')}</span>`:''}</button>`;

/* ---------- Dialoge ---------- */
const dlg=()=>$('#dlg'); let onCancel=null, jobs=[];
const later=(f,t)=>jobs.push(setTimeout(f,t)), stopJobs=()=>{jobs.forEach(clearTimeout);jobs=[]};
let dlgBack=null;
function openDlg(html,{cls='',cancel}={}){const d=dlg();d.className=cls;d.innerHTML=html;onCancel=cancel||null;if(!d.open){const f=document.activeElement;dlgBack=f?.dataset?.a?`[data-a="${f.dataset.a}"]${f.dataset.v!=null?`[data-v="${CSS.escape(f.dataset.v)}"]`:''}`:null;d.showModal()}lens(d,'dlg');(d.querySelector('[autofocus]')||d.querySelector('.foot .pri,.foot button'))?.focus();hideTip()}
function closeDlg(run){stopJobs();const c=onCancel;onCancel=null;const d=dlg();if(d.open)d.close();if(run&&c)c();const b=dlgBack&&$(dlgBack);b?.focus({preventScroll:true})}

const STEP=['Close client','Switch account','Start client'];
const stepLi=(i,cur,skip)=>`<li class="${i<cur?'ok':i===cur?'do':''}" ${i===cur?'aria-current="step"':''}>${i<cur?ic('check'):i===cur?'<span class="spin"></span>':'<span></span>'}<span>${STEP[i]}${skip&&i<cur?` <span class="sub">${skip}</span>`:''}</span>${stack(0,{n:12,h:9})}</li>`;
function switchTo(id,force){
 const a=acc(id), from=S.active, was=S.client; closePop(); if(!a||id===from) return;
 if(a.expired) return login(a,true);
 if((was==='champselect'||was==='ingame')&&!force) return openDlg(`<h2 id="dh">${was==='ingame'?'Leave this game?':'Leave champion select?'}</h2><p>${was==='ingame'?'This counts as AFK.':'This counts as a dodge and costs LP.'}</p><div class="foot"><button class="btn" data-a="dx" autofocus>Stay</button><button class="btn dng" data-a="force" data-v="${id}">Switch</button></div>`);
 const wasClosed=was==='closed', n=3, D=[wasClosed?250:900,1100,1300];
 openDlg(`<h2 id="dh">Switching to ${esc(a.name)}</h2><div class="row" style="gap:12px;margin-top:14px">${av(a,40)}<div><b>${esc(rid(a))}</b><div class="sub">${a.region}, ${rank(a.abs).t}</div></div></div><ol class="steps" id="steps" aria-live="polite"></ol><div class="foot"><button class="btn" data-a="dcancel">Cancel</button></div>`,{cancel(){S.active=from;S.client=was==='closed'?'closed':'ready';render();toast(`Cancelled, ${esc(acc().name)} stays active`)}});
 const step=i=>{const el=$('#steps');if(!el)return;
  if(i>=n){S.client=n===3?'ready':'closed';closeDlg();S.draft={locked:false,sel:null,t:27};S.mf={champ:'',q:'all'};S.shown=10;S.open=null;if(S.view==='profile')go('profile'),route();else if(S.view==='game')route();else render();$('.acsw')?.focus({preventScroll:true});toast(`${esc(rid(a))} is active`);say(`${a.name} is active`);return}
  el.innerHTML=[0,1,2].slice(0,n).map(k=>stepLi(k,i,k===0&&wasClosed?'already closed':'')).join('');el.style.setProperty('--d',D[i]+'ms');
  if(i===1){S.client='closed';S.active=id;S.look=null;render()} if(i===2){S.client='starting';render()}
  later(()=>step(i+1),reduced()?D[i]/2:D[i])};
 step(0);
}
function login(a,then){
 const wait=()=>{openDlg(`<h2 id="dh">Log in to the Riot Client</h2><p>Tick “Stay signed in”.</p><div class="row" style="margin-top:22px"><span class="spin"></span><b role="status">Waiting for login</b></div><div class="foot"><button class="btn" data-a="dcancel">Cancel</button></div>`,{cancel(){toast('Login cancelled')}});
  later(()=>a?relogged():found(),2600)};
 const relogged=()=>{a.expired=false;closeDlg();if(S.preview==='expired')S.preview='normal';render();toast(`${esc(rid(a))} is logged in again`);if(then)switchTo(a.id)};
 const found=()=>{const n=nextNew();dlg()._n=n;openDlg(`<h2 id="dh">Account found</h2><div class="row" style="gap:14px;margin:14px 0 4px">${av(n,46)}<div class="sp"><b style="font-size:16px">${esc(rid(n))}</b><div class="sub">${n.region}, ${rank(n.abs).t}</div></div>${emb(n.abs)}</div><div class="foot"><button class="btn" data-a="dcancel">Discard</button><button class="btn pri" data-a="savenew">Save account</button></div>`)};
 if(a) openDlg(`<h2 id="dh">Log in again</h2><p>${esc(rid(a))}</p><div class="note">${ic('lock')}<p>Tear never asks for your password.</p></div><div class="foot"><button class="btn" data-a="dx">Cancel</button><button class="btn pri" data-a="dgo">Open Riot Client</button></div>`);
 else openDlg(`<h2 id="dh">Add account</h2><label class="f" for="rg">Region</label><select class="sel" id="rg" style="width:100%;height:38px"><option>Detect automatically</option><option>EUW, Europe West</option><option>EUNE, Europe Nordic and East</option><option>NA, North America</option><option>KR, Korea</option></select><div class="note">${ic('lock')}<p>Tear never asks for your password.</p></div><div class="foot"><button class="btn" data-a="dx">Cancel</button><button class="btn pri" data-a="dgo">Open Riot Client</button></div>`);
 dlg()._go=wait;
}
let extraN=0;
function nextNew(){const have=n=>S.accounts.some(a=>a.id===n.id);const c=[...(S.accounts.length?[]:[BASE[0]]),...EXTRA,...BASE.slice(0,3)].find(n=>!have(n));if(c)return clone(c);extraN++;return{...clone(BASE[4]),id:'neu'+extraN,name:'Newland',tag:String(1000+extraN),region:'EUW',color:'#7F8DA5'}}

/* ---------- Suche ---------- */
let cmdI=0,cmdR=[];
function cmdItems(q){
 const n=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f']/g,''), hit=s=>n(q).trim().split(/\s+/).every(w=>n(s).includes(w)), R=[];
 const add=(g,t,sub,i,f)=>{if(hit(t+' '+sub+' '+g))R.push({g,t,sub,i,f})};
 S.accounts.forEach(a=>add('Accounts',rid(a),a.id===S.active?'Active account':rank(a.abs).t,av(a,28),()=>{go('accounts');S.look=a.id;render()}));
 const cs=[...new Set(matches(acc()).map(m=>m.champ))]; (q?champs():cs.slice(0,3)).forEach(c=>{const o=own(c);add('Champions',c,o.g?`${nf(o.p)}% win rate`:'',ch(c,28),()=>go('search/'+encodeURIComponent(c)))});
 matches(acc()).slice(0,q?40:3).forEach(m=>add('Matches',`${m.champ} vs ${m.opp}`,`${res(m)[1]}, ${agoL(m.t)}`,ch(m.champ,28),()=>go('profile/'+m.id)));
 if(q)POOL.filter(hit).slice(0,8).forEach(x=>{const g=guest(x);add('Players',rid(g),`${g.region}, ${rank(g.abs).t}`,av(g,28),()=>go('profile/'+g.id))});
 NAV.forEach(([v,t])=>add('Sections',t,'',ic(v),()=>go(v)));
 [['Add account','plus',()=>login()],['Show shortcuts','key',help]].forEach(([t,i,f])=>add('Actions',t,'',ic(i),f));
 return R.slice(0,q?24:40);
}
function palette(){if(!S.accounts.length)return;openDlg(`<h2 class="sr" id="dh">Search</h2><div class="q">${ic('search')}<input id="q" role="combobox" aria-expanded="true" aria-controls="rs" aria-autocomplete="list" aria-label="Search" placeholder="Search" autocomplete="off" autofocus><kbd>Esc</kbd></div><div class="rs" id="rs" role="listbox" aria-label="Results"></div>`,{cls:'cmd'});cmdI=0;cmdDraw()}
function cmdDraw(){cmdR=cmdItems($('#q').value);cmdI=clamp(cmdI,0,Math.max(0,cmdR.length-1));let g='';$('#rs').innerHTML=cmdR.map((r,i)=>`${r.g!==g?(g=r.g,`<div class="gr" role="presentation">${g}</div>`):''}<div class="mi" role="option" id="r${i}" data-r="${i}" aria-selected="${i===cmdI}" style="cursor:pointer">${r.i}<span>${esc(r.t)}${r.sub?`<small>${esc(r.sub)}</small>`:''}</span></div>`).join('')||`<p style="padding:22px 12px">Nothing found</p>`;$('#q').setAttribute('aria-activedescendant',cmdR.length?'r'+cmdI:'');$('#r'+cmdI)?.scrollIntoView({block:'nearest'})}
const cmdRun=i=>{const r=cmdR[i];if(r){dlgBack=null;closeDlg();r.f()}};
function help(){openDlg(`<h2 id="dh">Shortcuts</h2>${keyTable()}<div class="foot"><button class="btn" data-a="dx">Close</button></div>`)}

/* ---------- Vorschau der Zustände ---------- */
function setPreview(p){
 stopJobs();closePop();if(dlg().open)dlg().close(); extraN=0;
 Object.assign(S,{preview:p,accounts:BASE.map(clone),active:'nacht',client:'ready',api:'ok',loading:0,checking:false,shown:10,retryIn:30,retryN:1,draft:{locked:false,sel:null,t:27},mf:{champ:'',q:'all'},open:null,sub:null,side:'blue'});
 let v=null; if(p==='first'){S.accounts=[];S.active=null;v='accounts'} if(p==='loading'){S.loading=6;if(S.view==='settings')v='accounts'} if(p==='closed'){S.client='closed';v='game'} if(p==='expired'){acc().expired=true;v='accounts'} if(p==='queue'){S.client='queue';S.q=84;v='game'} if(p==='idle')v='game'; if(p==='ingame'){S.client='ingame';v='game'} if(p==='nomatches'){S.active='winter';v='profile'} if(p==='red'){S.side='red';S.client='ingame';v='game'} if(p==='api'){S.api='down';v='accounts'}
  v?go(v):route();
}

/* ---------- Aktionen ---------- */
function moveAcc(id,to){const L=S.accounts,i=L.findIndex(a=>a.id===id),[x]=L.splice(i,1);L.splice(to,0,x)}
const ACT={
 go:v=>go(v), min(v){document.body.classList.add('min');closePop();$('#desk button').focus()}, restore(){closePop();document.body.classList.remove('min')},
 max(){document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.().catch(()=>{})},
 quick(v,e){if(popA===e)return closePop(true);const L=S.accounts;openPop(e,L.map(a=>mi('switch',a.id,esc(a.name)+`<span class="faint"> #${esc(a.tag)}</span>`,{i:av(a,30),r:'menuitemradio',on:a.id===S.active,sub:a.expired?'Login expired':rank(a.abs).none?'Unranked':`${rank(a.abs).t}, ${rank(a.abs).lp} LP`})).join('')+'<hr>'+mi('add','','Add account',{i:ic('plus')})+mi('goacc','','Manage accounts',{i:ic('accounts')}),{w:300})},
 goacc(){closePop();go('accounts')},
 cstart(){closePop();S.client='starting';render();setTimeout(()=>{if(S.client!=='starting')return;S.client='ready';if(S.preview==='closed')S.preview='normal';toast('League client is ready');S.view==='game'?route():render()},1800)},
 switch(v){closePop();if(v!==S.active)switchTo(v)}, force(v){closeDlg();switchTo(v,true)}, add(){closePop(true);login()}, relogin(v){login(acc(v),v!==S.active)},
 dx(){closeDlg()}, dcancel(){closeDlg(true)}, dgo(){dlg()._go()},
 savenew(){const n=dlg()._n,first=!S.accounts.length;S.accounts.push(n);if(first){S.active=n.id;S.preview='normal'}closeDlg();go('accounts');toast(`${esc(rid(n))} saved`)},
 more(v,e){openPop(e,mi('gop',v,'Profile',{i:ic('profile')})+mi('rm',v,'Remove',{i:ic('trash'),c:'loss'}),{align:'right',w:170})},
 rm(v){closePop(true);const a=acc(v);openDlg(`<h2 id="dh">Remove ${esc(a.name)}?</h2><p>Deletes the login and ${matches(a).length} matches from this PC.</p><div class="foot"><button class="btn" data-a="dx" autofocus>Keep</button><button class="btn dng" data-a="rmok" data-v="${v}">Remove</button></div>`)},
 rmok(v){const i=S.accounts.findIndex(a=>a.id===v),a=S.accounts[i],wasA=S.active;S.accounts.splice(i,1);if(v===S.active)S.active=S.accounts[0]?.id||null;closeDlg();render();toast(`${esc(rid(a))} removed`,'Undo',()=>{S.accounts.splice(i,0,a);S.active=wasA;render()})},
 look(v){S.look=v;render()},
 lrune(v){S.rn.has(v)?S.rn.delete(v):S.rn.add(v);render()},
 pick(v){S.draft.sel=v;render()},
 runes(){S.draft.runes=S.draft.sel;render()},
 accept(){S.client='ready';route()},
 popout(){const w=window.open(location.pathname+'?window=live&side='+S.side+'&pick='+encodeURIComponent(S.draft.sel||'Vex'),'tear-live','popup,width=1360,height=880');if(!w)toast('Your browser blocked the window')}, popclose(){window.close()},
 copyset(){const a=acc(),o=S.accounts.filter(x=>x!==a),ck=(n,v,t,i='')=>`<label class="ck2"><input type="checkbox" name="${n}" value="${v}" checked>${i}<span>${t}</span></label>`;
  openDlg(`<h2 id="dh">Copy settings</h2><p>From ${esc(rid(a))}</p><div class="cols"><fieldset><legend>What</legend>${[['k','Keybinds'],['g','Game'],['i','Interface'],['s','Sound']].map(([v,t])=>ck('w',v,t)).join('')}</fieldset><fieldset><legend>To</legend>${o.map(x=>ck('t',x.id,esc(x.name),av(x,26))).join('')}</fieldset></div><div class="foot"><button class="btn" data-a="dx">Cancel</button><button class="btn pri" data-a="copyok">Copy</button></div>`)},
 copyok(){const n=$$('input[name=t]:checked',dlg()).length,w=$$('input[name=w]:checked',dlg()).length;if(!n||!w)return toast('Pick at least one of each');closeDlg();toast(`Settings copied to ${n} ${n===1?'account':'accounts'}`,'Undo',()=>toast('Old settings restored'))},
 tray(v,e){if(popA===e)return closePop(true);openPop(e,S.accounts.map(a=>mi('switch',a.id,esc(a.name),{i:av(a,28),r:'menuitemradio',on:a.id===S.active,sub:a.expired?'Login expired':rank(a.abs).t})).join('')+'<hr>'+mi('restore','','Open Tear',{i:ic('ext')}),{align:'right',w:250})},
 upd(){toast('Tear is up to date')},
 mclear(){S.mf={champ:'',q:'all'};render()}, mmore(){S.shown+=10;render()},
 mq(v){S.mf.q=v;S.shown=10;render()}, srole(v){S.srole=v;render()}, crole(v){S.crole=v;render()}, sqclear(){S.sq='';render();$('#sq')?.focus()}, cimport(){toast('Runes imported')}, mch(v){S.mf.champ=S.mf.champ===v?'':v;S.shown=10;render()}, cshow(v){S.ptab='over';S.mf={champ:v,q:'all'};render()},
 mtab(v){S.mtab=v;render()}, ptab(v){S.ptab=v;render()}, csort(v){S.cs=[v,S.cs[0]===v?-S.cs[1]:v==='n'?1:-1];render()},
 mopen(v){S.open=S.open===v?null:v;S.death=0;render()}, gop(v){closePop();go('profile/'+v)},
 mcheck(){S.checking=true;render();setTimeout(()=>{S.checking=false;S.upd=prof().id;render()},1400)},
 death(v){S.death=+v;render()},
 retry(){S.checking=true;render();setTimeout(()=>{if(S.api!=='down')return;S.checking=false;S.api='ok';S.preview='normal';render();toast('Riot API is back')},1300)},
 opt(v){S.opt[v]=!S.opt[v];render();if(v==='login'&&S.opt.login&&S.client==='closed')ACT.cstart()},
 findpath(){toast('Riot Client found')},
 palette
};

/* ---------- Ereignisse ---------- */
document.addEventListener('click',e=>{
 const r=e.target.closest('[data-r]'); if(r) return cmdRun(+r.dataset.r);
 if(e.target===dlg()&&!$('#steps')) return closeDlg(true);
 const b=e.target.closest('[data-a]'); if($('#pop')&&!e.target.closest('#pop')&&b!==popA) closePop();
 if(b){ACT[b.dataset.a](b.dataset.v,b,e);return}
 const mr=e.target.closest('.mrow'); if(mr&&!e.target.closest('a')&&$('[data-a=mopen]',mr)) return ACT.mopen(mr.dataset.m);
 const lc=e.target.closest('.lc'); if(lc&&!e.target.closest('a')) return ACT.lrune(lc.dataset.k);
 const row=e.target.closest('.ar'); if(row&&!e.target.closest('button,a')) ACT.look(row.dataset.id);
});
document.addEventListener('change',e=>{const c=e.target.dataset?.c,v=e.target.value;if(c==='mchamp'){S.mf.champ=v;S.shown=10}else return;render()});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='q'){cmdI=0;cmdDraw()}else if(t.id==='sq'){const had=!!S.sq;S.sq=t.value;if(had!==!!S.sq){render();const i=$('#sq');i.focus();i.setSelectionRange(i.value.length,i.value.length)}else $('#sres').innerHTML=srResults()}});
document.addEventListener('focusin',e=>{const i=$('#sq');if(i)i.setAttribute('aria-expanded',String(!!e.target.closest?.('.sbox')))});
$('#dlg').addEventListener('cancel',e=>{e.preventDefault();closeDlg(true)});
document.addEventListener('keydown',e=>{
 const k=e.key, el=document.activeElement, typing=el.matches('input:not([type=range]),select,textarea');
 if((e.ctrlKey||e.metaKey)&&k.toLowerCase()==='k'){e.preventDefault();if(dlg().open){if(dlg().classList.contains('cmd'))closeDlg()}else{closePop();palette()}return}
 if(el.id==='q'){if(k==='ArrowDown'||k==='ArrowUp'){e.preventDefault();cmdI=(cmdI+(k==='ArrowDown'?1:-1)+cmdR.length)%(cmdR.length||1);cmdDraw()}else if(k==='Enter'){e.preventDefault();cmdRun(cmdI)}return}
 const pop=$('#pop'); if(pop){if(k==='Escape'){e.preventDefault();closePop(true);return}if(k==='Tab'){closePop(true);return}
  const I=$$('.mi',pop),i=I.indexOf(el),j={ArrowDown:i+1,ArrowUp:i-1,Home:typing?null:0,End:typing?null:I.length-1}[k];if(j!=null&&I.length){e.preventDefault();I[(j+I.length)%I.length].focus()}
  if(typing&&k==='Enter'&&I[0])I[0].click();return}
 if(el.dataset.grip&&(k==='ArrowUp'||k==='ArrowDown')){e.preventDefault();const id=el.dataset.grip;const i=S.accounts.findIndex(a=>a.id===id),t=clamp(i+(k==='ArrowUp'?-1:1),0,accList().length-1);moveAcc(id,t);render();say(`${acc(id).name} moved to ${t+1}`);return}
 if(el.id==='sq'&&(k==='ArrowDown'||k==='Enter')){const f=$('.sdrop a');if(f){e.preventDefault();k==='Enter'?f.click():f.focus()}return}
 const list=el.closest('.seg,#sug,#ml,.sdrop'); if(list&&/^Arrow/.test(k)&&!e.ctrlKey){const I=$$('button,a',list),i=I.indexOf(el),d=k==='ArrowDown'||k==='ArrowRight'?1:-1,n=I[i+d];if(n){e.preventDefault();n.focus();if(list.id==='sug')n.click()}return}
 if(typing||dlg().open||e.ctrlKey||e.altKey||e.metaKey||!S.accounts.length||el.closest('svg')) return;
 if(/^[1-5]$/.test(k)) go(NAV[k-1][0]); else if(k.toLowerCase()==='w'){e.preventDefault();$('.acsw').click()} else if(k.toLowerCase()==='n') login(); else if(k==='?') help(); else if(k==='Escape'&&S.view==='profile'&&S.open){S.open=null;render()};
});

/* Ziehen mit Pointer-Events, damit es in Tauris WebView ohne HTML5-Drag funktioniert */
document.addEventListener('pointerdown',e=>{
 const g=e.target.closest('[data-grip]'); if(!g||e.button) return; const row=g.closest('.ar'),box=row.parentElement; let y0=e.clientY,moved=false,cy=e.clientY,raf=0; e.preventDefault();g.focus({preventScroll:true});
 /* Am Rand der Liste mitscrollen */
 const auto=()=>{raf=requestAnimationFrame(auto);if(!moved)return;const b=box.getBoundingClientRect(),d=cy<b.top+26?-7:cy>b.bottom-26?7:0,s=box.scrollTop;if(!d)return;box.scrollTop+=d;const k=box.scrollTop-s;if(k){y0-=k;move({clientY:cy})}};
 const move=ev=>{cy=ev.clientY;if(!moved){if(Math.abs(ev.clientY-y0)<4)return;moved=true;row.classList.add('drag')}
  let dy=ev.clientY-y0,sib;
  while((sib=dy<0?row.previousElementSibling:row.nextElementSibling)&&Math.abs(dy)>sib.offsetHeight/2){const h=sib.offsetHeight,d=dy>0,st=box.scrollTop;box.insertBefore(row,d?sib.nextSibling:sib);box.scrollTop=st;y0+=d?h:-h;dy=ev.clientY-y0;if(!reduced()&&S.opt.anim)sib.animate([{transform:`translateY(${d?h:-h}px)`},{transform:'none'}],{duration:150,easing:'ease-out'})}
  row.style.transform=`translateY(${dy}px)`};
 const up=()=>{cancelAnimationFrame(raf);document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',up);if(!moved)return;const ids=$$('.ar',box).map(r=>r.dataset.id);S.accounts=ids.map(i=>acc(i));render()};
 raf=requestAnimationFrame(auto); document.addEventListener('pointermove',move);document.addEventListener('pointerup',up);document.addEventListener('pointercancel',up);
});

let tick=0;
setInterval(()=>{tick++;
 if(S.loading){S.loading+=2.2;if(S.loading>=100){S.loading=0;S.preview='normal';route();toast('100 matches loaded')}else if($('#ldt')){$('#ldt').textContent=loadT();$('#ldb').innerHTML=stack(S.loading,{n:25})}}
 if(tick%3) return;
 if(S.view==='game'&&S.client==='champselect'&&S.draft.locked&&!dlg().open){if((S.draft.go=(S.draft.go??5)-1)<=0){S.client='ingame';render();say('Game started')}else{const t=$('#dt');if(t)t.textContent=S.draft.go}}
 else if(S.view==='game'&&!S.draft.locked&&S.client==='champselect'&&!dlg().open){if(--S.draft.t<=0){S.draft.locked=true;render();say(S.draft.sel+' locked in')}else{const t=$('#dt');if(t)t.textContent=S.draft.t}}
 if(S.client==='queue'&&!dlg().open){S.q++;if(S.q>=90){S.client='found';S.q=S.opt.accept?3:10;if(S.view==='game')render()}else{const t=$('#qt');if(t)t.textContent=clock(S.q)}}
 else if(S.client==='found'){if(--S.q<=0){S.client='ready';route()}else{const t=$('#qt');if(t)t.textContent=S.q}}
 if(S.api==='down'&&!S.checking){if(--S.retryIn<=0){S.retryIn=60;S.retryN++}const t=$('#retry');if(t)t.textContent=retryText()}
},333);
let rz;new ResizeObserver(()=>{cancelAnimationFrame(rz);rz=requestAnimationFrame(()=>{$$('.ctip').forEach(t=>t.remove());drawGold();drawLp();lens($('#bar'),'bar')})}).observe($('#main'));
addEventListener('hashchange',route); $('#main').addEventListener('scroll',edge,{passive:true});

/* ---------- Icon ---------- */
async function loadIcon(){
 const v0=S.version;
 try{const c=new AbortController();setTimeout(()=>c.abort(),4000);const v=await(await fetch(DD+'/api/versions.json',{signal:c.signal})).json();if(v?.[0])S.version=v[0]}catch{}
 const u=`${DD}/cdn/${S.version}/img/item/3070.png`;
 await new Promise(ok=>{const i=new Image();i.onload=()=>{S.icon=u;ok()};i.onerror=ok;i.src=u});
 if(S.version!==v0) render();
 if(S.icon){$('#fav').href=S.icon;$('#fav').type='image/png';$$('.tear').forEach(t=>t.innerHTML=`<img src="${S.icon}" alt="" draggable="false">`)}
}
$('#splash').innerHTML=ticon(64)+stack(0,{n:16,h:9});$('#desk').innerHTML=`<button class="dicon" data-a="restore">${ticon(56)}<span>Tear</span></button><div class="taskb"><span class="sp"></span><button class="trayb" data-a="tray" aria-haspopup="menu" aria-expanded="false" aria-label="Tear in the tray">${ticon(22)}</button><span>14:32</span></div>`;
const pv=new URLSearchParams(location.search).get('state'); if(new URLSearchParams(location.search).get('window')==='live'){S.pop=true;const P=new URLSearchParams(location.search);if(CH[P.get('pick')])S.draft.sel=P.get('pick');if(P.get('side')==='red')S.side='red';document.body.classList.add('popout');history.replaceState(null,'',location.pathname+'?window=live#live')} if(PREV.some(p=>p[0]===pv)&&pv!=='normal') setPreview(pv); else route();
Promise.all([Promise.race([loadIcon(),new Promise(r=>setTimeout(r,2500))]),new Promise(r=>setTimeout(r,reduced()?0:650))]).then(()=>{$('#splash').classList.add('off');setTimeout(()=>$('#splash').remove(),250)});
