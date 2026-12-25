import {MOCKUP,ROOT,OUT,open_browser} from './env.mjs';
import fs from 'fs';
const U=MOCKUP;
const b=await open_browser({ignoreDefaultArgs:['--hide-scrollbars']}); const errs=[];
const p=await b.newPage({viewport:{width:1440,height:900}}); p.setDefaultTimeout(6000);
p.on('pageerror',e=>errs.push(e.stack.slice(0,500)));
let f=0; const ok=(n,c)=>{if(!c)f++;console.log(c?'ok  ':'FAIL',n)};
const T=s=>p.locator(s).first().innerText(), w=t=>p.waitForTimeout(t), A=(a,v)=>`[data-a="${a}"]`+(v!=null?`[data-v="${v}"]`:'');
const order=()=>p.$$eval('.ar',r=>r.map(x=>x.dataset.id).join());
async function part(n,fn){try{await fn()}catch(e){f++;console.log('FAIL',n,e.message.split('\n').slice(0,3).join(' | '))}}

await part('Accounts',async()=>{
 await p.goto(U);await w(1500);
 ok('Kein Tear-Icon im Rahmen',!(await p.$('#bar .tear,#nav .tear,#main .tear')));
 ok('Account ganz links, Fläche so breit wie der Inhalt',await p.evaluate(()=>{const b=$('#bar .acsw');if(!b)return true;const r=b.getBoundingClientRect(),c=[...b.children].reduce((w,e)=>w+e.getBoundingClientRect().width,0);return r.left<=8&&r.width<c+60}));
 ok('Favicon',/3070\.png/.test(await p.$eval('#fav',x=>x.href)));
 const g=await p.locator('[data-grip=nacht]').boundingBox();await p.mouse.move(g.x+10,g.y+10);await p.mouse.down();for(let i=1;i<=11;i++)await p.mouse.move(g.x+10,g.y+10+i*10);await p.mouse.up();
 ok('Drag: '+await order(),(await order()).startsWith('kalt,keks,nacht'));
 await p.focus('[data-grip=nacht]');await p.keyboard.press('ArrowUp');await p.keyboard.press('ArrowUp');
 ok('Tastatur-Reihenfolge, Fokus bleibt',(await order()).startsWith('nacht,kalt')&&await p.evaluate(()=>document.activeElement.dataset.grip==='nacht'));
 await p.click(A('more','winter'));await p.locator('#pop .mi').last().click();await p.locator('#dlg .foot .btn').last().click();ok('Account entfernen',!(await order()).includes('winter'));
 await p.locator('.toast button').last().click();ok('Undo',(await order()).includes('winter'));
});
await part('Wechsel',async()=>{
 await p.click('.ar[data-id=kalt] .id b');ok('Klick auf Zeile zeigt Account, wechselt nicht',!(await p.isVisible('#steps'))&&(await T('.hero h1')).includes('Coldfront')&&(await T('.acsw')).includes('Nightshift')&&(await T('.ar.on')).includes('Nightshift'));
 await p.click('.ar[data-id=winter]',{position:{x:600,y:8}});ok('Account ohne Rang zeigt Platzierung',(await T('.hero')).includes('placement'));await p.click('.ar[data-id=kalt]',{position:{x:600,y:8}});ok('Graph vom gewaehlten Account',(await p.getAttribute('#lpg svg','aria-label')).includes('Platinum I 88 LP'));
 await p.click(A('opt','login'));ok('Auto login',await p.$eval(A('opt','login'),x=>x.ariaChecked==='true'));
 await p.click(A('switch','kalt'));ok('Switch wechselt',await p.isVisible('#steps'));await w(4300);
 ok('Wechsel fertig',(await T('.acsw')).includes('Coldfront')&&!(await p.isVisible('#dlg')));
 await p.keyboard.press('w');await p.keyboard.press('ArrowUp');await p.keyboard.press('Escape');ok('Schnellwechsel per W, Esc',!(await p.$('#pop')));
 await p.click(A('switch','nacht'));await w(1200);await p.click(A('dcancel'));ok('Abbruch behaelt Account',(await T('.acsw')).includes('Coldfront'));
 await p.click(A('relogin','traene'));await p.click(A('dgo'));await w(7200);ok('Neu anmelden, dann Wechsel',(await T('.acsw')).includes('Tearflow'));
 await p.click(A('switch','nacht'));await w(4200);
});
await part('Tasten',async()=>{for(const [k,h] of [['2','Game'],['3','Nightshift #EUW'],['4','Search'],['5','Settings']]){await p.keyboard.press(k);await w(80);ok('Taste '+k,(await T('main h1'))===h)}});
await part('Neu',async()=>{
 await p.goto(U+'?n=1#accounts');await w(1000);
 ok('Letzte 20 je Account',await p.$$eval('.form',f=>f.length===6&&f.every(x=>x.children.length===20)&&f.some(x=>x.querySelector('.d'))));
 await p.click(A('copyset'));await p.locator('input[name=t]').first().uncheck();await p.click(A('copyok'));ok('Einstellungen kopieren',(await p.locator('.toast').last().innerText()).includes('5 accounts'));
 await p.click(A('palette'));await w(400);ok('Suche per Knopf, Fokus im Feld',await p.evaluate(()=>document.activeElement.id==='q'));await p.keyboard.press('Escape');
 await p.locator(A('min')).first().click();await p.click(A('tray'));await p.locator('#pop '+A('switch','kalt')).click();await w(4300);ok('Wechsel im Infobereich',await p.evaluate(()=>S.active==='kalt'));await p.click(A('restore'));
 await p.goto(U+'?n=2#draft');await w(1000);ok('Bans 5+5',(await p.$$('.bans .ch')).length===10);
 await p.click(A('runes'));ok('Runen importiert',(await T('.d3')).includes('Imported'));await p.evaluate(()=>{S.draft.t=1});await w(1300);await w(6500);ok('Wechselt von selbst ins Spiel, 10 Spieler',(await p.$$('.lc')).length===10&&await p.evaluate(()=>S.client==='ingame'&&location.hash==='#game'));
 ok('Versteckter Spieler ohne Werte',await p.$$eval('.lc',c=>c.filter(x=>/Hidden player/.test(x.innerText)&&!/%/.test(x.innerText)).length===1));
 ok('Keine Spielwerte',!/\bCS\b|Level|Kill part|\d+:\d\d/.test(await p.innerText('#main'))&&!(await p.$('.lc .itm')));ok('Rollen ergeben 100 %, zwei auf fremder Rolle',await p.$$eval('.rls',r=>r.length===9&&r.every(x=>[...x.querySelectorAll('b')].reduce((a,b)=>a+parseInt(b.innerText),0)===100)&&r.filter(x=>x.querySelector('.off')).length===2)&&!/autofill/i.test(await p.innerText('#main')));
 await p.locator('.lc').nth(7).click({position:{x:60,y:70}});ok('Klick auf Karte zeigt Runen',(await p.$$('.lc.rn .rnl .rune')).length===6&&(await p.$$('.lc.rn .shd .i2')).length===3&&await p.evaluate(()=>S.view==='game'));
 await p.locator('.lc').nth(9).locator('.rnb').focus();await p.keyboard.press('Enter');ok('Runen per Tastatur, Fokus bleibt',(await p.$$('.lc.rn')).length===2&&await p.evaluate(()=>document.activeElement.classList.contains('rnb')));
 await p.locator('.lc').nth(7).click({position:{x:60,y:70}});await p.locator('.lc').nth(9).click({position:{x:60,y:70}});ok('Runen wieder zu',(await p.$$('.lc.rn')).length===0);
 await p.keyboard.press('1');await w(100);ok('Status In game',(await T('.ar.on')).includes('In game'));await p.keyboard.press('2');await w(100);ok('Bleibt im Spiel',(await p.$$('.lc')).length===10);
 const [pp]=await Promise.all([p.waitForEvent('popup'),p.click(A('popout'))]);await pp.waitForTimeout(1500);ok('Eigenes Live-Fenster',await pp.evaluate(()=>document.body.classList.contains('popout')&&document.querySelectorAll('.lc').length===10));await pp.close();
 await p.goto(U+'?state=queue');await w(8200);ok('Match gefunden, Annehmen',await p.isVisible(A('accept')));await p.click(A('accept'));ok('Danach Draft',(await p.$$('.sg')).length===5);
 await p.goto(U+'?state=queue&b=1');await w(900);await p.click(A('opt','accept'));await w(7000);ok('Auto accept',(await T('.queue')).includes('accepted'));await w(4000);ok('Auto accept fuehrt in den Draft',(await p.$$('.sg')).length===5);
 const bad=await p.evaluate(()=>{const o=[];for(const a of BASE.concat(EXTRA,POOL.slice(0,30).map(guest)))for(const m of matches(a)){if(m.remake)continue;const d=detail(m),[A,E]=roster(m,d),s=(T,k)=>T.reduce((x,y)=>x+y[k],0);if(s(A,'k')!==s(E,'d')||s(E,'k')!==s(A,'d'))o.push(m.id+':'+[s(A,'k'),s(E,'d'),s(E,'k'),s(A,'d')])}return o});ok('Kills und Tode passen '+bad.length+' '+bad.slice(0,4),!bad.length);
 await p.goto(U+'?o=1#overview');await w(900);ok('Alter Link zeigt Accounts',(await T('main h1'))==='Accounts');await p.goto(U+'?n=5#accounts');await w(900);
 ok('Kein Deutsch',!/[äöüß]|\b(Sieg|Niederlage|und|oder|Einstellungen)\b/.test(await p.evaluate(()=>['accounts','game','ingame','profile','settings'].map(v=>{S.client=v==='ingame'?'ingame':'champselect';S.view=v==='ingame'?'game':v;render();return document.body.innerText}).join(' '))));
 await p.goto(U+'?n=6#accounts');await w(700);
});
await part('Draft',async()=>{
 await p.keyboard.press('2');await w(80);ok('5 Vorschlaege',(await p.$$('.sg')).length===5);ok('Bans aussen, Zeit in der Mitte',await p.evaluate(()=>{const c=[...document.querySelectorAll('.strip>:not(.sr)')].map(e=>e.getBoundingClientRect()),s=$('.strip').getBoundingClientRect();return c.length===3&&c[0].left-s.left<20&&s.right-c[2].right<20&&Math.abs((c[1].left+c[1].right)-(s.left+s.right))<3}));
 ok('Alle Plaetze sehen gleich aus',await p.$$eval('.ds',d=>new Set(d.map(x=>{const c=getComputedStyle(x);return [c.backgroundColor,c.boxShadow,c.outlineStyle,c.borderStyle].join()})).size===1)&&await p.$$eval('.sg',d=>new Set(d.map(x=>{const c=getComputedStyle(x);return [c.backgroundColor,c.boxShadow].join()})).size===1));
 await w(400);ok('Draft fuellt das Fenster',await p.evaluate(()=>Math.abs(innerHeight-10-$('.d3').getBoundingClientRect().bottom)<2));
 ok('Kein Lock-in-Knopf',!/lock in/i.test(await p.innerText('#main')));
 ok('Counter neben jedem Champion',await p.$$eval('.ds',r=>r.length===10&&r.filter(x=>x.querySelectorAll('.cn').length===5).length===9));
 await p.focus('.sg[aria-checked=true]');await p.keyboard.press('ArrowRight');ok('Vorschlag per Pfeil',(await T('.ds.me .nmx'))==='Ahri');
 await p.click('.en .cn[data-v=Hwei]');ok('Counter waehlbar',(await T('.ds.me .nmx'))==='Hwei');await p.click('.sg[data-v=Ahri]');
 await p.keyboard.press('1');await w(80);await p.click(A('switch','kalt'));ok('Dodge-Warnung',(await T('#dlg h2')).includes('Leave'));await p.click(A('dx'));
 await p.keyboard.press('2');await w(80);await p.evaluate(()=>{S.draft.t=1});await w(1300);ok('Zeit um: Pick steht',(await p.textContent('.strip h2')).includes('Ahri locked in')&&!/locked|your turn/i.test(await p.locator('.strip .time').innerText())&&/^\d$/.test(await T('#dt'))&&(await T('.dt.en')).includes("Kai'Sa"));
 await p.goto(U+'?z=1#draft/pool');await w(900);ok('Alter Pool-Link zeigt Draft',(await p.$$('.sg')).length===5);
 ok('Seitenleiste bis unten, Einstellungen zuletzt',await p.evaluate(()=>{const n=$('#nav').getBoundingClientRect(),l=$('#nav a:last-child').getBoundingClientRect();return Math.round(n.bottom)===innerHeight&&n.left===0&&n.bottom-l.bottom<9&&/Settings/.test($('#nav a:last-child').innerText)}));
});
await part('Suche',async()=>{
 await p.goto(U+'?s=1#search');await w(900);ok('Suche: Tab aktiv',(await T('#nav a[aria-current] span:last-child'))==='Search');
 ok('Suche: nur das Feld, Mitte, schmal',await p.evaluate(()=>{const b=$('.sbox').getBoundingClientRect(),m=$('#main .page').getBoundingClientRect();return b.width<=600&&Math.abs((b.left+b.right)/2-(m.left+m.right)/2)<2&&!$('.cgrid')}));
 ok('Suche: Liste zu',!(await p.isVisible('.sdrop')));
 await p.click('#sq');await w(250);ok('Suche: letzte 5 beim Klick',(await p.isVisible('.sdrop'))&&(await p.$$('.sdrop a')).length===5);
 await p.fill('#sq','ah');await w(150);ok('Suche: Champion gefunden',(await T('.sdrop a .cut b'))==='Ahri');
 ok('Suche: Fokus bleibt im Feld',await p.evaluate(()=>document.activeElement.id==='sq'));
 await p.keyboard.press('Enter');await w(600);ok('Suche: Enter öffnet Champion',(await T('main h1'))==='Ahri');
 await p.goto(U+'?s=3#search');await w(700);await p.click('#sq');await p.fill('#sq','moss');await w(150);ok('Suche: Spieler gefunden',(await p.$$('.sdrop a[href^="#profile"]')).length>=1);
 await p.click('.sdrop a[href^="#profile"]');await w(500);ok('Suche: fremdes Profil unter Search',(await T('#nav a[aria-current] span:last-child'))==='Search');
 await p.goto(U+'?s=4#search');await w(700);await p.click('#sq');await w(200);ok('Suche: zuletzt geöffnet steht oben',/Moss/.test(await T('.sdrop a .cut')));
 await p.goto(U+'?s=2#search/Ahri');await w(900);ok('Champion-Seite',(await T('main h1'))==='Ahri'&&(await p.$$('.mu2 .cl7 a')).length===10&&/%$/.test(await T('.chd .facts dd')));
});
await part('Accounts neu',async()=>{
 await p.goto(U+'?acc=1#accounts');await w(900);
 const vis=()=>p.evaluate(()=>{const b=$('#al').getBoundingClientRect();return [...$('#al').children].filter(r=>{const q=r.getBoundingClientRect();return q.top>=b.top-1&&q.bottom<=b.bottom+1}).map(r=>r.dataset.id)});
 ok('Genau 5 Accounts sichtbar, Seite scrollt nicht',(await vis()).length===5&&await p.evaluate(()=>$('#main').scrollHeight<=$('#main').clientHeight));
 await p.hover('.ar[data-id=keks]');await p.mouse.wheel(0,400);await w(400);ok('Liste scrollt in der Box',(await vis()).includes('spaet')&&await p.evaluate(()=>$('#main').scrollTop===0));
 const y=await p.evaluate(()=>$('#al').scrollTop);await p.evaluate(()=>render());ok('Scrollstand bleibt',y>0&&y===await p.evaluate(()=>$('#al').scrollTop));
 await p.evaluate(()=>{$('#al').scrollTop=0});await p.hover('.ar[data-id=nacht]');const g=await (await p.$('.ar[data-id=nacht] .grip')).boundingBox(),L=await (await p.$('#al')).boundingBox();await p.mouse.move(g.x+9,g.y+9);await p.mouse.down();await p.mouse.move(g.x+9,L.y+L.height-60,{steps:8});await p.mouse.move(g.x+9,L.y+L.height-6,{steps:4});await w(1200);await p.mouse.up();await w(300);ok('Ziehen scrollt mit '+await order(),(await order()).endsWith('nacht'));
 ok('LP-Verlauf',await p.isVisible('#lpg svg'));const f=await T('.facts');ok('Plus und Minus pro Spiel',/LP per game/.test(f)&&/\+\d+ −\d+/.test(f.split('LP per game')[1])&&!/about|To Em/.test(f));
 const b=await (await p.$('#lpg')).boundingBox();await p.mouse.move(b.x+b.width/2,b.y+40);await w(80);ok('Graph zeigt Spiel',/vs/.test(await T('.ctip:not([hidden])')));
 await p.focus('#lpg svg');await p.keyboard.press('ArrowLeft');ok('Graph per Pfeiltaste',await p.isVisible('.ctip'));
});
await part('Winrates im Draft',async()=>{
 await p.goto(U+'?wr=1#draft');await w(1200);
 ok('Counter zeigen Winrates',await p.$$eval('.cn>b',b=>b.length===45&&b.every(x=>/^\d\d\.\d%$/.test(x.textContent))));
 ok('Vorschlaege zeigen Winrates, beste zuerst',await p.$$eval('.sg .pt',b=>b.length===5&&b.every(x=>/^\d\d\.\d%$/.test(x.textContent))&&b.every((x,i)=>!i||parseFloat(x.textContent)<=parseFloat(b[i-1].textContent))));
 ok('Kein Auto ban, kein Auto lock in',!/auto (ban|lock)/i.test(await p.content()));
});
await part('Live',async()=>{
 await p.goto(U+'?l=1#live');await w(900);ok('Blau: eigenes Team oben',(await p.getAttribute('.lt.blue','aria-label')).includes('Your team')&&(await p.$$('.lt.blue .lc')).length===5);
 await p.goto(U+'?state=red');await w(900);ok('Rot: Gegner oben',(await p.getAttribute('.lt.blue','aria-label')).includes('Enemy team')&&!/your team|enemy team/i.test(await p.evaluate(()=>[...document.querySelectorAll('.lt *')].filter(e=>!e.children.length&&!e.closest('.sr')).map(e=>e.textContent).join(' '))));
 await p.locator('.lc a.ln1').first().click();await w(300);ok('Spieler oeffnet Profil',(await p.$$('.phead')).length===1&&(await p.$$('.mx')).length===10);
 ok('Keine Muster bei Fremden',!(await p.$('.pc')));await p.locator('.pac a').first().click();await w(200);ok('Zurueck zum eigenen Profil',(await T('.phead h1')).includes('Nightshift'));
});
await part('Profile',async()=>{
 await p.goto(U+'?m=1#profile');await w(900);ok('Muster-Filter weg, Filter im Kopf',!(await p.$('.pc'))&&!!(await p.$('.phead #mc')));
 await p.selectOption('#mc','Ahri');ok('Champion-Filter',await p.$$eval('.mx [data-a=mopen]',r=>r.length>2&&r.every(x=>x.ariaLabel.includes('Ahri vs'))));await p.selectOption('#mc','');
 await p.click(A('mq','flex'));ok('Flex-Filter',await p.$$eval('.mm span:nth-child(2)',r=>r.length>2&&r.every(x=>x.innerText==='Ranked Flex')));await p.click(A('mq','all'));
 await p.click(A('mmore'));ok('Mehr laden',(await p.$$('.mx')).length===20);
 await p.locator('.mrow').nth(2).click({position:{x:30,y:20}});await w(100);ok('Match klappt auf, 10 Spieler',(await p.$$('.mxb .tr:not(.th2)')).length===10);
 await p.click(A('mtab','sum'));await w(150);ok('Gold und Fazit',await p.isVisible('#gold svg')&&(await p.$$('.sum>div')).length===3);await p.locator('.dm').nth(1).click();ok('Tod waehlen',(await T('.dinfo')).includes('2 of'));
 await p.click(A('mtab','build'));ok('Build',(await p.$$('.sk18 li')).length>8);await p.keyboard.press('Escape');ok('Esc klappt zu',!(await p.$('.mxb')));
 await p.click(A('ptab','champs'));ok('Champions-Tabelle',(await p.$$('.ctab tbody tr')).length===8);await p.click(A('csort','w'));ok('Sortieren',(await p.$eval('.ctab th:nth-child(3)',x=>x.ariaSort))==='descending');await p.locator(A('cshow')).first().click();ok('Champion zeigt Matches',(await p.$$('.mx')).length>0);
 await p.click(A('mcheck'));await w(1700);ok('Update',(await T('#upd'))==='Updated just now');
 await p.goto(U+'?m=2#matches/nacht-2');await w(900);ok('Alter Match-Link',(await p.$$('.mxb')).length===1);
 ok('Zusammen gespielt',(await p.innerText('.pg')).includes('Played with'));
 await p.keyboard.press('Control+k');await p.keyboard.type('rookpost');await p.keyboard.press('Enter');await w(300);ok('Spielersuche',(await T('.phead h1')).includes('Rookpost'));
 await p.keyboard.press('1');await w(80);await p.hover('.ar[data-id=kalt]');await p.click(A('more','kalt'));await p.click(A('gop','kalt'));await w(200);ok('Profil aus Accounts',(await T('.phead h1')).includes('Coldfront'));
});
await part('Einstellungen',async()=>{
 await p.goto(U+'?a=1#settings');await w(1200);await p.click(A('opt','tray'));ok('Schalter',await p.$eval(A('opt','tray'),x=>x.ariaChecked==='false'));
 await p.click(A('opt','solid'));ok('Transparenz',await p.evaluate(()=>document.documentElement.classList.contains('solid')));await p.click(A('findpath'));
});
await part('Zustaende',async()=>{
 await p.goto(U+'?state=idle');await w(900);ok('Kein Spiel',(await T('#main h2'))==='No game running');
 await p.goto(U+'?state=first');await w(1200);await p.click(A('add'));await p.click(A('dgo'));await w(2800);await p.click(A('savenew'));await w(100);ok('Erster Start bis Account',(await order())==='nacht');
 for(const v of ['2','3','4','1']){await p.keyboard.press(v);await w(80)}
 await p.goto(U+'?state=api');await w(1200);await p.click(A('retry'));await w(1500);ok('API-Retry',!(await p.$('.ban2')));
 await p.goto(U+'?state=closed');await w(1200);await p.click(A('cstart'));await w(2100);ok('Client starten zeigt Draft',(await p.$$('.sg')).length===5);
 await p.locator(A('min')).first().click();ok('Minimieren',await p.isVisible('#desk'));await p.click(A('restore'));
 await p.goto(U+'?state=loading');await w(17500);ok('Laden endet von selbst',(await p.$$('.ar')).length===7);
});
await part('Offline',async()=>{
 const q=await b.newPage({viewport:{width:1440,height:900}});await q.route(/ddragon/,r=>r.abort());await q.goto(U);await q.waitForTimeout(1500);
 ok('Offline: Initialen statt Bilder',await q.evaluate(()=>{go('profile');render();return new Promise(r=>setTimeout(()=>r(!document.querySelector('.ch img')&&document.querySelector('.ch').innerText.length===2),1200))}));await q.screenshot({path:OUT+'offline.png',clip:{x:0,y:0,width:500,height:160}});
});
const near=(a)=>Math.max(...a)-Math.min(...a)<=1;
for(const W of [1100,1280,1440,1920])await part('Raster '+W,async()=>{
 await p.setViewportSize({width:W,height:900});
 for(const h of ['accounts','draft','live','profile','profile/nacht-2','search/Ahri','settings']){
  await p.goto(U+'?r='+W+h.length+'#'+h);await p.waitForTimeout(1100);
  const r=await p.evaluate(()=>{const B=s=>[...document.querySelectorAll(s)].map(e=>e.getBoundingClientRect()),bar=B('#bar')[0],P=B('#main .page>.panel,#main .page>.g3,#main .page>.dg2,#main .page>.pg,#main .page>.lt,#main .page>.ov2,#main .page>.pool,#main .page>.pt3,#main .page>.tts,#main .page>.d3');
   const rows=sel=>[...document.querySelectorAll(sel)].map(e=>[...e.children].filter(c=>c.matches('.panel')).map(c=>c.getBoundingClientRect()));
   const over=[...document.querySelectorAll('#main .panel,.lc,.mx')].flatMap(q=>{const a=q.getBoundingClientRect();return [...q.querySelectorAll('*')].filter(e=>!e.closest('svg,.ch,.av,.cut,.sr,.emb,.art,#al')&&e.getBoundingClientRect().width&&(e.getBoundingClientRect().right>a.right+1||e.getBoundingClientRect().bottom>a.bottom+1)).slice(0,2).map(e=>e.className+':'+e.textContent.slice(0,24))});
   const clip=[...document.querySelectorAll('#main .nmx,#main .nw,#main .cl7 .cut,#main .ln1,.sg')].filter(e=>e.scrollWidth>e.clientWidth+1||(e.matches('.sg')&&e.scrollHeight>e.clientHeight+1)).map(e=>e.textContent.slice(0,30));
   return {right:P.map(x=>x.right).concat(bar.right-10),left:P.map(x=>x.left),sl:[...document.querySelectorAll('.dt')].map(c=>[...c.querySelectorAll('.ds')].map(e=>e.getBoundingClientRect().top)),eq:rows(innerWidth>1330?'.dg2,.d3':'.dg2').map(R=>[R.map(x=>x.top),R.map(x=>x.bottom)]),over,clip}});
  const al=h==='settings'||(near(r.right)&&(!r.left.length||near(r.left))), sl=!r.sl.length||r.sl[0].every((_,i)=>near(r.sl.map(c=>c[i]))), eq=r.eq.every(([a,b])=>!a.length||(near(a)&&near(b)));
  ok(`Raster ${W} ${h}`+(al?'':' Kanten '+r.right.concat(r.left).map(Math.round))+(sl?'':' Zeilen')+(eq?'':' Höhen')+(r.over.length?' Überlauf '+r.over.join(' | '):'')+(r.clip.length?' Gekürzt '+r.clip.slice(0,4).join(' | '):''),al&&sl&&eq&&!r.over.length&&!r.clip.length);
 }});
await part('Handy',async()=>{const {devices}=await import('playwright');
 for(const [n,d] of [['hoch','Pixel 7'],['quer','Pixel 7 landscape']]){const c=await b.newContext({...devices[d]}),q=await c.newPage();q.on('pageerror',e=>errs.push(e.message));for(const h of ['accounts','draft','profile']){await q.goto('about:blank');await q.goto(U+'#'+h);await q.waitForTimeout(1500);
  const m=await q.evaluate(()=>({w:innerWidth,b:document.body.clientWidth,bar:$('#bar').offsetWidth,nav:Math.round($('#nav').getBoundingClientRect().bottom),vh:VH()}));ok('Handy '+n+' '+h+' '+JSON.stringify(m),m.b===1440&&m.bar===1440&&Math.abs(m.nav-m.vh)<2);await q.screenshot({path:OUT+'H-'+n+'-'+h.replace('/','_')+'.png'})}
  await q.goto(U+'?h=1#accounts');await q.waitForTimeout(1200);await q.tap(A('add'));await q.waitForTimeout(400);const bx=await q.locator('#dlg').boundingBox(),v=await q.evaluate(()=>VH());ok('Handy '+n+' Dialog sichtbar',bx.y>=0&&bx.y+bx.height<=v);await q.screenshot({path:OUT+'H-'+n+'-dialog.png'});await c.close()}});
await p.setViewportSize({width:1440,height:900});
await part('Scrollleisten und Abstand',async()=>{for(const h of ['accounts','draft','live','profile/nacht-2','settings']){await p.goto(U+'?s='+h.length+'#'+h);await w(900);ok('Keine Scrollleiste '+h,await p.evaluate(()=>[...document.querySelectorAll('*')].every(e=>{const c=getComputedStyle(e);return !/auto|scroll/.test(c.overflowY)||e.offsetWidth-e.clientWidth<=2})));
 ok('Abstand 10 '+h,await p.evaluate(()=>[...document.querySelectorAll('.page,.pg,.col,.dg2,.d3,.lcs')].every(e=>getComputedStyle(e).rowGap==='10px')&&(!document.querySelector('#ml')||getComputedStyle(document.querySelector('#ml')).rowGap==='5px')))}});
const axe=fs.readFileSync(new URL('./node_modules/axe-core/axe.min.js',import.meta.url),'utf8');
for(const h of ['accounts','draft','live','profile','profile/nacht-2','settings'])await part('axe '+h,async()=>{
 await p.goto(U+'?x='+Math.random()+'#'+h);await w(1500);await p.evaluate(axe);
 const r=await p.evaluate(()=>axe.run({runOnly:['wcag2a','wcag2aa']}).then(r=>r.violations.map(v=>v.id+' x'+v.nodes.length+' '+v.nodes[0].html.slice(0,120)+' '+(v.nodes[0].any[0]?.message||v.nodes[0].all[0]?.message||'').slice(0,140))));
 console.log('axe',h,r.length?r:'sauber');
});
console.log('Fehler:',f,'JS:',errs);await b.close();
