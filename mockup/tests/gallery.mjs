import {MOCKUP,ROOT,OUT,open_browser} from './env.mjs';
import fs from 'fs';
const U=MOCKUP, D=ROOT, O=D+'screenshots/';
fs.mkdirSync(O,{recursive:true});
const b=await open_browser({}); const out=[], errs=[];
const page=async(w,h)=>{const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1.5});p.on('pageerror',e=>errs.push(e.message));return p};
const p=await page(1440,900); let n=0;
const shot=async(g,t,full)=>{
 let h=900; if(full){h=Math.max(900,await p.evaluate(()=>document.querySelector('#main').scrollHeight));await p.setViewportSize({width:1440,height:h});await p.waitForTimeout(300)}
 await p.mouse.move(700,6);await p.waitForTimeout(350);
 const f=String(++n).padStart(2,'0')+'-'+t.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/[^a-z0-9]+/g,'-')+'.png';
 await p.screenshot({path:O+f}); out.push({g,t,f,w:1440,h}); if(full)await p.setViewportSize({width:1440,height:900});
};
const open=async(q)=>{await p.goto('about:blank');await p.goto(U+q);await p.waitForTimeout(1700)};
const A=(a,v)=>`[data-a="${a}"]`+(v!=null?`[data-v="${v}"]`:'');
const B='Bereiche';
await open('#accounts');await shot(B,'Accounts');
await open('#draft');await shot(B,'Game, Draft',1);
await p.evaluate(()=>{S.draft.t=1});await p.waitForTimeout(700);await shot(B,'Game, nach dem Einloggen',1);
await p.waitForTimeout(3500);await shot(B,'Game, im Spiel auf der blauen Seite');for(const i of [2,7])await p.locator('.lc').nth(i).click({position:{x:60,y:70}});await p.mouse.move(700,4);await shot(B,'Game, Runen nach Klick auf eine Karte');await open('?state=red');await shot(B,'Game, im Spiel auf der roten Seite');
{const w=await page(1360,880);await w.goto(U+'?window=live');await w.waitForTimeout(1700);const f=String(++n).padStart(2,'0')+'-live-fenster.png';await w.screenshot({path:O+f});out.push({g:B,t:'Game, eigenes Fenster für den zweiten Bildschirm',f,w:1360,h:880})}
await open('#profile');await shot(B,'Profile',1);
await open('#profile/nacht-2');await shot(B,'Profile, Match aufgeklappt',1);
await p.click(A('mtab','sum'));await shot(B,'Profile, Fazit und Gold',1);await p.click(A('mtab','build'));await shot(B,'Profile, Build',1);
await p.evaluate(()=>{$('#main').scrollTop=0});await p.click(A('ptab','champs'));await shot(B,'Profile, Champions');
await p.evaluate(()=>go('profile/'+guest(LIVEN.Mid[1]).id));await p.waitForTimeout(1500);await shot(B,'Profil eines anderen Spielers');
await open('#settings');await shot(B,'Einstellungen');
const I='Dialoge und Menüs';
await open('#accounts');await p.click('.acsw');await shot(I,'Schnellwechsel');await p.keyboard.press('Escape');
await p.click(A('palette'));await p.waitForTimeout(300);await shot(I,'Suche ausgeklappt');await p.keyboard.press('Escape');
await p.click(A('copyset'));await shot(I,'Einstellungen kopieren');await p.click(A('dx'));
await p.click(A('add'));await shot(I,'Account hinzufügen');await p.click(A('dgo'));await p.waitForTimeout(3000);await shot(I,'Account erkannt');await p.click(A('dcancel'));
await p.click(A('switch','kalt'));await p.waitForTimeout(2050);await shot(I,'Account-Wechsel läuft');await p.waitForTimeout(3000);
await p.locator(A('min')).first().click();await p.click(A('tray'));await shot(I,'Wechsel über das Symbol neben der Uhr');
const Z='Zustände', ST=[['queue','Warteschlange mit Auto accept'],['ingame','Im Spiel, blaue Seite'],['red','Im Spiel, rote Seite'],['idle','Kein Spiel'],['first','Erster Start'],['loading','Laden'],['closed','Client geschlossen'],['expired','Anmeldung abgelaufen'],['nomatches','Keine Matches'],['api','Riot-API nicht erreichbar']];
for(const [k,t] of ST){if(k==='red'||k==='ingame')continue;await open('?state='+k);await shot(Z,t)}
const q=await page(1100,800);
for(const [h,t] of [['accounts','Accounts'],['draft','Game, Draft'],['live','Game, im Spiel'],['profile','Profile']]){await q.goto('about:blank');await q.goto(U+'#'+h);await q.waitForTimeout(1700);const f=String(++n).padStart(2,'0')+'-1100px-'+h+'.png';await q.screenshot({path:O+f});out.push({g:'Kleinste Breite, 1100 px',t,f,w:1100,h:800})}
await b.close();for(const f of fs.readdirSync(O))if(!out.some(o=>o.f===f))fs.unlinkSync(O+f);
const gs=[...new Set(out.map(o=>o.g))];
fs.writeFileSync(D+'index.html',`<!DOCTYPE html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tear, Screenshots</title>
<style>body{margin:0;background:#0D1016;color:#E8ECF4;font:500 16px/1.5 system-ui,sans-serif}main{max-width:1500px;margin:auto;padding:28px 18px 60px}h1{font-size:28px;margin:0 0 6px}h2{font-size:21px;margin:44px 0 14px}p{color:#A0ABBD;margin:0 0 18px}a{color:#8DB6FF}.b{display:inline-block;background:#4C8DFF;color:#08111F;font-weight:700;text-decoration:none;padding:11px 18px;border-radius:7px}figure{margin:0 0 30px}figcaption{font-weight:650;margin-bottom:8px}img{width:100%;height:auto;display:block;border-radius:8px;border:1px solid #262E3B}:focus-visible{outline:2px solid #8DB6FF;outline-offset:3px}</style>
<main><h1>Tear, alle Ansichten</h1><a class="b" href="tear-mockup.html">Mockup öffnen</a><p style="margin:16px 0 0">Zustände: ${ST.map(([k,t])=>`<a href="tear-mockup.html?state=${k}">${t}</a>`).join(", ")}</p>
${gs.map(g=>`<h2>${g}</h2>${out.filter(o=>o.g===g).map(o=>`<figure><figcaption>${o.t}</figcaption><a href="screenshots/${o.f}"><img src="screenshots/${o.f}" alt="Screenshot: ${o.t}" width="${o.w}" height="${o.h}" loading="lazy"></a></figure>`).join('')}`).join('')}</main></html>`);
console.log(out.map(o=>o.f+' '+o.h).join('\n'),'\nJS-Fehler:',errs.length,errs);
