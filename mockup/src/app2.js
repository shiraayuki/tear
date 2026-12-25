/* ---------- 2 Draft ---------- */
const own=n=>{let g=0,w=0;S.accounts.forEach(a=>a.ch.forEach(c=>{if(c[0]===n){g+=c[1];w+=c[2]}}));return{g,w,p:g?w/g*100:null}};
const gone=n=>{const D=DRAFT;return D.bansA.includes(n)||D.bansE.includes(n)||Object.values(D.enemy).includes(n)||Object.values(D.ally).includes(n)||n===D.support||(S.draft.locked&&n===D.enemyBot)};
/* Überall echte Winrates statt Punkte: die Daten halten den Abstand zu 50 % */
const wrOf=x=>50+x, wrT=x=>nf(wrOf(x),1)+'%';
/* Erwartete Winrate im Draft: Mittel aus Matchup, Team und eigener Winrate (bei wenigen Spielen zur Mitte gezogen) */
function suggestions(){
 const mid=new Set([...S.accounts.flatMap(a=>a.ch.map(c=>c[0])).filter(n=>BYROLE.Mid.includes(n)),...Object.keys(DRAFT.info)]);
 return [...mid].filter(n=>!gone(n)).map(n=>{
  const h=hash(n), i=DRAFT.info[n]||[(h%50)/10-2.2,(h>>8)%45/10-1.2,null], o=own(n), adj=o.g?(o.p-50)*o.g/(o.g+15):-2;
  return {n,m:i[0],s:i[1],o,why:i[2]||(i[0]>=0?'Good lane into Viktor':'Hard lane into Viktor'),p:wrOf((i[0]+i[1]+adj)/3)};
 }).sort((a,b)=>b.p-a.p).slice(0,5);
}
const counters=n=>n==='Viktor'?Object.entries(DRAFT.info).filter(([x])=>x===S.draft.sel||!gone(x)).map(([x,i])=>[x,i[0]]).sort((a,b)=>b[1]-a[1]).slice(0,5):CNT[n]||[];
function teamStats(L){const c=L.filter(Boolean).map(n=>CH[n]);const ad=c.reduce((s,x)=>s+x[2]*x[3],0),t=c.reduce((s,x)=>s+x[3],0);return{ad:Math.round(ad/t*100),front:c.reduce((s,x)=>s+x[4],0),eng:c.reduce((s,x)=>s+x[5],0)}}
const lvl=v=>v>=8?['Strong',5]:v>=6?['Good',4]:v>=4?['Okay',3]:v>=2?['Weak',2]:['None',1];
const rune=(id,s)=>{const [n,p]=RUNE[id];return `<span class="rune" style="--s:${s}px" data-tip="${esc(n)}" role="img" aria-label="${esc(n)}">${pic(`${DD}/cdn/img/perk-images/Styles/${p}`)}</span>`};
const swi=(k,t)=>`<span class="swl"><b id="s-${k}">${t}</b><button class="sw" role="switch" aria-checked="${S.opt[k]}" aria-labelledby="s-${k}" data-a="opt" data-v="${k}"></button></span>`;
function vGame(){
 const head='<h1 class="sr">Game</h1>', c=S.client;
 if(c==='ingame') return vIngame(head);
 if(c==='closed') return `<div class="page">${head}${empty('power','Client closed','',`<button class="btn pri" data-a="cstart">Start client</button>`)}</div>`;
 if(c==='starting') return `<div class="page">${head}${empty('power','Client is starting','','<span class="spin"></span>')}</div>`;
 if(c==='queue'||c==='found') return `<div class="page">${head}<section class="panel queue"><span class="disp qt" id="qt" role="timer">${c==='found'?S.q:mmss(Math.floor(S.q/60),S.q%60)}</span><h2>${c==='found'?(S.opt.accept?'Match accepted':'Match found'):'In queue'}</h2><p class="muted">Ranked Solo/Duo</p>${c==='found'&&!S.opt.accept?`<button class="btn pri" data-a="accept" style="height:44px;padding:0 34px">Accept</button>`:''}${swi('accept','Auto accept')}</section></div>`;
 if(c==='ready'){const m=matches(acc())[0];return `<div class="page">${head}${empty('game','No game running','',m?`<button class="btn" data-a="go" data-v="profile/${m.id}">Open last game</button>`:'')}</div>`}
 const D=DRAFT, list=suggestions(), dr=S.draft; if((!dr.sel||gone(dr.sel))&&!dr.locked) dr.sel=list[0].n;
 const me=dr.sel, lk=dr.locked, mine={...D.ally,Mid:me,Support:D.support}, foe={...D.enemy,Bot:lk?D.enemyBot:null};
 const slot=(R,en)=>{
  const n=(en?foe:mine)[R], you=!en&&R==='Mid', other=Object.values(en?mine:foe), lane=en&&R==='Mid'&&!lk;
  const C=n?counters(n).map(([x,v])=>{const T=lane?'button':'span',hit=other.includes(x),t=`${x} ${wrT(v)} win rate${hit&&!lane?', picked':''}`;return `<${T} class="cn" data-tip="${esc(t)}" ${lane?`data-a="pick" data-v="${esc(x)}" aria-pressed="${x===me}" aria-label="${esc(t)}"`:''}>${ch(x,42)}${lane?'':`<span class="sr">${esc(x)}</span>`}<b class="${en?'win':'loss'}">${wrT(v)}</b></${T}>`}).join(''):'';
  return `<div class="ds ${you?'me':''}"><span class="row" data-tip="${R}">${role(R)}<span class="sr">${R}</span></span>${ch(n,52)}<b class="nmx">${n||'Open'}</b><div class="cns" role="group" aria-label="${n?`Counters to ${esc(n)}`:'No counters yet'}">${C}</div></div>`};
 const bans=b=>`<div class="bans" role="group" aria-label="Bans: ${esc(b.join(', '))}">${b.map(n=>`<span data-tip="Banned: ${esc(n)}">${ch(n,36,'ban')}</span>`).join('')}</div>`;
 const team=(en)=>`<section class="panel dt ${en?'en':''}" aria-label="${en?'Enemy team':'Your team'}"><div class="t"><h2>${en?'Enemy':'Your team'}</h2><span class="ct" data-tip="Win rate against this champion">Counters</span></div>${ROLES.map(R=>slot(R,en)).join('')}</section>`;
 const A=teamStats(Object.values(mine)), E=teamStats(Object.values(foe)), pg=RPAGE[me]||RPAGE.Ahri;
 const v=(l,x)=>`<span class="sl"><span>${l}</span><b class="${x<0?'loss':'win'}">${wrT(x)}</b></span>`;
 const sp=(t,l)=>`<span class="tcs" role="img" aria-label="${l}: ${t.ad}% physical, ${100-t.ad}% magic" data-tip="${t.ad}% physical, ${100-t.ad}% magic"><span class="split"><i class="phy" style="flex:${t.ad}"></i><i class="mag" style="flex:${100-t.ad}"></i></span></span>`;
 const lv=x=>{const [t,n]=lvl(x);return `<span class="lv" role="img" aria-label="${t}" data-tip="${t}">${[1,2,3,4,5].map(i=>`<i class="${i<=n?'f':''}"></i>`).join('')}</span>`};
 return `<div class="page gp">${head}
 <section class="panel strip" aria-label="Champion select"><h2 class="sr">${lk?`${me} locked in`:'Your turn'}</h2>${bans(D.bansA)}<span class="time" id="dt" role="timer" aria-label="Seconds left">${lk?dr.go??5:dr.t}</span>${bans(D.bansE)}</section>
 <div class="dg2">${team(0)}${team(1)}</div>
 <div class="d3"><section class="panel" aria-label="Suggestions"><h3>Suggestions</h3><div role="radiogroup" aria-label="Champion suggestions" id="sug">${list.map((x,i)=>`<button class="sg" role="radio" data-a="pick" data-v="${esc(x.n)}" data-tip="${esc(x.why)}" aria-checked="${x.n===me}" tabindex="${x.n===me||(!i&&!list.some(y=>y.n===me))?0:-1}" ${lk?'disabled':''}><span class="row">${ch(x.n,40)}<span class="sp"></span><b class="pt" data-tip="Expected win rate" aria-label="Expected win rate ${nf(x.p,1)}%">${nf(x.p,1)}%</b></span><b class="nm cut">${x.n}</b>${v('vs Viktor',x.m)}${v('Team',x.s)}<span class="sl"><span>You</span><b>${x.o.g?nf(x.o.p)+'%':'–'}</b></span></button>`).join('')}</div></section>
 <section class="panel" aria-label="Runes"><div class="row"><h3 class="sp">Runes for ${me}</h3>${dr.runes===me?`<span class="isact" role="status">${ic('check')}Imported</span>`:`<button class="btn sm ${dr.runes?'pri':''}" data-a="runes">Import</button>`}</div>${(()=>{const li=(x,z)=>`<li>${rune(x,z)}<b class="cut">${esc(RUNE[x][0])}</b></li>`;return `<div class="rn2"><ul>${li(pg[0],38)}${pg.slice(1,4).map(x=>li(x,28)).join('')}</ul><ul>${pg.slice(4).map(x=>li(x,28)).join('')}<li class="shd2">${SHP[ctype(me,'Mid')].map(x=>img2(`${DD}/cdn/img/perk-images/StatMods/StatMods${x}Icon.png`,SHARD[x],28)).join('')}</li><li class="shd2">${spellsOf(me,'Mid').map(x=>spell(x,28)).join('')}</li></ul></div>`})()}</section>
 <section class="panel tc" aria-label="Team check"><h3>Team check</h3><span class="muted">You</span><span class="muted">Enemy</span><span>Damage</span>${sp(A,'Your team')}${sp(E,'Enemy')}<span>Frontline</span>${lv(A.front)}${lv(E.front)}<span>Engage</span>${lv(A.eng)}${lv(E.eng)}</section></div></div>`;
}

/* ---------- 3 Live ---------- */
const ctype=(n,R)=>{const c=CH[n];return R==='Support'?(c[4]>=2?'st':'se'):R==='Bot'?'ad':c[4]>=2&&c[2]<.5?'ta':c[2]>=.7?'br':'ma'};
const build=(n,R,k)=>ITEMS[ctype(n,R)].slice(0,k);
const spellsOf=(n,R)=>['Flash',R==='Top'?'Teleport':R==='Jungle'?'Smite':R==='Bot'?'Barrier':R==='Support'?(ctype(n,R)==='st'?'Ignite':'Exhaust'):hash(n)%2?'Ignite':'Teleport'];
const pageOf=(n,R)=>ctype(n,R)==='ma'&&RPAGE[n]||RTYPE[ctype(n,R)];
const img2=(src,t,s,c='')=>`<span class="i2 ${c}" style="--s:${s}px" data-tip="${esc(t)}" role="img" aria-label="${esc(t)}">${pic(src)}</span>`;
const spell=(n,s)=>img2(`${DD}/cdn/${S.version}/img/spell/${SPELL[n]}.png`,n,s);
const setup=(n,R,s)=>{const p=pageOf(n,R),st=RUNE[p[4]][1].split('/')[0];return `<span class="setup">${spellsOf(n,R).map(x=>spell(x,s)).join('')}${rune(p[0],s)}${img2(`${DD}/cdn/img/perk-images/Styles/${STYLE[st]}.png`,st,s,'tree')}</span>`};
const kr=(k,d,a)=>d?nf((k+a)/d,1):'Perfect';
const clock=t=>mmss(Math.floor(t/60),t%60);
const formBar=(a,n)=>{const M=matches(a).slice(0,n),c=k=>M.filter(m=>res(m)[0]===k).length;return `<span class="fb" role="img" aria-label="Last ${M.length}: ${c('w')} wins, ${c('n')} losses">${[...M].reverse().map(m=>`<i class="${res(m)[0]}"></i>`).join('')}</span>`};
function liveTeams(){
 const D=DRAFT, mk=(C,en)=>ROLES.map((R,i)=>{const you=!en&&R==='Mid',p=you?acc():guest(LIVEN[R][en]);return{R,champ:C[i],you,hid:en&&R==='Support',p,st:p.ch.find(x=>x[0]===C[i])}});
 return [mk([D.ally.Top,D.ally.Jungle,S.draft.sel||'Vex',D.ally.Bot,D.support],0),mk([D.enemy.Top,D.enemy.Jungle,D.enemy.Mid,D.enemyBot,D.enemy.Support],1)];
}
/* Champion-Meisterschaft: Punkte aus Spielen geschätzt, Stufen nach den Schwellen des Spiels */
function mastery(p,champ,g){const t=g?g*(1700+hash(p.id+champ)%2400):900,T=[1800,6000,12600,21600,31600,42600];return{pts:t,lv:t>=42600?7+Math.floor((t-42600)/11000):1+T.filter(x=>t>=x).length}}
const kpt=x=>x>=1e6?nf(x/1e6,1)+'M':x>=1000?Math.round(x/1000)+'K':x;
/* Rollenverteilung: Anteil der Spiele je Rolle, die gespielte Rolle ist markiert */
function roles(p,R,st){
 const h=hash(p.id), off=p.role!==R, o=off?Math.ceil((st?.[1]||0)/p.games*100)+1+h%3:0, main=58+h%20, sh={[p.role]:main}; if(off) sh[R]=o;
 const rest=ROLES.filter(x=>!(x in sh)), w=rest.map(x=>1+hash(p.id+x)%9), sum=w.reduce((a,b)=>a+b,0); let left=100-main-o; rest.forEach((x,i)=>{sh[x]=i===rest.length-1?left:Math.round((100-main-o)*w[i]/sum);if(i<rest.length-1)left-=sh[x]});
 return `<div class="rls" role="img" aria-label="Main role ${p.role}, ${main}% of games. Plays ${R} now, ${sh[R]}% of games">${ROLES.map(x=>`<span class="${x===R?'now':''} ${x===R&&off?'off':''} ${x===p.role?'main':''}" data-tip="${x}, ${sh[x]}% of games">${role(x)}<b>${sh[x]}%</b></span>`).join('')}</div>`;
}
const SHARD={AdaptiveForce:'Adaptive force',AttackSpeed:'Attack speed',CDRScaling:'Ability haste',HealthScaling:'Scaling health',HealthPlus:'Health',Tenacity:'Tenacity'}, SHP={ad:['AttackSpeed','AdaptiveForce','HealthPlus'],br:['AttackSpeed','AdaptiveForce','HealthPlus'],ta:['AttackSpeed','HealthScaling','Tenacity'],ma:['AdaptiveForce','AdaptiveForce','HealthScaling'],se:['CDRScaling','AdaptiveForce','HealthScaling'],st:['CDRScaling','HealthScaling','HealthPlus']};
function runeList(champ,R){
 const p=pageOf(champ,R), li=(x,s)=>`<li>${rune(x,s)}<span class="cut">${esc(RUNE[x][0])}</span></li>`;
 return `<ul class="rnl"><li class="ks">${rune(p[0],36)}<b class="cut">${esc(RUNE[p[0]][0])}</b></li>${p.slice(1,4).map(x=>li(x,24)).join('')}</ul><ul class="rnl">${p.slice(4).map(x=>li(x,24)).join('')}</ul><div class="shd">${SHP[ctype(champ,R)].map(x=>img2(`${DD}/cdn/img/perk-images/StatMods/StatMods${x}Icon.png`,SHARD[x],24)).join('')}</div>`;
}
function liveCard({R,champ,you,hid,p,st},en){
 const r=rank(p.abs), L=(l,v,s='')=>`<div><dt>${l}</dt><dd>${v}${s?` <small>${s}</small>`:''}</dd></div>`, kk=CKEY[champ]||champ, ms=mastery(p,champ,st?.[1]), key=(en?'e':'a')+R, open=S.rn.has(key), nm=hid?'Hidden player':esc(p.name);
 return `<article class="lc ${you?'you':''} ${open?'rn':''}" data-k="${key}" aria-label="${nm}, ${esc(champ)}"><div class="art" style="--h:${CH[champ][1]}">${pic(`${DD}/cdn/img/champion/loading/${kk}_0.jpg`)}</div>
 <div class="ltop"><span data-tip="${R}" class="lro">${role(R)}<span class="sr">${R}</span></span><span class="sp"></span><button class="rnb" data-a="lrune" data-v="${key}" aria-expanded="${open}" aria-label="Runes of ${nm}, ${esc(champ)}">${setup(champ,R,22)}</button></div>
 <div class="lbody">${hid?`<b class="ln1">Hidden player</b><span class="lr muted">${champ}</span>`:`<a class="ln1 cut" href="#profile/${you?'':p.id}">${esc(p.name)}</a><span class="lr">${emb(p.abs)}<b class="nw">${r.t}</b>${r.none?'':`<small class="nw">${r.lp} LP</small>`}</span>`}
 ${open?runeList(champ,R):hid?'':`<dl>${L('Win rate',p.games?pct(p.wins,p.games)+'%':'–',p.games?`${p.games} games`:'')}</dl>${p.role?roles(p,R,st):''}
 <dl class="cst">${st?L(champ,pct(st[2],st[1])+'%',`${st[1]} games`):L(champ,'First game')}${st?L('KDA',kr(st[3],st[4],st[5]),`${nf(st[3],1)} / ${nf(st[4],1)} / ${nf(st[5],1)}`):''}${L('Mastery','Lv '+ms.lv,kpt(ms.pts))}</dl>${formBar(p,10)}`}</div></article>`;
}
function vIngame(head){
 const [A,E]=liveTeams(), T=S.side==='red'?[E,A]:[A,E];
 return `<div class="page lv5">${head}${T.map((t,i)=>`<section class="lt ${i?'red':'blue'}" aria-label="${t===A?'Your team':'Enemy team'}, ${i?'red':'blue'} side"><h2 class="sr">${t===A?'Your team':'Enemy team'}</h2><div class="lcs">${t.map(x=>liveCard(x,t===E)).join('')}</div></section>`).join('')}</div>`;
}

/* ---------- 4 Profile ---------- */
const prof=()=>S.sub?S.accounts.find(a=>a.id===S.sub)||guestById(S.sub)||acc():acc();
const lpOf=m=>m.remake?null:m.lp??(m.win?18+hash(m.id)%6:-(15+hash(m.id)%6));
const res=m=>m.remake?['d','Remake','draw']:m.win?['w','Win','win']:['n','Loss','loss'];
const kdaR=d=>d.d?(d.k+d.a)/d.d:d.k+d.a;
const mmss=(m,s)=>`${m}:${String(s).padStart(2,'0')}`;
const curMatch=()=>S.open&&matches(prof()).find(m=>m.id===S.open);
const who=m=>m.acc.guest?m.acc.name:'You';
function mList(a){const f=S.mf;return matches(a).filter(m=>(!f.champ||m.champ===f.champ)&&(f.q==='all'||m.queue===(f.q==='solo'?'Ranked Solo':'Ranked Flex')))}
function summary(m,d){
 const g=[],b=[],l=d.lead15,cd=Math.round(d.cs[15]-d.ocs[15]),hit=patterns(m.acc).find(p=>p.ids.has(m.id)),rv=d.deaths.filter(x=>x.riv).length,r=(A,x,y)=>(A[y]-A[x])/(y-x);
 if(l>250)g.push(`${nf(l)} gold ahead at 15 min`); if(cd>=8)g.push(`${cd} CS ahead at 15 min`); if(d.kp>=60)g.push(`${d.kp}% kill participation`); if(d.dmg>d.odmg)g.push(`More damage than ${m.opp}`); if(d.d<=3)g.push(`Only ${d.d} ${d.d===1?'death':'deaths'}`);
 if(d.leadLost)b.push(`Lost a ${nf(l)} gold lead`); if(rv)b.push(`${rv} ${rv===1?'death':'deaths'} in the river after 14 min`); if(d.drop)b.push(`CS fell from ${nf(r(d.cs,0,15),1)} to ${nf(r(d.cs,15,d.cs.length-1),1)} per min`); if(l<-250)b.push(`${nf(-l)} gold behind at 15 min`); if(d.d>=6)b.push(`${d.d} deaths`); if(d.vis<d.ovis)b.push('Less vision than '+m.opp);
 return [g.slice(0,2),b.slice(0,2),hit?[hit.tip]:[]];
}
const _r={};
function roster(m,d){
 if(_r[m.id]) return _r[m.id];
 const r=rng(m.acc.seed*577+m.i*89+3), T1=Math.max(d.k+4,Math.round((d.k+d.a)/d.kp*100)), T2=Math.max(d.ok+3,d.d,Math.round((d.ok+d.oa)/d.okp*100)), D=duos(m.acc);
 const name=(R,en)=>{const u=!en&&D.find(x=>x[0]===R);if(u&&hash(m.id+R)%100<u[2])return u[1];const L=PR[R].filter(n=>n!==m.acc.name&&!D.some(x=>x[1]===n)),k=(hash(m.id+R)>>>3)%L.length;return L[(k+(en?17:0))%L.length]};
 const split=(n,w)=>{const o=w.map(()=>0);for(let i=0;i<n;i++){let x=r()*w.reduce((a,b)=>a+b,0),j=0;while((x-=w[j])>0&&j<w.length-1)j++;o[j]++}return o};
 const mk=(comp,T,D,k0,d0,a0,cs0,dm0,vi0,en)=>{const w=ROLES.map(R=>R===m.role?0:{Top:3,Jungle:3,Mid:4,Bot:5,Support:1}[R]),K=split(Math.max(0,T-k0),w),X=split(Math.max(0,D-d0),w.map(x=>x?3:0));
  return ROLES.map((R,i)=>{const me=R===m.role,sup=R==='Support',cs=me?cs0:Math.round(d.dur*({Top:6.6,Jungle:5.8,Mid:7.4,Bot:7.8,Support:1.1}[R])*(.88+r()*.24)),k=me?k0:K[i],as=me?a0:Math.round((T-k)*(sup?.62:.4)*(.75+r()*.5)),p=me&&!en?m.acc:guest(name(R,en));
   return{R,champ:comp[R],you:me&&!en,p,k,d:me?d0:X[i],a:Math.min(as,T-k),cs,lv:clamp(Math.round((sup?2:4)+d.dur*.42),1,18),dmg:me?dm0:Math.round(d.dur*({Top:560,Jungle:480,Mid:700,Bot:740,Support:250}[R])*(.75+r()*.5)),vis:me?vi0:Math.round(d.dur*(sup?2:.75)*(.8+r()*.4)),items:build(comp[R],R,clamp(Math.round(d.dur/(sup?8:5.6)),2,6))}})};
 const ac=d.ac||{}, ec=d.ec||{}, c=(o,me)=>Object.fromEntries(ROLES.map(R=>[R,o[R]||(R===m.role?me:BYROLE[R][hash(m.id+R+me)%BYROLE[R].length])]));
 if(m.remake){const z=(o,me,en)=>ROLES.map(R=>({R,champ:c(o,me)[R],you:R===m.role&&!en,p:R===m.role&&!en?m.acc:guest(name(R,en)),k:0,d:0,a:0,cs:R===m.role?11:9,lv:3,dmg:0,vis:0,items:[]}));return _r[m.id]=[z(ac,m.champ),z(ec,m.opp,1)]}
 return _r[m.id]=[mk(ac,T1,T2,d.k,d.d,d.a,Math.round(last(d.cs)),d.dmg,d.vis),mk(ec,T2,T1,d.ok,Math.min(d.od,T1),d.oa,Math.round(last(d.ocs)),d.odmg,d.ovis,1)];
}
const plink=(p,c='')=>`<a class="${c}" href="#profile/${p.id}">${esc(p.name)}</a>`;
function teamTable(L,t,win){
 const mx=Math.max(1,...L.map(p=>p.dmg));
 return `<section class="tt" role="table" aria-label="${t}"><div class="tr th2" role="row"><h3 role="columnheader">${t} <span class="${win?'win':'loss'}">${win?'Win':'Loss'}</span></h3>${['KDA','Damage','CS','Vision','Items'].map(h=>`<span role="columnheader">${h}</span>`).join('')}</div>${L.map(p=>`<div class="tr ${p.you?'you':''}" role="row"><span class="row" role="cell" style="min-width:0">${ch(p.champ,36)}${setup(p.champ,p.R,16)}<span style="min-width:0">${plink(p.p,'cut pn')}<span class="sub cut" style="display:block">${rank(p.p.abs).t}</span></span></span><span class="kda nw" role="cell">${p.k} / ${p.d} / ${p.a}<small>${kr(p.k,p.d,p.a)} KDA</small></span><span class="dmg" role="cell">${nf(p.dmg)}<i style="--w:${p.dmg/mx*100}%"></i></span><span role="cell" class="num">${p.cs}</span><span role="cell" class="num">${p.vis}</span><span role="cell"><span class="its" role="img" aria-label="${p.items.length} items">${[0,1,2,3,4,5].map(i=>p.items[i]?itm(p.items[i]):'<i></i>').join('')}</span></span></div>`).join('')}</section>`;
}
function vOpen(m,d,A,E){
 const W=who(m), tab=S.mtab, tabs=`<div class="row mxt">${seg('mtab',[['score','Scoreboard'],['sum','Summary'],['build','Build']],tab,'Match details')}</div>`;
 if(tab==='score') return tabs+teamTable(A,m.acc.guest?m.acc.name+"'s team":'Your team',m.win)+teamTable(E,'Enemy team',!m.win);
 if(tab==='build'){
  const me=A.find(p=>p.you), pg=pageOf(m.champ,m.role), step=d.dur/(me.items.length+.6), ord=['Q','E','W','Q','Q','R','Q','E','Q','E','R','E','E','W','W','R','W','W'].slice(0,me.lv);
  return tabs+`<div class="bld"><h3>Items</h3><div class="itl">${me.items.map((x,i)=>`<span>${itm(x)}<small>${Math.round((i+1)*step)} min</small></span>`).join(ic('right'))}</div><h3>Runes</h3><div class="runes">${rune(pg[0],44)}${pg.slice(1,4).map(x=>rune(x,30)).join('')}<span class="vr"></span>${pg.slice(4).map(x=>rune(x,30)).join('')}</div><h3>Skills</h3><ol class="sk18" aria-label="Skill order">${ord.map((x,i)=>`<li class="k${x}"><b>${x}</b><small>${i+1}</small></li>`).join('')}</ol></div>`}
 S.death=clamp(S.death,0,Math.max(0,d.deaths.length-1)); const x=d.deaths[S.death], [G,B,N]=summary(m,d);
 const cmp=(l,a,b,f=nf)=>{const w=a>=b,mx=Math.max(a,b)||1;return `<span class="lb">${l}</span><${w?'b':'span class="lo"'}>${f(a)}</${w?'b':'span'}><span class="bars" aria-hidden="true"><span><i style="width:${a/mx*100}%"></i></span><span><i style="width:${b/mx*100}%"></i></span></span><${w?'span class="lo num"':'b class="num"'}>${f(b)}</${w?'span':'b'}>`};
 const s3=(i,t,L,cl)=>!L.length?'':`<div><span class="row ${cl}">${ic(i)}<b>${t}</b></span>${L.map(z=>`<p>${z}</p>`).join('')}</div>`;
 return tabs+`${m.acc.guest?'':`<section class="sum" aria-label="Summary">${s3('up','Went well',G,'win')}${s3('down','Cost you',B,'loss')}${s3('right','Next game',N,'acc')}</section>`}
 <div class="gl"><section aria-label="Gold"><header class="row"><h3>Gold</h3><span class="key"><span><i class="m" style="height:3px"></i>${esc(W)}</span><span><i style="height:3px;background:#B4C0D4"></i>${m.opp}</span></span></header><div class="chart" id="gold" style="height:360px"></div>
  ${x?`<div class="dinfo" aria-live="polite"><b class="disp" style="font-size:19px;min-width:54px">${mmss(x.min,x.sec)}</b><span class="comp">${x.by.map(n=>ch(n,30)).join('')}</span><span class="sp"><b>Killed by ${x.by.join(' and ')} ${x.where}</b><span class="sub" style="display:block">${x.why}</span></span><button class="ib" data-a="death" data-v="${S.death-1}" ${S.death?'':'disabled'} aria-label="Previous death">${ic('left')}</button><span class="sub nw">${S.death+1} of ${d.deaths.length}</span><button class="ib" data-a="death" data-v="${S.death+1}" ${S.death<d.deaths.length-1?'':'disabled'} aria-label="Next death">${ic('right')}</button></div>`:'<p class="dinfo">No deaths</p>'}</section>
 <section class="vs" aria-label="Lane"><h3>Lane</h3><div class="cmp">${cmp('Gold at 15 min',d.g[15],d.og[15])}${cmp('CS at 15 min',Math.round(d.cs[15]),Math.round(d.ocs[15]))}${cmp('KDA ratio',kdaR(d),(d.ok+d.oa)/d.od,v=>nf(v,1))}${cmp('Damage',d.dmg,d.odmg)}${cmp('Kill participation',d.kp,d.okp,v=>nf(v)+'%')}${cmp('Vision score',d.vis,d.ovis)}</div></section></div>`;
}
function matchRow(m){
 const d=detail(m),[c,t,cl]=res(m),[A,E]=roster(m,d),me=A.find(p=>p.you),cs=Math.round(last(d.cs)),lp=lpOf(m),op=S.open===m.id;
 const tm=T=>`<span class="tm">${T.map(p=>`<span class="${p.you?'you':''}">${ch(p.champ,17)}${p.you?`<b class="cut">${esc(p.p.name)}</b>`:plink(p.p,'cut')}</span>`).join('')}</span>`;
 return `<article class="mx ${c} ${op?'open':''}" id="m-${m.id}"><div class="mrow" data-m="${m.id}"><div class="mm"><b class="${cl}">${t}${lp==null?'':` <span>${sg(lp)} LP</span>`}</b><span>${m.queue}</span><span>${ago(m.t)}</span><span>${mmss(d.dur,d.durS)}</span></div>
 <div class="mc"><span class="cw">${ch(m.champ,56)}<i class="lvl">${me.lv}</i></span>${setup(m.champ,m.role,26)}</div>
 <div class="mk"><b>${d.k} / <span class="loss">${d.d}</span> / ${d.a}</b><span>${m.remake?'–':kr(d.k,d.d,d.a)+' KDA'}</span></div>
 <div class="ms"><span>${cs} CS <small>${nf(cs/(d.dur+d.durS/60),1)}/min</small></span>${m.remake?'':`<span>${d.kp}% <small>kill part.</small></span><span>${d.vis} <small>vision</small></span>`}</div>
 <div class="mi6" role="img" aria-label="${me.items.length} items">${[0,1,2,'t',3,4,5].map(i=>i==='t'?itm(m.role==='Support'?3364:3340):me.items[i]?itm(me.items[i]):'<i></i>').join('')}</div>
 <div class="mt">${tm(A)}${tm(E)}</div>
 ${m.remake?'<span></span>':`<button class="ib" data-a="mopen" data-v="${m.id}" aria-expanded="${op}" aria-label="${t}, ${esc(m.champ)} vs ${esc(m.opp)}, details">${ic(op?'up':'down')}</button>`}</div>${op&&!m.remake?`<div class="mxb">${vOpen(m,d,A,E)}</div>`:''}</article>`;
}
function rankCard(t,abs,w,l){const r=rank(abs);return `<section class="panel rk" aria-label="${t}">${emb(abs)}<div class="sp"><span class="sub">${t}</span><b class="rt">${r.t}</b>${r.none?'':`<span class="sub">${r.lp} LP</span>`}</div>${r.none?'':`<div class="num"><b class="rt">${pct(w,w+l)}%</b><span class="nw"><span class="win">${w}W</span> <span class="loss">${l}L</span></span></div>`}</section>`}
const kdaT=c=>`<b>${kr(c[3],c[4],c[5])}</b><small class="nw">${nf(c[3],1)} / ${nf(c[4],1)} / ${nf(c[5],1)}</small>`;
function last20(L){
 const M=L.slice(0,20), P=M.filter(m=>!m.remake), n=P.length||1, w=P.filter(m=>m.win).length, D=P.map(detail), s=k=>D.reduce((x,d)=>x+d[k],0)/n, C={}, R=40, U=2*Math.PI*R;
 P.forEach((m,i)=>{const c=C[m.champ]??={g:0,w:0,k:0,d:0,a:0};c.g++;c.w+=m.win;c.k+=D[i].k;c.d+=D[i].d;c.a+=D[i].a});
 const top=Object.entries(C).sort((a,b)=>b[1].g-a[1].g||b[1].w-a[1].w).slice(0,3), rm=M.length-P.length;
 return `<section class="panel l20" aria-label="Last ${M.length} games"><div class="row" style="gap:18px"><div class="don"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${R}" stroke="var(--cl)"/><circle cx="50" cy="50" r="${R}" stroke="var(--cw)" stroke-dasharray="${w/n*U} ${U}" transform="rotate(-90 50 50)"/></svg><b>${pct(w,n)}%</b></div><div><span class="sub">Last ${M.length}</span><b class="big2"><span class="win">${w}W</span> <span class="loss">${P.length-w}L</span>${rm?` <span class="draw">${rm}R</span>`:''}</b>${form({_L:M})}</div></div>
 <div><span class="sub">KDA</span><b class="big2">${kr(s('k'),s('d'),s('a'))}</b><span class="nw">${nf(s('k'),1)} / ${nf(s('d'),1)} / ${nf(s('a'),1)}</span><span class="sub">${nf(s('kp'))}% kill part.</span></div>
 <ul class="t3">${top.map(([c,x])=>`<li>${ch(c,34)}<span><b>${pct(x.w,x.g)}%</b> <span class="sub nw">${x.w}W ${x.g-x.w}L</span></span><span class="num"><b>${kr(x.k,x.d,x.a)}</b> <span class="sub">KDA</span></span></li>`).join('')}</ul></section>`;
}
function played2(a){
 const C={};matches(a).slice(0,20).filter(m=>!m.remake).forEach(m=>roster(m,detail(m))[0].forEach(p=>{if(!p.you){const c=C[p.p.name]??={p:p.p,g:0,w:0};c.g++;c.w+=m.win}}));
 return Object.values(C).filter(c=>c.g>1).sort((x,y)=>y.g-x.g).slice(0,4);
}
function vProfile(){
 const a=prof(), all=matches(a), r=rank(a.abs), f=S.mf, lvn=80+hash(a.id)%520, past=a.abs==null?[]:[['2025',a.abs-60-hash(a.id)%180],['2024',a.abs-260-hash(a.id+'x')%240]], tab=S.ptab;
 const head=`<section class="panel phead"><span class="pav">${av(a,84)}<i class="lvl">${lvn}</i></span><div class="sp" style="min-width:0"><h1 class="name cut">${esc(a.name)} <span>#${esc(a.tag)}</span></h1><div class="row past"><span class="tag">${a.region}</span>${past.map(([y,v])=>`<span class="tag">${y} ${rank(v).t}</span>`).join('')}</div><div class="row" style="margin-top:12px">${seg('ptab',[['over','Overview'],['champs','Champions']],tab,'Profile')}${tab==='over'&&all.length?`<span class="vr"></span>${seg('mq',[['all','All'],['solo','Solo'],['flex','Flex']],f.q,'Queue')}<label class="sr" for="mc">Champion</label><select class="sel" id="mc" data-c="mchamp"><option value="">All champions</option>${[...new Set(all.map(m=>m.champ))].sort().map(c=>`<option ${f.champ===c?'selected':''}>${c}</option>`).join('')}</select>`:''}</div></div>
 <div class="pr"><div class="pac" role="group" aria-label="Your accounts">${S.accounts.map(x=>`<a href="#profile/${x.id}" data-tip="${esc(x.name)}" aria-label="${esc(rid(x))}" ${x.id===a.id?'aria-current="page"':''}>${av(x,34)}</a>`).join('')}</div><div class="row"><span class="sub" id="upd" role="status">${S.checking?'Updating':S.upd===a.id?'Updated just now':'Updated 4 min ago'}</span><button class="btn pri" data-a="mcheck" ${S.checking?'disabled':''}>${ic('refresh')}Update</button></div></div></section>`;
 if(!all.length) return `<div class="page">${head}<div class="pg"><div class="col">${rankCard('Ranked Solo',null)}${rankCard('Ranked Flex',null)}</div><section class="panel pe">${ic('matches')}<h2>No matches yet</h2></section></div></div>`;
 if(tab==='champs'){
  const [sk,dir]=S.cs, val={n:c=>c[0],g:c=>c[1],w:c=>c[2]/c[1],k:c=>(c[3]+c[5])/c[4],c:c=>c[6]}, R=[...a.ch].sort((x,y)=>{const p=val[sk](x),q=val[sk](y);return (p<q?-1:p>q?1:0)*dir});
  const th=(k,t,c='')=>`<th class="${c}" aria-sort="${sk===k?(dir>0?'ascending':'descending'):'none'}"><button data-a="csort" data-v="${k}">${t}${sk===k?ic(dir>0?'up':'down'):''}</button></th>`;
  return `<div class="page">${head}<section class="panel ctab" aria-label="Champions"><table><thead><tr>${th('n','Champion')}${th('g','Games')}${th('w','Win rate')}${th('k','KDA')}${th('c','CS/min','num')}</tr></thead><tbody>${R.map(c=>`<tr><td><button class="row" data-a="cshow" data-v="${esc(c[0])}">${ch(c[0],38)}<b>${c[0]}</b></button></td><td><span class="wl"><i class="w" style="flex:${c[2]}">${c[2]}W</i><i class="n" style="flex:${c[1]-c[2]}">${c[1]-c[2]}L</i></span></td><td><b>${pct(c[2],c[1])}%</b> <span class="sub">${c[1]} games</span></td><td class="kt">${kdaT(c)}</td><td class="num">${nf(c[6],1)}</td></tr>`).join('')}</tbody></table></section></div>`}
 const L=mList(a), fx=a.abs-120-hash(a.id+'f')%260, fg=18+hash(a.id+'g')%50, fw=Math.round(fg*(.46+hash(a.id+'w')%12/100)), pw=played2(a);
 return `<div class="page">${head}<div class="pg"><div class="col">${rankCard('Ranked Solo',a.abs,a.wins,a.games-a.wins)}${rankCard('Ranked Flex',fx,fw,fg-fw)}
 <section class="panel cl7" aria-label="Champions"><header><h2 class="sp">Champions</h2><button class="btn sm" data-a="ptab" data-v="champs" aria-label="All champions">All</button></header>${a.ch.slice(0,6).map(c=>`<button data-a="mch" data-v="${esc(c[0])}" aria-pressed="${f.champ===c[0]}">${ch(c[0],36)}<span class="sp" style="min-width:0"><b class="cut">${c[0]}</b><small class="nw">${nf(c[6],1)} CS</small></span><span class="kt">${kdaT(c)}</span><span class="num"><b>${pct(c[2],c[1])}%</b><small class="nw">${c[1]} games</small></span></button>`).join('')}</section>
 ${pw.length?`<section class="panel cl7" aria-label="Played with"><header><h2>Played with</h2></header>${pw.map(x=>`<a href="#profile/${x.p.id}">${av(x.p,36)}<span class="sp" style="min-width:0"><b class="cut">${esc(x.p.name)}</b><small>${rank(x.p.abs).t}</small></span><span class="num"><b>${pct(x.w,x.g)}%</b><small class="nw">${x.g} games</small></span></a>`).join('')}</section>`:''}</div>
 <div class="col">${L.length?last20(L):''}
 <div id="ml">${L.slice(0,S.shown).map(matchRow).join('')||`<section class="panel pe"><h2>No matches found</h2><button class="btn sm" data-a="mclear">Show all</button></section>`}</div>
 ${L.length>S.shown?`<button class="btn more" data-a="mmore">Load more</button>`:''}</div></div></div>`;
}

/* ---------- Suche: Spieler und Champions ---------- */
const roleOf=n=>ROLES.find(R=>BYROLE[R].includes(n));
const champs=()=>Object.keys(CH).sort();
/* Werte aller Spieler eines Patches (kommen später vom eigenen Server) */
const cstat=(n,R)=>{const h=hash(n+(R||''));return{wr:47+h%60/10,pr:1.5+(h>>>6)%140/10,br:(h>>>12)%260/10,g:4000+(h>>>3)%60000}};
const navOf=()=>S.view==='profile'&&S.sub&&!acc(S.sub)?'search':S.view;
/* Letzte 5 Suchen: Spieler als p:id, Champions als c:Name */
const recentItem=k=>{const [t,v]=[k[0],k.slice(2)];if(t==='p'){const g=guestById(v);return g&&{h:'profile/'+g.id,i:av(g,32),t:`<b>${esc(g.name)}</b><span class="faint"> #${esc(g.tag)}</span>`,s:`${g.region}, ${rank(g.abs).t}`}}return CH[v]&&{h:'search/'+encodeURIComponent(v),i:ch(v,32),t:`<b>${v}</b>`,s:roleOf(v)||'Champion'}};
function srResults(){
 const q=S.sq.trim(), n=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'\s.#]/g,''), Q=n(q);
 const row=x=>`<a href="#${x.h}" role="option">${x.i}<span class="sp cut">${x.t}</span><small>${x.s}</small></a>`;
 if(!Q){const R=S.recent.map(recentItem).filter(Boolean);return R.length?`<div class="gr">Recent</div>${R.map(row).join('')}`:''}
 const P=POOL.filter(x=>n(x).includes(Q.split('#')[0]?n(q.split('#')[0]):Q)).slice(0,5).map(g=>recentItem('p:'+gid(g))), C=champs().filter(c=>n(c).includes(Q)).slice(0,5).map(c=>recentItem('c:'+c));
 return (C.length?`<div class="gr">Champions</div>${C.map(row).join('')}`:'')+(P.length?`<div class="gr">Players</div>${P.map(row).join('')}`:'')||'<p class="sub" style="padding:14px 12px">Nothing found</p>';
}
function vSearch(){
 if(S.champ) return vChamp(S.champ);
 return `<div class="page shome"><h1 class="sr">Search</h1><div class="sbox"><div class="sq">${ic('search')}<input id="sq" value="${esc(S.sq)}" placeholder="Name#Tag or champion" role="combobox" aria-expanded="false" aria-controls="sres" aria-label="Search players and champions" autocomplete="off" spellcheck="false">${S.sq?`<button class="ib" data-a="sqclear" aria-label="Clear">${ic('x')}</button>`:''}</div><div class="sdrop" id="sres" role="listbox" aria-label="Results">${srResults()}</div></div></div>`;
}
function vChamp(n){
 const Rs=ROLES.filter(R=>BYROLE[R].includes(n)), R=Rs.includes(S.crole)?S.crole:Rs[0]||'Mid', st=cstat(n,R), o=own(n), k=CKEY[n]||n;
 const weak=(CNT[n]||BYROLE[R].filter(x=>x!==n).sort((a,b)=>hash(n+a)-hash(n+b)).slice(0,5).map((x,i)=>[x,2.8-i*.45])).map(([x,v])=>[x,50-v]);
 const strong=BYROLE[R].filter(x=>x!==n&&!weak.some(w=>w[0]===x)).sort((a,b)=>hash(a+n)-hash(b+n)).slice(0,5).map((x,i)=>[x,50+3.1-i*.5]);
 const mu=(t,L,c)=>`<section class="panel cl7" aria-label="${t}"><header><h2>${t}</h2></header>${L.map(([x,w])=>`<a href="#search/${encodeURIComponent(x)}">${ch(x,36)}<span class="sp" style="min-width:0"><b class="cut">${x}</b><small>${nf(cstat(x).g/9)} games</small></span><span class="num"><b class="${c}">${nf(w,1)}%</b><small>win rate</small></span></a>`).join('')}</section>`;
 const mine=S.accounts.map(a=>[a,a.ch.find(c=>c[0]===n)]).filter(x=>x[1]);
 const F=(l,v,s='')=>`<div><dt>${l}</dt><dd>${v}${s?` <small>${s}</small>`:''}</dd></div>`;
 return `<div class="page"><section class="panel chd"><div class="art">${pic(`${DD}/cdn/img/champion/splash/${k}_0.jpg`)}</div>
 <a class="btn sm bk" href="#search">${ic('left')}Search</a>
 <div class="row" style="gap:18px;align-items:flex-end">${ch(n,76)}<div class="sp" style="min-width:0"><h1>${n}</h1><div class="row" style="margin-top:10px">${Rs.length>1?seg('crole',Rs.map(x=>[x,role(x)+x]),R,'Role'):`<span class="tag">${R}</span>`}</div></div>
 <dl class="facts">${F('Win rate',nf(st.wr,1)+'%')}${F('Pick rate',nf(st.pr,1)+'%')}${F('Ban rate',nf(st.br,1)+'%')}${F('Your games',o.g?`${o.g}`:'None',o.g?`${nf(o.p)}%`:'')}</dl></div></section>
 <div class="pg"><div class="col">
  <section class="panel"><header><h2>Build</h2></header><div class="bld">${build(n,R,6).map(itm).join('')}</div><div class="row" style="margin-top:16px;gap:8px">${spellsOf(n,R).map(x=>spell(x,32)).join('')}</div></section>
  <section class="panel"><header><h2>Runes</h2></header>${runeList(n,R)}<div class="row" style="margin-top:16px"><button class="btn" data-a="cimport">${ic('down')}Import runes</button></div></section>
 </div><div class="col"><div class="mu2">${mu('Strong against',strong,'win')}${mu('Weak against',weak,'loss')}</div>
  <section class="panel cl7" aria-label="Your accounts"><header><h2>Your accounts</h2></header>${mine.length?mine.map(([a,c])=>`<a href="#profile/${a.id}">${av(a,36)}<span class="sp" style="min-width:0"><b class="cut">${esc(a.name)}</b><small>${c[1]} games</small></span><span class="kt">${kdaT(c)}</span><span class="num"><b>${pct(c[2],c[1])}%</b><small>win rate</small></span></a>`).join(''):`<p class="sub">No games on ${n}</p>`}</section>
 </div></div></div>`;
}

/* ---------- Einstellungen ---------- */
const KEYS=[['Search','Ctrl K'],['Switch section','1 to 5'],['Switch account','W'],['Add account','N'],['Move account','Handle, then arrow keys'],['Close','Esc'],['Shortcuts','?']];
const keyTable=()=>`<dl>${KEYS.map(([t,k])=>`<div class="opt" style="padding:10px 0"><dt class="sp">${t}</dt><dd><kbd>${k}</kbd></dd></div>`).join('')}</dl>`;
function vSettings(){
 const sw=(k,t,s)=>`<div class="opt"><div><b id="o-${k}">${t}</b>${s?`<span class="sub">${s}</span>`:''}</div><button class="sw" role="switch" aria-checked="${S.opt[k]}" aria-labelledby="o-${k}" data-a="opt" data-v="${k}"></button></div>`, G=(t,h)=>`<section class="panel"><h2>${t}</h2>${h}</section>`;
 return `<div class="page st"><h1 class="sr">Settings</h1>
 ${G('App',sw('autostart','Start with Windows')+sw('tray','Keep running in the tray')+sw('notify','Notify after a game')+sw('update','Automatic updates')+`<div class="opt"><div><b>Version 0.1.0</b><span class="sub">Up to date</span></div><button class="btn sm" data-a="upd">Check now</button></div>`)}
 <div class="page">${G('Game',sw('accept','Auto accept')+`<div class="opt"><div><b>Riot Client</b><span class="sub">C:\\Riot Games\\Riot Client</span></div><button class="btn sm" data-a="findpath">Find again</button></div>`)}${G('Look',sw('wall','Champion wallpaper')+sw('solid','Reduce transparency'))}</div>
 <p class="panel legal">Tear isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.</p></div>`;
}

/* ---------- Start und Laden ---------- */
const vFirst=()=>`<div class="first"><div>${ticon(64)}<h1>All your accounts in one place</h1><div class="row" style="margin-top:28px"><button class="btn pri" style="height:42px;padding:0 20px;font-size:15px" data-a="add">Add account</button></div></div></div>`;
function vLoading(){
 const b=(w,h,s='')=>`<div class="sk" style="width:${w};height:${h}px;${s}"></div>`, line=(h,r)=>`<div style="height:${h}px;display:flex;align-items:center;gap:20px;padding:0 12px">${b(r+'px',r,r>38?'':'border-radius:50%')}${b('22%',14)}${b('12%',14)}${b('28%',10)}<span class="sp"></span>${b('9%',14)}</div>`;
 const P=(h,s='')=>`<div class="panel" style="height:${h}px;${s}">${b('32%',17)}${b('100%',h-76,'margin-top:18px')}</div>`, slots=`<div class="panel dcol">${b('60%',18,'align-self:center')}${b('100%',74).repeat(5)}</div>`;
 const body={accounts:`<div class="panel"><div class="row" style="gap:16px">${b('52px',52,'border-radius:50%')}${b('280px',26)}</div>${b('100%',150,'margin-top:22px')}</div><div class="panel list">${line(68,36).repeat(5)}</div>`,
  game:`<div class="dg2">${slots.repeat(2)}</div>`,profile:`${P(140)}<div class="pg"><div class="col">${P(96).repeat(2)}${P(360)}</div><div class="col">${P(140)}${P(104).repeat(5)}</div></div>`}[S.view];
 return `<div class="page" aria-busy="true"><h1 class="sr">${NAV.find(n=>n[0]===S.view)[1]}</h1><div class="head"><span style="font-size:13px" id="ldt">${loadT()}</span><span style="width:240px" id="ldb">${stack(S.loading,{n:25})}</span></div>${body}</div>`;
}
const loadT=()=>`${Math.floor(S.loading)} of 100 matches`;
