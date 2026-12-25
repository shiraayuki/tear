import {MOCKUP,ROOT,OUT,open_browser} from './env.mjs';
import fs from 'fs';
const U=MOCKUP,O=OUT+'c-';
const b=await open_browser({});const p=await b.newPage({viewport:{width:1440,height:900}});const J=[];
for(const id of ['nacht','kalt','keks','traene','morgen','nebel'])for(const h of ['accounts','draft','live','profile','profile/x','settings']){
 await p.goto('about:blank');await p.goto(U+'#accounts');await p.waitForTimeout(300);
 await p.evaluate(([id,h])=>{if(id==='morgen'||id==='nebel')S.accounts.push(clone(EXTRA.find(a=>a.id===id)));S.accounts.forEach(a=>a.expired=false);S.active=id;S.opt.anim=false;S.client='ready';S.draft={locked:false,sel:null,t:27};go(h.replace('/x','/'+id+'-2'));render()},[id,h]);
 await p.waitForTimeout(1700);if(h==='accounts')console.log(id,await p.evaluate(()=>[...document.querySelectorAll('#wall img')].map(i=>i.dataset.k+' '+i.style.getPropertyValue('--wb')).join()));
 for(const y of [0,420]){
  await p.evaluate(y=>{$('#main').scrollTop=y},y);await p.waitForTimeout(150);
  const T=await p.evaluate(()=>{const o=[],w=document.createTreeWalker(document.querySelector('#app'),4);let n;while(n=w.nextNode()){if(!n.data.trim())continue;const e=n.parentElement;if(e.closest('.sr,.ch,.av,.emb,.cw,.i2,.rune,.itm,svg,option,[disabled]'))continue;const r=document.createRange();r.selectNodeContents(n);const q=r.getBoundingClientRect();if(q.width<4||q.top<0||q.bottom>900||(e.closest('#main')&&q.top<76))continue;const c=getComputedStyle(e);o.push({t:n.data.trim().slice(0,30),x:q.x,y:q.y,w:q.width,h:q.height,c:c.color,s:parseFloat(c.fontSize),b:+c.fontWeight})}return o});
  const st=await p.addStyleTag({content:'#app *{color:transparent!important;text-shadow:none!important;transition:none!important}'});await p.waitForTimeout(250);
  const f=O+id+'-'+h.replace('/','_')+'-'+y+'.png';await p.screenshot({path:f});await st.evaluate(x=>x.remove());await p.waitForTimeout(400);J.push({f,id,h,y,T});}
}
fs.writeFileSync(O+'data.json',JSON.stringify(J));await b.close();
