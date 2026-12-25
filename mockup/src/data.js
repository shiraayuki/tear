'use strict';
const NOW = new Date(2026,11,25,14,32), DAY = 864e5;
const FALLBACK_VERSION = '16.24.1';
const DD = 'https://ddragon.leagueoflegends.com';
const CREST = 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests/';
const CRESTS = ['iron','bronze','silver','gold','platinum','emerald','diamond','master'];
const CKEY = {"Kai'Sa":'Kaisa',"K'Sante":'KSante','Lee Sin':'LeeSin','Jarvan IV':'JarvanIV'};
// Reihenfolge fest pro Account, auf #161B24 gegen Farbsehschwächen geprüft
const COLORS = ['#4C8DFF','#C98500','#2BA68C','#B45FC0','#8A9A3A','#D9698F'];
const ROLES = ['Top','Jungle','Mid','Bot','Support'];
const TIERS = ['Iron','Bronze','Silver','Gold','Platinum','Emerald','Diamond','Master'];
const TIERC = ['#7D7672','#A97C5A','#A3AEBD','#CFA94F','#55B0A4','#45A873','#7C9AEB','#B77BD8'];
const DIV = ['IV','III','II','I'];

// Kürzel, Farbton, Anteil physischer Schaden, Schadensgewicht, Frontline 0-3, Engage 0-3
const CH = {
 'Ornn':['Or',30,.25,.7,3,3],'Garen':['Ga',235,.95,.9,2,0],'Camille':['Ca',215,.9,1,1,2],'Aatrox':['Aa',15,1,1,2,1],'Renekton':['Re',150,1,.9,2,2],'Kennen':['Ke',285,.05,1,0,3],"K'Sante":['KT',55,.95,.7,3,2],
 'Sejuani':['Se',220,.1,.6,3,3],'Lee Sin':['LS',45,1,.9,1,2],'Viego':['Vg',175,1,1.1,1,0],'Jarvan IV':['J4',85,.95,.8,2,3],'Nocturne':['No',265,1,1,1,2],'Lillia':['Li',340,0,1,1,2],'Vi':['Vi',5,1,.9,2,3],
 'Ahri':['Ah',355,0,1.1,0,1],'Syndra':['Sy',305,0,1.2,0,0],'Orianna':['Oa',245,0,1.1,0,2],'Viktor':['Vk',50,0,1.2,0,0],'Vex':['Vx',195,0,1.1,0,2],'Sylas':['Sl',260,0,1,1,1],'Taliyah':['Ta',70,0,1.1,0,1],'Hwei':['Hw',20,0,1.1,0,1],'Azir':['Az',90,0,1.2,0,2],'Yone':['Yo',0,.75,1.1,1,2],'Zed':['Ze',25,1,1.1,0,0],'Galio':['Gl',230,0,.8,2,3],'Akali':['Ak',145,.1,1.1,0,1],
 'Jinx':['Ji',330,1,1.3,0,0],"Kai'Sa":['KS',300,.55,1.3,0,0],'Ezreal':['Ez',80,.8,1.1,0,0],'Jhin':['Jh',10,1,1.1,0,0],'Ashe':['As',225,1,1,0,2],'Caitlyn':['Cy',275,1,1.2,0,0],'Xayah':['Xa',345,1,1.2,0,0],
 'Nautilus':['Na',190,.1,.4,3,3],'Thresh':['Th',165,.2,.4,2,3],'Lulu':['Lu',310,0,.4,0,0],'Karma':['Ka',155,0,.6,0,0],'Rell':['Rl',40,0,.4,3,3],'Milio':['Mi',60,0,.3,0,0],'Leona':['Le',65,.1,.4,3,3],
 'Draven':['Dr',20,1,1.3,0,0],'Lucian':['Lc',95,.85,1.2,0,0],'Samira':['Sa',350,.95,1.2,0,1]
};
const BYROLE = {
 Top:['Ornn','Garen','Camille','Aatrox','Renekton','Kennen',"K'Sante"],
 Jungle:['Sejuani','Lee Sin','Viego','Jarvan IV','Nocturne','Lillia','Vi'],
 Mid:['Ahri','Syndra','Orianna','Viktor','Vex','Sylas','Taliyah','Hwei','Azir','Yone','Zed','Galio','Akali'],
 Bot:['Jinx',"Kai'Sa",'Ezreal','Jhin','Ashe','Caitlyn','Xayah'],
 Support:['Nautilus','Thresh','Lulu','Karma','Rell','Milio','Leona']
};

const at=(d,h,m)=>new Date(2026,11,25-d,h,m);
const BASE = [
 {id:'nacht',pic:3150,name:'Nightshift',tag:'EUW',region:'EUW',tags:['Main'],fav:true,color:COLORS[0],role:'Mid',abs:2264,games:312,wins:168,kda:[7.1,4.6,7.4],cs:7.6,last:at(0,13,5),seed:11,freq:1.5,wr:.535,recent:'WWLWLWWLRWWLWLLWWLWW',flex:[5,9,16],
  ch:[['Ahri',64,37,7.8,4.1,8.2,7.7],['Syndra',41,23,8.1,4.9,6.3,8.0],['Orianna',38,19,5.9,4.2,9.1,8.1],['Vex',29,18,7.7,4.4,7.9,7.2],['Viktor',27,14,6.8,4.8,6.9,8.2],['Taliyah',22,10,5.7,5.1,8.8,7.0],['Sylas',19,11,8.4,5.6,6.1,6.8],['Galio',14,8,4.1,3.9,11.2,6.7]]},
 {id:'kalt',pic:4568,name:'Coldfront',tag:'7741',region:'EUW',tags:['Smurf'],fav:true,color:COLORS[1],role:'Jungle',abs:1988,games:146,wins:84,kda:[6.4,4.2,9.1],cs:6.1,last:at(1,22,48),seed:29,freq:1.1,wr:.57,recent:'LWWLWWWLWLWWLRWLLWWL',flex:[7],
  ch:[['Lee Sin',38,22,7.1,4.6,8.8,5.9],['Viego',31,19,8.3,4.5,6.9,6.6],['Sejuani',22,13,3.1,3.6,12.4,5.7],['Jarvan IV',18,11,5.2,4.4,11.0,5.6],['Lillia',12,6,6.0,4.3,8.7,6.9],['Ahri',6,4,7.2,3.8,8.5,7.1]]},
 {id:'keks',pic:1301,name:'Doublecookie',tag:'DUO',region:'EUW',tags:['Duo'],fav:false,color:COLORS[2],role:'Support',abs:1431,games:98,wins:47,kda:[1.8,5.2,13.6],cs:1.2,last:at(3,20,17),seed:37,freq:.75,wr:.48,recent:'WLLWLWLLWWLWLLWLWWLL',flex:[2,3,11],
  ch:[['Nautilus',29,15,1.9,5.8,13.1,1.1],['Lulu',24,12,1.6,4.1,14.9,1.2],['Thresh',21,9,1.9,5.6,13.4,1.1],['Rell',11,5,1.7,5.9,13.0,1.0],['Milio',8,4,1.0,3.7,15.2,.9]]},
 {id:'traene',pic:744,name:'Tearflow',tag:'3070',region:'EUNE',tags:['Smurf'],fav:false,color:COLORS[3],role:'Bot',abs:1741,games:121,wins:68,kda:[8.2,5.1,6.9],cs:8.3,last:at(9,23,31),seed:53,freq:.95,wr:.55,recent:'LLWWLRLWWWLLWWLWWLWL',flex:[4],expired:true,
  ch:[['Jinx',34,20,8.9,5.0,6.8,8.4],["Kai'Sa",27,16,8.6,5.2,6.4,8.3],['Ezreal',23,12,7.3,4.4,7.7,8.2],['Jhin',15,8,7.1,5.0,8.2,8.0],['Xayah',9,5,7.6,5.4,6.0,8.5]]},
 {id:'winter',pic:588,name:'Wintercamp',tag:'NA1',region:'NA',tags:[],fav:false,color:COLORS[4],role:null,abs:null,games:0,wins:0,kda:null,cs:null,last:null,ch:[]},
 {id:'wald',pic:4568,name:'Mossback',tag:'EUW',region:'EUW',tags:[],fav:false,color:COLORS[5],role:'Jungle',abs:1588,games:96,wins:50,kda:[6.1,4.9,8.4],cs:5.8,last:at(4,21,10),seed:97,freq:.7,wr:.53,recent:'WLLWWLWLWWLWWLLWLWWL',flex:[6],
  ch:[['Viego',31,17,7.2,5.1,6.9,6.1],['Lillia',24,13,6.0,4.3,8.8,6.4],['Jarvan IV',18,9,5.1,5.0,10.2,5.2]]},
 {id:'spaet',pic:3546,name:'Lastcall',tag:'0412',region:'EUW',tags:[],fav:false,color:'#7F8DA5',role:'Mid',abs:1019,games:38,wins:18,kda:[6.4,5.8,6.2],cs:6.7,last:at(16,22,48),seed:113,freq:.5,wr:.48,recent:'LWLLWWLWLLWLWWLLWLWL',flex:[],
  ch:[['Ahri',16,8,6.8,5.2,7.0,6.9],['Galio',12,6,4.1,5.0,8.9,6.3],['Syndra',10,4,7.0,6.4,5.2,7.1]]}
];
const EXTRA = [
 {id:'morgen',pic:4895,name:'Morningdew',tag:'2207',region:'EUW',tags:[],fav:false,color:COLORS[5],role:'Top',abs:1145,games:54,wins:28,kda:[5.2,4.9,6.0],cs:6.9,last:at(2,19,40),seed:71,freq:.6,wr:.52,recent:'WLWWLLWLWWLWLLWWLWLW',flex:[],
  ch:[['Garen',22,12,5.6,4.4,5.1,6.9],['Ornn',17,9,3.4,4.8,9.9,6.5],['Renekton',15,7,6.5,5.7,4.9,7.2]]},
 {id:'nebel',pic:4022,name:'Fogbank',tag:'EUW2',region:'EUW',tags:[],fav:false,color:'#7F8DA5',role:'Support',abs:1262,games:41,wins:21,kda:[1.5,4.6,14.0],cs:1.1,last:at(5,18,12),seed:83,freq:.5,wr:.51,recent:'LWWLWLWLWWLLWLWWLLWW',flex:[],
  ch:[['Lulu',19,10,1.4,3.9,15.1,1.2],['Karma',13,7,2.0,4.8,12.9,1.3],['Milio',9,4,1.0,4.2,14.2,.9]]}
];

function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const hash=s=>[...s].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);

const _m={};
function matches(acc){
 if(!acc||!acc.last) return [];
 if(_m[acc.id]) return _m[acc.id];
 const r=rng(acc.seed*7919), out=[]; let t=acc.last.getTime(), abs=acc.abs, i=0;
 const bag=acc.ch.flatMap(c=>Array(c[1]).fill(c[0]));
 while(NOW-t<96*DAY){
  const n=i===0?Math.min(4,1+Math.round(acc.freq*2)):Math.min(5,1+Math.floor(r()*r()*5*acc.freq+r()));
  for(let g=0;g<n;g++){
   const remake=i<20&&acc.recent[i]==='R', win=i<20?acc.recent[i]==='W':r()<acc.wr, solo=i<20?!acc.flex.includes(i):r()>.14;
   let lp=null, before=abs;
   if(solo&&!remake){lp=win?(i===0?21:19+Math.floor(r()*5)):-(17+Math.floor(r()*5));before=abs-lp}
   const role=i&&r()<.08?pick(r,ROLES):acc.role;
   const champ=pick(r,bag.filter(c=>BYROLE[acc.role].includes(c)));
   const opp=pick(r,BYROLE[acc.role].filter(c=>c!==champ));
   out.push({id:acc.id+'-'+i,i,acc,win,remake,queue:solo?'Ranked Solo':'Ranked Flex',lp,before,after:abs,t:new Date(t),champ,opp,role:acc.role});
   abs=before; t-=(38+r()*22)*6e4; i++;
  }
  const h=new Date(t); h.setDate(h.getDate()-1-Math.floor(r()*1.6/acc.freq)); h.setHours(20+Math.floor(r()*4),Math.floor(r()*60)); t=h.getTime();
 }
 return _m[acc.id]=out;
}

const SPOTS=['in your lane','in the enemy jungle','at the dragon pit','at the Baron pit','at your outer tower'];
const _d={};
function detail(m){
 if(_d[m.id]) return _d[m.id];
 if(m.remake) return _d[m.id]={dur:3,durS:12,k:0,d:0,a:0,cs:[0,0,4,11],ocs:[0,0,5,12],g:[500,500,620,780],og:[500,500,640,800],deaths:[],ctrl:9};
 const a=m.acc, r=rng(a.seed*131+m.i*977), jit=x=>(r()-.5)*2*x;
 const dur=Math.round(24+r()*13), sup=m.role==='Support', jg=m.role==='Jungle';
 const st=a.ch.find(c=>c[0]===m.champ);
 const f=m.win?1.18:.8;
 const k=Math.max(0,Math.round(st[3]*f+jit(2.6))), d=Math.max(1,Math.round(st[4]*(m.win?.78:1.28)+jit(1.6))), as=Math.max(1,Math.round(st[5]*f+jit(3)));
 const drop=!sup&&!jg&&r()<.58;
 const rate=st[6], r1=rate*(drop?1.09:1.0)+jit(.35), r2=drop?rate*.7:rate*.99;
 const cs=[0],ocs=[0],oR=rate+jit(.6);
 for(let t=1;t<=dur;t++){const w=t<2?0:t<4?.75:1.08; cs.push(cs[t-1]+Math.max(0,(t<=15?r1:r2)*w+jit(.9))); ocs.push(ocs[t-1]+Math.max(0,oR*w+jit(.9)))}
 // Gold: Vorsprung bei Minute 15, danach Richtung Endstand
 const lead=!m.win&&r()<.62 ? 280+r()*900 : (m.win?1:-1)*(150+r()*1100)+jit(420);
 const end=(m.win?1:-1)*(1100+r()*2300), g=[],og=[],td=[];
 const tl=lead>0&&!m.win?900+r()*1500:(m.win?1:-1)*(500+r()*1900), te=(m.win?1:-1)*(5200+r()*7200);
 const base=sup?245:jg?345:385; let n1=0,n2=0;
 for(let t=0;t<=dur;t++){
  const u=t<=15?t/15:(t-15)/(dur-15), s=u*u*(3-2*u); n1=n1*.7+jit(120); n2=n2*.7+jit(420);
  const df=(t<=15?lead*s:lead+(end-lead)*s)+(t>1&&t<dur?n1:0), b=500+(t<2?0:(t-1)*base)+t*t*1.6;
  g.push(Math.round(b+df/2)); og.push(Math.round(b-df/2)); td.push(Math.round((t<=15?tl*s:tl+(te-tl)*s)+(t>2&&t<dur?n2:0)));
 }
 // Tode
 const river=r()<(m.win?.45:.78), early=(jg||sup)&&r()<.5, mins=new Set();
 if(river) mins.add(14+Math.floor(r()*4)); if(early&&mins.size<d) mins.add(3+Math.floor(r()*3));
 let guard=0; while(mins.size<d&&guard++<200){const x=5+Math.floor(r()*(dur-6)); if((x>=14&&x<18)||(!early&&x<6)) continue; mins.add(x)}
 const enemy=[m.opp], ally=[m.champ];
 const ec={},ac={}; ROLES.forEach(R=>{ec[R]=R===m.role?m.opp:pick(r,BYROLE[R].filter(c=>c!==m.champ));ac[R]=R===m.role?m.champ:pick(r,BYROLE[R].filter(c=>c!==ec[R]&&c!==m.opp))});
 const deaths=[...mins].sort((x,y)=>x-y).map(x=>{
  const riv=x>=14&&x<18, jgl=ec.Jungle, killers=riv?[m.opp,jgl]:x<14?(r()<.5?[m.opp]:[m.opp,jgl]):[pick(r,Object.values(ec)),pick(r,Object.values(ec))];
  const ks=[...new Set(killers)];
  return {min:x,sec:Math.floor(r()*60),riv,where:riv?(r()<.5?'in the top river':'in the bottom river'):x<14?SPOTS[r()<.7?0:4]:pick(r,SPOTS),by:ks,
   why:riv?'No ward nearby':x<14?(ks.length>1?'Wave pushed too far, ganked from behind':'Lost the duel, one level behind'):r()<.5?'Teamfight without your main cooldown':'Alone, no teammate close'};
 });
 const kill=k+as+Math.round(3+r()*9), vis=sup?dur*2.1:jg?dur*1.15:dur*.72;
 const ctrl=m.win?1+Math.round(r()*2):Math.round(r()*1.35), octrl=1+Math.round(r()*3);
 const mk=(v,j)=>Math.max(1,Math.round(v*(1+jit(j))));
 return _d[m.id]={dur,durS:Math.floor(r()*60),k,d:deaths.length,a:as,cs,ocs,g,og,td,deaths,drop,river:deaths.some(x=>x.riv),early:deaths.some(x=>x.min<6),leadLost:!m.win&&g[15]-og[15]>250,lead15:g[15]-og[15],
  ok:Math.max(0,Math.round(d*.8+jit(2)))+1,od:Math.max(1,Math.round(k*.7+jit(1.5))),oa:mk(st[5]*(m.win?.8:1.15),.3),
  kp:Math.min(92,Math.round((k+as)/kill*100)),okp:mk(54,.25),dmg:mk((sup?290:jg?560:760)*dur*(m.win?1.1:.92),.14),odmg:mk((sup?290:jg?560:740)*dur*(m.win?.92:1.08),.14),
  vis:mk(vis*(m.win?1.05:.85),.15),ovis:mk(vis,.15),wp:mk(sup?24:9,.25),owp:mk(sup?25:11,.25),wk:mk(sup?7:3,.5),owk:mk(sup?8:4,.5),ctrl,octrl,ec,ac};
}
const last=a=>a[a.length-1];

const PAT={
 river:{s:'River deaths',t:'River deaths after 14 min',hit:(m,d)=>d.river,tip:'Place a control ward in the river at 12 min'},
 drop:{s:'CS drops',t:'CS drops after 15 min',hit:(m,d)=>d.drop,tip:'Catch a side wave after every teamfight'},
 lead:{s:'Lost leads',t:'Lost gold leads',hit:(m,d)=>d.leadLost,tip:'When ahead, take the tower before kills'},
 ctrl:{s:'Few control wards',t:'Too few control wards',hit:(m,d)=>d.ctrl<=1,tip:'Buy one on every recall after 8 min'},
 early:{s:'Early deaths',t:'First death before 6 min',hit:(m,d)=>d.early,tip:'Enter the river only with lane priority'}
};
function patterns(acc){
 const M=matches(acc).slice(0,20); if(!M.length) return [];
 const keys={Jungle:['river','lead','ctrl'],Support:['ctrl','early','river']}[acc.role]||['river','drop','lead'];
 return keys.map(k=>{const H=M.filter(m=>PAT[k].hit(m,detail(m)));return {k,s:PAT[k].s,t:PAT[k].t,tip:PAT[k].tip,M,H,ids:new Set(H.map(m=>m.id))}});
}

// Draft
const DRAFT={
 ally:{Top:'Ornn',Jungle:'Jarvan IV',Bot:'Jinx'}, support:'Lulu', enemy:{Top:'Camille',Jungle:'Viego',Mid:'Viktor',Support:'Nautilus'}, enemyBot:"Kai'Sa", enemyInto:[['Draven',3.1],['Samira',2.4],["Kai'Sa",1.9],['Lucian',1.4],['Xayah',.6]],
 bansA:['Zed','Yone','Leona','Caitlyn',"K'Sante"], bansE:['Sylas','Azir','Rell','Vi','Ashe'],
 info:{
  Ahri:[2.1,1.9,'Charm forces Viktor to flash'],
  Syndra:[3.4,1.0,'Wins early lane, no escape from Camille'],
  Vex:[1.2,3.1,'Fear punishes Camille and Viego'],
  Orianna:[-.8,4.6,'Ball on Jarvan IV wins teamfights'],
  Galio:[1.5,4.8,'Follows Jarvan IV and protects Jinx'],
  Taliyah:[.6,2.7,'Fast roams, helps Jarvan IV early'],
  Hwei:[1.1,2.2,'Outranges Viktor, covers Jinx'],
  Akali:[-1.6,1.2,'Weak before level 6']
 }
};

const ITEMS={ma:[6655,3020,4645,3157,3089,3135],ad:[6672,3006,3031,3094,3036,3153],ta:[3068,3047,3075,3143,6665,3065],br:[3071,3047,3053,6333,3161,3748],se:[6617,3158,3504,3107,3222,2065],st:[3190,3111,3109,3068,3075,3110]};
const RUNE={el:['Electrocute','Domination/Electrocute/Electrocute.png'],cs:['Cheap Shot','Domination/CheapShot/CheapShot.png'],si:['Sixth Sense','Domination/SixthSense/SixthSense.png'],uh:['Ultimate Hunter','Domination/UltimateHunter/UltimateHunter.png'],
 co:['Arcane Comet','Sorcery/ArcaneComet/ArcaneComet.png'],ae:['Summon Aery','Sorcery/SummonAery/SummonAery.png'],mf:['Manaflow Band','Sorcery/ManaflowBand/ManaflowBand.png'],tr:['Transcendence','Sorcery/Transcendence/Transcendence.png'],gs:['Gathering Storm','Sorcery/GatheringStorm/GatheringStorm.png'],
 bi:['Biscuit Delivery','Inspiration/BiscuitDelivery/BiscuitDelivery.png'],ci:['Cosmic Insight','Inspiration/CosmicInsight/CosmicInsight.png'],af:['Aftershock','Resolve/VeteranAftershock/VeteranAftershock.png'],sb:['Shield Bash','Resolve/MirrorShell/MirrorShell.png'],bp:['Bone Plating','Resolve/BonePlating/BonePlating.png'],og:['Overgrowth','Resolve/Overgrowth/Overgrowth.png']};
const RPAGE={Ahri:['el','cs','si','uh','mf','tr'],Vex:['el','cs','si','uh','mf','tr'],Syndra:['co','mf','tr','gs','bi','ci'],Orianna:['ae','mf','tr','gs','bi','ci'],Galio:['af','sb','bp','og','mf','tr'],Hwei:['co','mf','tr','gs','bi','ci'],Taliyah:['co','mf','tr','gs','bi','ci'],Akali:['el','cs','si','uh','bp','og']};

/* ---------- Weitere Champions, Counter, Mitspieler ---------- */
Object.assign(CKEY,{'LeBlanc':'Leblanc',"Kha'Zix":'Khazix',"Bel'Veth":'Belveth'});
for(const [n,c,h] of [['Fiora','Fi',330],['Gwen','Gw',200],['Mordekaiser','Mk',160],['Trundle','Tr',210],['Jax','Jx',270],['Poppy','Po',50],['Shen','Sh',290],['Graves','Gr',20],["Kha'Zix",'KZ',280],['Elise','El',345],["Bel'Veth",'BV',300],['Rengar','Rg',30],['Fizz','Fz',185],['LeBlanc','LB',310],['Kassadin','Ks',255],['Zoe','Zo',40],['Yasuo','Ys',215],['Lissandra','Ls',205],['Xerath','Xe',235],['Vayne','Vn',350],['Tristana','Ts',275],['Twitch','Tw',120],['Morgana','Mg',290],['Blitzcrank','Bl',55],['Pyke','Py',10],['Braum','Br',220],['Alistar','Al',260],['Janna','Jn',195],['Sona','So',225],['Zyra','Zy',130]]) CH[n]=[c,h,.5,1,1,1];
const CNT={
 'Ornn':[['Fiora',3.2],['Gwen',2.8],['Mordekaiser',2.1],['Trundle',1.9],['Camille',1.2]],
 'Jarvan IV':[['Lillia',2.9],['Poppy',2.4],['Graves',1.8],["Bel'Veth",1.5],['Elise',1.1]],
 'Jinx':DRAFT.enemyInto,
 'Lulu':[['Blitzcrank',2.7],['Nautilus',2.2],['Pyke',1.9],['Zyra',1.4],['Sona',.9]],
 'Camille':[['Jax',3.0],['Renekton',2.4],['Poppy',2.2],['Shen',1.6],['Fiora',1.1]],
 'Viego':[['Rengar',2.6],["Kha'Zix",2.3],['Jarvan IV',1.9],['Elise',1.7],['Lillia',1.2]],
 "Kai'Sa":[['Draven',2.6],['Tristana',2.1],['Ezreal',1.6],['Twitch',1.3],['Vayne',.8]],
 'Nautilus':[['Morgana',3.3],['Braum',2.5],['Alistar',1.9],['Janna',1.5],['Thresh',1.0]],
 'Vex':[['Xerath',2.6],['Hwei',2.1],['Lissandra',1.7],['Syndra',1.3],['Galio',.9]],
 'Ahri':[['Lissandra',2.3],['Galio',1.9],['Vex',1.8],['Kassadin',1.4],['Fizz',.9]],
 'Syndra':[['Fizz',3.0],['Kassadin',2.4],['Yasuo',2.0],['LeBlanc',1.5],['Zoe',.8]],
 'Orianna':[['Fizz',2.6],['Xerath',2.0],['Syndra',1.7],['Kassadin',1.2],['Viktor',.8]],
 'Galio':[['Xerath',2.3],['Hwei',1.9],['Syndra',1.4],['Zoe',1.1],['Orianna',.9]],
 'Hwei':[['Fizz',2.8],['Kassadin',2.2],['Yasuo',1.8],['LeBlanc',1.4],['Zoe',.9]]
};
const NA=['Moss','Pixel','Quiet','Lamp','Salt','Fern','Hexa','Rook','Tin','Dust','Ash','Kite','Velvet','Copper','Night','Frost','Paper','Storm','Amber','Cinder','Hollow','Maple','Nova','Pebble'], NB=['grave','pike','wick','post','wind','gully','byte','lantern','mote','flier','fox','moth','tide','bloom','crow'];
const POOL=NA.flatMap(a=>NB.map(b=>a+b)).filter(n=>n!=='Nightwick').sort((a,b)=>hash(a)-hash(b)||(a<b?-1:1)), PR=Object.fromEntries(ROLES.map((R,i)=>[R,POOL.filter((_,k)=>k%5===i)]));
/* Spieler im Live-Spiel: [Verbündeter, Gegner] je Rolle */
const LIVEN=Object.fromEntries(ROLES.map(R=>[R,[PR[R][0],PR[R][1]]])), MAINC={}, OFFR=new Set([PR.Jungle[2],PR.Mid[2]]); LIVEN.Top[0]=PR.Jungle[2]; LIVEN.Bot[1]=PR.Mid[2];
Object.entries(DRAFT.ally).forEach(([R,c])=>MAINC[LIVEN[R][0]]=c); MAINC[LIVEN.Support[0]]=DRAFT.support; Object.entries(DRAFT.enemy).forEach(([R,c])=>MAINC[LIVEN[R][1]]=c); MAINC[LIVEN.Bot[1]]=DRAFT.enemyBot;
const _g={}, gid=n=>'p'+n.toLowerCase();
function guest(name){
 const id=gid(name); if(_g[id]) return _g[id];
 const r=rng(hash(name)), R=ROLES.find(x=>PR[x].includes(name)), games=70+Math.floor(r()*230), wr=.465+r()*.1, b={Top:[5.4,5.2,5.6,6.8],Jungle:[6.2,5,8.6,5.9],Mid:[6.9,5,6.9,7.4],Bot:[7.6,5.2,6.6,8],Support:[1.7,5.3,13.2,1.2]}[R], j=(x,q)=>+(x*(1+(r()-.5)*q)).toFixed(1);
 let C=[...BYROLE[R]].sort((x,y)=>hash(name+x)-hash(name+y)).slice(0,6); const mc=MAINC[name]; if(mc){C=C.filter(c=>c!==mc);C=C.slice(0,5);C.splice(OFFR.has(name)?5:Math.floor(r()*3),0,mc)}
 const ch=C.map((c,i)=>{const g=Math.max(3,Math.round(games*[.31,.22,.15,.11,.07,.05][i]));return [c,g,Math.round(g*clamp(wr+(r()-.45)*.16,.3,.75)),j(b[0],.3),j(b[1],.2),j(b[2],.3),j(b[3],.12)]});
 return _g[id]={id,guest:true,pic:1+hash(name)%28,name,tag:hash(name)%3?'EUW':String(1000+hash(name)%9000),region:'EUW',tags:[],color:'#7F8DA5',role:R,abs:2060+Math.floor(r()*330),games,wins:Math.round(games*wr),last:at(Math.floor(r()*2),12+Math.floor(r()*2),Math.floor(r()*30)),seed:1000+hash(name)%90000,freq:.8+r()*.8,wr,recent:Array.from({length:20},()=>r()<.04?'R':r()<wr?'W':'L').join(''),flex:[2+Math.floor(r()*5),9+Math.floor(r()*8)],ch};
}
const guestById=id=>{const n=POOL.find(x=>gid(x)===id);return n?guest(n):null};
/* Zusammen gespielt: zwei feste Mitspieler je Account */
const duos=a=>ROLES.filter(R=>R!==a.role).sort((x,y)=>hash(a.id+x)-hash(a.id+y)).slice(0,2).map((R,i)=>[R,PR[R][(hash(a.id)+i*7)%PR[R].length],[42,22][i]]);

const SPELL={Flash:'SummonerFlash',Teleport:'SummonerTeleport',Smite:'SummonerSmite',Ignite:'SummonerDot',Barrier:'SummonerBarrier',Exhaust:'SummonerExhaust'};
const STYLE={Domination:'7200_Domination',Precision:'7201_Precision',Sorcery:'7202_Sorcery',Inspiration:'7203_Whimsy',Resolve:'7204_Resolve'};
Object.assign(RUNE,{cq:['Conqueror','Precision/Conqueror/Conqueror.png'],lt:['Lethal Tempo','Precision/LethalTempo/LethalTempoTemp.png'],tp:['Triumph','Precision/Triumph.png'],la:['Legend: Alacrity','Precision/LegendAlacrity/LegendAlacrity.png'],cg:['Coup de Grace','Precision/CoupDeGrace/CoupDeGrace.png'],gr:['Grasp of the Undying','Resolve/GraspOfTheUndying/GraspOfTheUndying.png'],dm:['Demolish','Resolve/Demolish/Demolish.png'],sw:['Second Wind','Resolve/SecondWind/SecondWind.png'],fl:['Font of Life','Resolve/FontOfLife/FontOfLife.png'],rv:['Revitalize','Resolve/Revitalize/Revitalize.png']});
const RTYPE={ad:['lt','tp','la','cg','bi','ci'],br:['cq','tp','la','cg','sw','og'],ta:['gr','dm','sw','og','bi','ci'],ma:['el','cs','si','uh','mf','tr'],se:['ae','mf','tr','gs','fl','rv'],st:['af','fl','bp','og','bi','ci']};
