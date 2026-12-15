import {validateProgress} from './progress-validation.mjs';
import {descriptor} from './plant-visual.mjs';
import {campStations} from './camp-layout.mjs';
import {Siege} from './siege.mjs';
// Browser simulation and save adapter. One runtime for browser, installed PWA and verified server simulation.
export const fresh = () => ({schemaVersion:5,progressionMode:'staged',discoveries:[],character:{},inventory:[],equipment:{},coins:0,seeds:0,workshop:{},completed:[],research:[],milestones:[],owned:[],hands:false,boots:false,paidRuns:[],records:{},runs:0,lastClock:0,excluded:'',unlocked:[],announcements:[],bestDistance:0,totalDistance:0,recipes:[]});
export function outfit(config,selected={}){
 const equipment={};for(const [slot,id]of Object.entries(config.starterEquipment)){
  const candidate=Object.hasOwn(selected,slot)?selected[slot]:id;
  equipment[slot]=config.clothing.some(item=>item.id===candidate&&item.slot===slot)?candidate:null;
 }return equipment;
}
function clothingMigration(data,config){
 if(!Array.isArray(data.inventory)||!data.equipment||typeof data.equipment!=='object')throw Error('Invalid progress file');
 data.inventory=[...new Set(data.inventory.filter(id=>config.clothing.some(item=>item.id===id)))];
 const equipment={};for(const slot of Object.keys(config.starterEquipment)){
  const id=data.equipment[slot];equipment[slot]=data.inventory.includes(id)&&config.clothing.some(item=>item.id===id&&item.slot===slot)?id:null;
 }data.equipment=equipment;return data;
}
function eligible(data,rule){
 return data.runs>=rule.runs&&data.totalDistance>=rule.total&&
  (data.bestDistance>=rule.best||Boolean(rule.attributeLevel&&Object.values(data.workshop).some(level=>level>=rule.attributeLevel)));
}
function unlockTrainingAttributes(data,config){
 for(const {id} of config.workshop)if(!data.unlocked.includes(id))data.unlocked.push(id);
}
function migrateUnlocks(data,input,config){
 if(!input.progressionMode){
  data.unlocked=[...new Set([...data.unlocked,...config.progression.filter(rule=>eligible(data,rule)).map(rule=>rule.id)])];
 }
 if(data.unlocked.includes('training'))unlockTrainingAttributes(data,config);
 data.announcements=data.announcements.filter(id=>id!=='classes'&&!config.workshop.some(attribute=>attribute.id===id)).slice(0,1);
 return data;
}
export function migrate(input,config){
 validateProgress(input,config);
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Unsupported save version. File preserved.');
 if(input.schemaVersion===5){const data={...fresh(),...structuredClone(input)};return clothingMigration(migrateUnlocks(data,input,config),config);}
 if(input.schemaVersion===4){const data={...fresh(),...structuredClone(input),schemaVersion:5};data.announcements=data.announcements.filter(id=>id!=='classes');if(data.character.name){data.equipment=outfit(config);data.inventory=Object.values(data.equipment).filter(Boolean);}return migrateUnlocks(data,input,config);}
 if(!input.schemaVersion)return {...fresh(),legacyCoins:Math.max(0,Number(input.coins)||0),legacyBest:Number(input.best)||0};
 if(input.schemaVersion!==3)throw Error('Unsupported save version. File preserved.');
 const d={...fresh(),...structuredClone(input),schemaVersion:4};
 const best=Math.max(0,...Object.entries(d.records).filter(([k])=>k.includes(':live:')).map(([,v])=>Number(v)),...d.milestones.map(k=>Number(k.split(':')[1])*10.5));
 d.bestDistance=best;d.totalDistance=best;d.announcements=[];d.unlocked=[];
 if(d.character.name){d.unlocked.push('classes');if(d.runs)d.unlocked.push('training','strength','agility','magnet','luck','yield','flying','forge','wardrobe');
 if(d.milestones.includes('T1:60')||d.completed.length||d.research.length)d.unlocked.push('garden');
 if(d.milestones.includes('T2:120')||d.owned.includes('boots')||d.completed.includes('air'))d.unlocked.push('diamond','research2');
 if(d.milestones.includes('T2:120'))d.recipes=['boots'];
 if(d.milestones.includes('T3:180'))d.unlocked.push('research3');
 for(const [id,n]of Object.entries(d.workshop))if(n>0)d.unlocked.push('training',id);
 if(d.owned.length)d.unlocked.push('forge','wardrobe');}
 d.unlocked=[...new Set(d.unlocked)];d.milestones=config.milestones.filter(m=>best>=m.meters).map(m=>'distance:'+m.meters);return migrate(d,config);
}
export function height(sats,c){
 const n=Number(sats),a=c.anchors;let h;
 if(n<100000)h=4+8*Math.sqrt(n/100000);
 else {let i=0;while(i+1<a.length&&n>=a[i+1][0])i++;const[v,b]=a[i];h=i===a.length-1?b*1.5**Math.log10(n/v):Math.exp(Math.log(b)+Math.log(n/v)/Math.log(a[i+1][0]/v)*Math.log(a[i+1][1]/b));}
 return Math.round(h);
}
export function plant(sats,c){const value=BigInt(sats).toString(),n=Number(value),h=height(value,c);return {sats:value,btc:(BigInt(value)/100000000n)+'.'+(BigInt(value)%100000000n).toString().padStart(8,'0'),h,w:Math.max(c.width.min,Math.min(c.width.max,Math.round(c.width.base+c.width.slope*h))),type:value.startsWith('420')?'cannabis':n<100000?'flower':n<350000?'tulip':n<800000?'rose':n<1e6?'fern':n<1e8?'birch':n<1e9?'pine':n<1e11?'oak':'sequoia'};}
export class Queue {
 constructor(){this.cache=[];this.pending=[];this.used=new Set();this.seed=1;}
 random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 receive(rows){if(!Array.isArray(rows))return;for(const raw of rows.slice(0,1024)){if(!raw||typeof raw!=='object'||typeof raw.txid!=='string'||![ 'string','number'].includes(typeof raw.value))continue;const value=String(raw.value);if(value.length>16||!/^\d+$/.test(value)||BigInt(value)>2100000000000000n||!Number.isSafeInteger(Number(value))||!/^[a-f0-9]{64}$/.test(raw.txid)||this.cache.some(r=>r.txid===raw.txid))continue;const r={txid:raw.txid,value:BigInt(value).toString()};this.cache.push(r);if(!this.used.has(r.txid))this.pending.push(r);}
 this.cache=this.cache.slice(-512);this.pending=this.pending.slice(-512);}
 begin(seed){this.seed=seed>>>0;this.used.clear();this.pending=[...this.cache];}
 take(){while(this.pending.length&&this.used.size<10000){const r=this.pending.splice(Math.floor(this.random()*this.pending.length),1)[0];if(this.used.has(r.txid))continue;this.used.add(r.txid);return r;}return null;}
}
const hourMs=3600000;
const maxMineTime=4102444800000;
export class Game {
 get earned(){return Math.floor((this.earnedMilli||0)/1000);}
 set earned(value){this.earnedMilli=Math.round(value*1000);}
 constructor(config,data=fresh(),save=()=>{}){this.c=config;this.p=migrate(data,config);this.saveAdapter=save;this.q=new Queue();this.phase=this.p.character.name?'camp':'creation';this.station='';this.notice='';this.time=0;this.distance=0;this.animation=0;this.campX=320;this.campY=235;this.moves=new Set();this.target=null;this.demo=false;this.replay=false;this.skills={};this.obstacles=[];this.coins=[];this.hit={};this.flying={};this.y=0;this.earned=0;this.rescues=0;this.fuel=3;this.seed=1;
 const old=this.p.activeRun;if(old?.id){this.runId=old.id;this.demo=false;this.replay=old.mode!=='live';this.time=old.seconds;this.distance=old.score;this.earned=old.coins;this.runDrops=old.drops||[];this.runDiscoveries=old.discoveries||[];this.started=true;this.paid=false;this.settle();this.time=this.distance=this.earned=0;}this.updateResearch();}
 find(group,id){return this.c[group].find(x=>x.id===id)||{};}
 has(id){return this.p.unlocked.includes(id);}
 persist(){this.saveAdapter(this.p);}
 transaction(action){const old=structuredClone(this.p);try{if(!action())return false;this.persist();return true;}catch(error){this.p=old;this.notice='Cannot save progress';throw error;}}
 create(name,appearance){const role=appearance.class||'gardener';if(!name.trim()||this.p.character.name||!this.find('classes',role).id)return;const next={...appearance,name:name.trim().slice(0,24),class:role};try{validateProgress({schemaVersion:5,character:{...next,hairStyle:Math.max(0,Math.min(15,Math.trunc(Number(appearance.hairStyle)||0)))}},this.c);}catch{throw Error('Invalid character appearance');}this.transaction(()=>{this.p.character={...appearance,hairStyle:Math.max(0,Math.min(15,Math.trunc(Number(appearance.hairStyle)||0))),name:name.trim().slice(0,24),class:role};this.p.equipment=outfit(this.c,Object.fromEntries(Object.keys(this.c.starterEquipment).map(slot=>[slot,null])));this.p.inventory=[];this.p.coins+=this.p.legacyCoins||0;delete this.p.legacyCoins;return true;});this.phase='camp';}
 canMine(){return this.phase==='camp'&&!!this.p.character.name&&!this.replay&&!this.p.adminTest;}
 mineBalance(now=Date.now()){
  const mine=this.p.mine;
  if(!mine)return {work:0,coins:0,capacity:0};
  const rate=this.c.mine.tiers[mine.active-1].perHour,capacity=rate*this.c.mine.storageHours;
  const elapsed=Math.max(0,Math.min(maxMineTime,Math.floor(now))-mine.since);
  const work=Math.max(mine.work,Math.min(capacity*hourMs,mine.work+elapsed*rate));
  return {work,coins:Math.floor(work/hourMs),capacity:Math.max(capacity,Math.floor(mine.work/hourMs))};
 }
 mineAction(action,tier,now=Date.now()){
  if(!this.canMine()||!Number.isSafeInteger(now)||now<1||now>maxMineTime)return false;
  const mine=this.p.mine,owned=mine?.owned||0,balance=this.mineBalance(now);
  const offer=this.c.mine.tiers[tier-1];
  return this.transaction(()=>{
   const since=Math.max(mine?.since||0,now);
   if(action==='buy'&&tier===owned+1&&offer&&this.p.coins>=offer.cost){
    this.p.coins-=offer.cost;
    this.p.mine={owned:tier,active:mine?.active||tier,since,work:balance.work};
   }else if(action==='activate'&&mine&&Number.isInteger(tier)&&tier>=1&&tier<=owned&&tier!==mine.active){
    this.p.mine={...mine,active:tier,since,work:balance.work};
   }else if(action==='collect'&&mine&&balance.coins>0&&this.p.coins<2000000000){
    const coins=Math.min(balance.coins,2000000000-this.p.coins);
    this.p.coins+=coins;
    this.p.mine={...mine,since,work:balance.work-coins*hourMs};
   }else return false;
   return true;
  });
 }
 equipClothing(id){if(this.phase!=='camp')return false;return this.transaction(()=>{const item=this.find('clothing',id);if(!item.id||!this.p.inventory.includes(id))return false;this.p.equipment[item.slot]=this.p.equipment[item.slot]===id?null:id;return true;});}
 unlocks(){
  const siege=this.p.siege;
  const next=this.c.progression.find(rule=>!this.has(rule.id)&&(eligible(this.p,rule)||
   (siege?.runs>0&&siege.bestWave>=this.c.siege.unlockWaves[rule.id])));
  if(next){
   this.p.unlocked.push(next.id);
   if(next.id==='training')unlockTrainingAttributes(this.p,this.c);
   this.p.announcements=[next.id];
  }
 }
 bonus(id,level=this.p.workshop[id]||0){
  const stat=this.find('workshop',id),progress=Math.max(0,Math.min(50,level))/50;
  if(stat.curve==='soft-cap'){
   const knee=stat.softCapLevel/50;
   if(progress<=knee)return stat.earlyEffect*progress*progress;
   const early=stat.earlyEffect*knee*knee;
   const slope=2*stat.earlyEffect*knee*(1-knee);
   const late=(progress-knee)/(1-knee);
   // Continue the early curve smoothly while reaching the configured final bonus.
   return early+late*(slope+late*(stat.effect-early-slope));
  }
  return stat.effect*(stat.curve==='sqrt'?Math.sqrt(progress):stat.curve==='quadratic'?progress*progress:progress);
 }
 jumpHeight(level=this.p.workshop.strength||0){
  const f=this.c.physics,role=this.find('classes',this.p.character.class);
  return Math.min(f.jumpCap,f.jumpVelocity**2/(2*f.heldGravity)*(1+(role.jump||0)+
   this.bonus('strength',level)+(this.p.boots?this.find('items','boots').jump:0)));
 }
 price(id){const b=this.find('workshop',id),n=this.p.workshop[id]||0;return n>=50?-1:Math.ceil(b.baseCost*b.growth**n);}
 buy(id){return this.transaction(()=>{const cost=this.price(id);if(!this.has(id)||cost<0||this.p.coins<cost)return false;this.p.coins-=cost;this.p.workshop[id]=(this.p.workshop[id]||0)+1;return true;});}
 craft(id){return this.transaction(()=>{const item=this.find('items',id);if(!this.has(item.feature)||this.p.owned.includes(id)||this.p.coins<item.cost||(item.recipe&&!this.p.recipes.includes(id)&&this.p.bestDistance<Number(item.recipe.split(':')[1])))return false;this.p.coins-=item.cost;this.p.owned.push(id);return true;});}
 equip(id){return this.transaction(()=>{if(!this.find('items',id).id||!this.p.owned.includes(id))return false;this.p[id]=!this.p[id];return true;});}
 // Compatibility entry point: a saved role can only change through reset and creation.
 changeClass(){return false;}
 research(id,now=Date.now()/1000){this.updateResearch(now);return this.transaction(()=>{const r=this.find('research',id),slots=1+Number(this.has('research2'))+Number(this.has('research3'));if(!r.id||!this.has('garden')||this.p.completed.includes(id)||this.p.research.some(j=>j.id===id)||this.p.research.length>=slots||this.p.coins<r.cost||this.p.seeds<r.seeds)return false;now=Math.max(now,this.p.lastClock);this.p.coins-=r.cost;this.p.seeds-=r.seeds;this.p.research.push({id,started:now,end:now+r.seconds});return true;});}
 updateResearch(now=Date.now()/1000){if(now<0||now>4102444800)return;now=Math.max(now,this.p.lastClock||0);this.p.lastClock=now;const done=this.p.research.filter(j=>now>=j.end);if(done.length){for(const j of done)if(!this.p.completed.includes(j.id))this.p.completed.push(j.id);this.p.research=this.p.research.filter(j=>now<j.end);this.persist();}}
 available(){return this.c.skills.filter(s=>(s.unlock==='base'||this.p.completed.includes(s.unlock))&&(s.id!=='jetpack'||this.has('diamond'))&&s.id!==this.p.excluded);}
 effect(id){return this.find('skills',id).effects?.[(this.skills[id]||0)-1]||0;}
 stats(){
  const role=this.find('classes',this.p.character.class),f=this.c.physics;
  const strength=this.bonus('strength'),leap=this.effect('leap');
  const permanent=(role.jump||0)+strength+(this.p.boots?this.find('items','boots').jump:0);
  const jumpBonus=permanent+leap;
  const permanentHeight=Math.min(f.jumpCap,f.jumpVelocity**2/(2*f.heldGravity)*Math.max(0,1+permanent));
  const doubleRank=this.skills.double||1;
  const mastery=doubleRank===3?f.doubleJumpMastery*(this.p.workshop.strength||0)/50:0;
  return {
   tapVelocity:f.tapVelocity*Math.sqrt(Math.max(0,1+jumpBonus-strength)),
   airCap:Math.min(f.doubleJumpCaps[doubleRank-1],permanentHeight*(f.airHeightFactor+mastery)),
   jetCap:Math.min(f.airCap,permanentHeight*f.jetHeightFactor),
   jumpVelocity:Math.min(f.jumpVelocity*Math.sqrt(Math.max(0,1+jumpBonus)),Math.sqrt(2*f.heldGravity*f.jumpCap)),
   magnet:f.magnet*Math.min(f.magnetCap,1+(role.magnet||0)+this.bonus('magnet')+this.effect('magnet')+(this.p.hands?this.find('items','hands').magnet:0)),
   economy:Math.min(this.c.run.maxEconomyBonus,(role.coins||0)+this.bonus('yield')),
   buffer:f.buffer,timeScale:(1-this.bonus('agility'))*(1-this.effect('timeslow')),class:role.id,
  };
 }
 offers(count,synergy=false){let candidates=this.available().filter(s=>(this.skills[s.id]||0)<s.maxRank&&(this.skills[s.id]||Object.keys(this.skills).length<this.c.run.maxSkills)&&(s.id!=='shield'||this.rescuesGranted<this.c.physics.rescueCap));if(synergy){const tags=this.available().filter(s=>this.skills[s.id]).flatMap(s=>s.tags);const match=candidates.filter(s=>s.tags.some(t=>tags.includes(t)));if(match.length)candidates=match;}
 const out=[];while(candidates.length&&out.length<count){const s=candidates.splice(Math.floor(this.q.random()*candidates.length),1)[0],roll=this.q.random()*100,luck=this.bonus('luck')*100,w=this.c.rarityWeights;const rarity=roll<w[0]-luck?'common':roll<w[0]+w[1]-luck*.2?'rare':'epic';const gain=Math.min(this.c.rarityEffects[rarity],s.maxRank-(this.skills[s.id]||0));out.push({...s,rarity,gain,nextRank:(this.skills[s.id]||0)+gain});}return out.length?out:[{id:'coins',name:'Coin cache',gain:5}];}
 apply(offer){if(!this.demo&&!this.replay&&offer.id!=='coins'&&!this.runDiscoveries.includes(offer.id))this.runDiscoveries.push(offer.id);if(offer.id==='coins'){this.earnedMilli+=Math.round(1000*this.c.run.fallbackCoins*(1+this.stats().economy));return;}if(offer.id==='shield'&&!this.skills.shield)this.rescue();this.skills[offer.id]=offer.nextRank;this.trace.push({event:'skill',time:this.time,id:offer.id,rank:offer.nextRank});}
 rescue(){if(this.rescuesGranted<this.c.physics.rescueCap){this.rescues++;this.rescuesGranted++;}}
 receive(rows){this.q.receive(rows);if(this.phase==='connecting'&&this.q.cache.length)this.start(false);else if(this.phase==='waiting'&&this.q.pending.length&&this.q.used.size<10000){this.phase='countdown';this.countdown=3;}}
 startPractice(model='all'){if(model!=='all'&&!this.find('trainingModels',model).id)return false;this.start(true);this.practiceModel=model;this.choices=[];this.phase='running';this.started=true;return true;}
 start(demo=false,seed=Math.floor(Math.random()*2**32)){this.settle();this.siege=null;this.moves.clear();this.target=null;this.station='';if(!demo&&!this.q.cache.length){this.phase='connecting';return;}this.demo=demo;this.practiceModel=null;this.runId=globalThis.crypto?.randomUUID?.()||'run-'+Date.now()+'-'+Math.random();this.paid=false;this.started=false;this.seed=seed;this.q.begin(seed);this.skills={};this.obstacles=[];this.coins=[];this.hit={};this.flying={};this.trace=[];this.y=this.velocity=this.distance=this.time=this.earned=this.spawn=this.buffer=this.invulnerable=this.checkpoint=0;this.landing=0;this.index=this.collected=this.rescues=this.rescuesGranted=this.pickups=0;this.nextUpgrade=this.c.run.upgradeEvery;this.nextChoice=this.c.run.choiceEveryMetres;this.nextDrop=this.c.loot.firstDistance;this.lootSeed=(seed^0x9e3779b9)>>>0;this.runDrops=[];this.runDiscoveries=[];this.fuel=this.c.physics.fuel;this.glide=0;this.airUsed=this.emergency=this.held=this.jet=false;for(const set of this.c.sets)if(set.requires.every(id=>this.p[id]))for(let i=0;i<set.rescues;i++)this.rescue();this.doubleCooldown=0;this.choices=this.c.startingSkills.filter(id=>this.available().some(s=>s.id===id)).map(id=>({...this.find('skills',id),rarity:'common',gain:1,nextRank:1}));this.phase='select';}
 choose(i){if(this.phase!=='select'||!this.choices[i])return;this.apply(this.choices[i]);this.started=true;this.phase='running';this.saveCheckpoint();}
 chooseUpgrade(index){
  if(this.phase!=='upgrade'||!this.choices[index])return;
  this.apply(this.choices[index]);this.choices=[];this.phase='running';this.saveCheckpoint();
 }
 lootRoll(){this.lootSeed=(Math.imul(this.lootSeed,1664525)+1013904223)>>>0;return this.lootSeed/2**32;}
 checkClothingDrop(){
  if(this.demo||this.replay||this.runDrops.length||this.distance<this.nextDrop)return;
  const loot=this.c.loot;
  this.nextDrop+=loot.interval;
  const item=this.rollClothing();
  if(!item)return;
  this.runDrops.push(item.id);
  this.saveCheckpoint();
 }
 rollClothing(){
  const loot=this.c.loot;
  const full=Object.keys(this.c.starterEquipment).every(slot=>this.c.clothing.some(item=>item.slot===slot&&this.p.inventory.includes(item.id)));
  if(this.lootRoll()>=(full?loot.fullChance:loot.earlyChance))return null;
  const rarity=this.lootRoll(),available=this.c.clothing.filter(item=>!this.p.inventory.includes(item.id));
  const pool=available.filter(item=>rarity<loot.legendaryChance?loot.legendary.includes(item.id):rarity<loot.legendaryChance+loot.rareChance?loot.rare.includes(item.id):!loot.rare.includes(item.id)&&!loot.legendary.includes(item.id));
  return pool.length?pool[Math.floor(this.lootRoll()*pool.length)]:null;
 }
 startSiege(seed=Math.floor(Math.random()*2**32)){
  if(this.replay||!['camp','siege'].includes(this.phase))return false;
  this.settle();
  this.moves.clear();
  this.target=null;
  this.station='';
  this.demo=false;
  this.started=false;
  this.lootSeed=(seed^0x9e3779b9)>>>0;
  this.runId=globalThis.crypto?.randomUUID?.()||'siege-'+Date.now()+'-'+seed;
  this.siege=new Siege(this.c.siege,this.q,seed,{...this.p.workshop});
  this.phase='siege';
  return true;
 }
 stepSiege(dt){
  const siege=this.siege;
  const previousStatus=siege.status;
  siege.step(dt);
  if(!siege.drops.length&&siege.kills>=siege.nextLoot){
   siege.nextLoot+=this.c.siege.lootInterval;
   const item=this.rollClothing();
   if(item)siege.drops.push(item.id);
  }
  if(siege.status===previousStatus)return;
  if(siege.status==='over'||siege.status==='completed')this.saveSiege(true);
  else if(siege.status==='upgrade')this.saveSiege();
 }
 saveSiege(finish=false){
  const siege=this.siege;
  if(!siege.totalSpawns||siege.paid||this.p.adminTest)return;
  const old=this.p.siege??{runs:0,bestWave:0,kills:0,skills:[]};
  const skills=[...new Set([...old.skills,...Object.keys(siege.ranks)])];
  if(!finish&&siege.cleared===siege.savedWave&&skills.length===old.skills.length)return;
  this.transaction(()=>{
   this.p.coins+=siege.gold-siege.savedGold;
   this.p.inventory=[...new Set([...this.p.inventory,...siege.drops])];
   this.p.siege={
    runs:old.runs+Number(finish),bestWave:Math.max(old.bestWave,siege.cleared),
    kills:old.kills+siege.kills-siege.savedKills,skills
   };
   if(finish)this.unlocks();
   return true;
  });
  siege.savedGold=siege.gold;
  siege.savedKills=siege.kills;
  siege.savedWave=siege.cleared;
  siege.paid=finish;
 }
 jump(){if(this.phase!=='running')return;this.held=true;this.trace.push({event:'jump',time:this.time});const f=this.c.physics;if(this.y<=.01){this.velocity=this.stats().jumpVelocity;this.airUsed=false;this.glide=this.effect('glider');}else if(!this.airUsed&&((this.skills.double&&this.doubleCooldown<=0)||(this.p.character.class==='explorer'&&!this.emergency))){const ready=this.skills.double&&this.doubleCooldown<=0,cap=this.stats().airCap;if(this.y>=cap)return;this.velocity=Math.sqrt(2*f.heldGravity*(cap-this.y))*(ready?this.effect('double'):.65);this.airUsed=true;if(ready)this.doubleCooldown=this.find('skills','double').cooldown;else this.emergency=true;}else this.buffer=this.stats().buffer;}
 release(){this.held=false;if(this.phase==='running'&&this.velocity>this.stats().tapVelocity)this.velocity=this.stats().tapVelocity;}
 pause(){if(this.phase==='siege'){this.siege.pause();return;}if(this.phase==='paused'){this.phase=this.resume;if(this.phase==='waiting'&&this.q.pending.length){this.phase='countdown';this.countdown=3;}}else if(['running','waiting','countdown'].includes(this.phase)){this.resume=this.phase;this.phase='paused';this.held=this.jet=false;}}
 region(){return this.c.regions.filter(r=>this.distance>=r.meters).at(-1)||this.c.regions[0];}
 spawnPlant(){const samples=this.c.trainingModels;const sample=this.practiceModel&&this.practiceModel!=='all'?this.find('trainingModels',this.practiceModel):samples[this.index%samples.length];const row=this.demo?{txid:'',value:sample.sats}:this.q.take();if(!row)return;const p={...plant(row.value,this.c),x:680,instance:this.index++,txid:row.txid,resolved:false,status:this.demo?'demo':'observed'};p.visual=descriptor(p.type,p.sats,p.h,p.txid,this.demo?sample.id:'');this.obstacles.push(p);this.trace.push({event:'transaction',time:this.time,plant:{...p}});for(let i=0;i<2;i++)this.coins.push({x:720+i*20,y:28+(this.index%3)*12,taken:false});this.spawn=this.c.physics.spacing[(this.index-1)%this.c.physics.spacing.length];}
 tick(dt){if(!Number.isFinite(dt)||dt<=0)return;dt=Math.min(dt,.25);const parts=Math.ceil(dt*120);for(let i=0;i<parts;i++)this.step(dt/parts);if(this.trace?.length>20000)this.trace=this.trace.slice(-20000);}
 step(dt){if(this.phase==='camp'){this.animation+=dt;if(this.station||this.p.announcements.length)return;let dx=Number(this.moves.has('right'))-Number(this.moves.has('left')),dy=Number(this.moves.has('down'))-Number(this.moves.has('up'));if(this.target){dx=this.target.x-this.campX;dy=this.target.y-this.campY;if(Math.hypot(dx,dy)<2){this.target=null;dx=dy=0;}}const len=Math.hypot(dx,dy);if(len){this.campX=Math.max(35,Math.min(605,this.campX+dx/len*Math.min(92*dt,len)));this.campY=Math.max(158,Math.min(315,this.campY+dy/len*Math.min(92*dt,len)));}return;}
 if(this.phase==='siege'){this.stepSiege(dt);return;}
 if(this.phase==='countdown'){this.countdown-=dt;if(this.countdown<=0)this.phase='running';return;}if(this.phase!=='running')return;
 if(!this.demo&&this.spawn<=0&&(!this.q.pending.length||this.q.used.size>=10000)&&!this.obstacles.length){this.phase='waiting';this.held=this.jet=false;return;}
 const f=this.c.physics,s=this.stats();dt*=s.timeScale;this.doubleCooldown=Math.max(0,(this.doubleCooldown||0)-dt);this.landing=Math.max(0,(this.landing||0)-dt);this.time+=dt;this.animation+=dt;this.invulnerable=Math.max(0,this.invulnerable-dt);this.buffer=Math.max(0,this.buffer-dt);const speed=f.speed*Math.min(f.maxSpeedFactor,1+this.time/1200);this.distance+=speed*dt/10;this.spawn-=dt;if(this.spawn<=0)this.spawnPlant();if(this.y<=.01&&this.buffer>0){this.buffer=0;const held=this.held;this.jump();this.held=held;}
 let gravity=this.velocity>0?f.heldGravity:f.gravity;if(this.held&&this.velocity<0&&this.glide>0){gravity=f.gliderGravity;this.glide=Math.max(0,this.glide-dt);}if(this.jet&&this.skills.jetpack&&this.fuel>0){this.fuel=Math.max(0,this.fuel-dt);this.velocity=Math.min(this.velocity+f.jetAcceleration*dt,Math.sqrt(2*f.heldGravity*Math.max(0,s.jetCap-this.y)));gravity=f.heldGravity;}
 const wasAirborne=this.y>0;this.velocity-=gravity*dt;this.y=Math.max(0,this.y+this.velocity*dt);if(!this.y){if(wasAirborne)this.landing=.16;this.velocity=0;this.airUsed=false;this.glide=this.effect('glider');}
 for(const p of this.obstacles)p.x-=speed*dt;for(const coin of this.coins){coin.x-=speed*dt;if(!coin.taken&&Math.hypot(coin.x-108,coin.y-(this.y+18))<s.magnet){coin.taken=true;this.collected++;this.earnedMilli+=Math.round(1000*(1+Math.min(this.c.run.maxEconomyBonus,s.economy+this.effect('bitcoin')+(this.y>3?this.effect('aircoins'):0))));}}
 if(!this.demo&&this.has('flying')&&this.time>=this.nextUpgrade){
  this.nextUpgrade+=this.c.run.upgradeEvery;
  if(!this.skills.bitcoin&&!this.flying.id&&this.lootRoll()<this.bonus('luck')){
   this.flying={...this.find('skills','bitcoin'),nextRank:1,age:-2,x:600,y:35};
  }
 }
 if(this.flying.id){const fl=this.flying,window=this.c.run.upgradeWindow+(s.class==='collector'?1:0);fl.age+=dt;fl.x=fl.age<0?132-fl.age*234:132-48*fl.age/window;fl.blocked=this.obstacles.some(p=>p.x<155&&p.x+p.w>80&&p.h>35);if(fl.blocked&&fl.age>=0)fl.age=-.05;else if(fl.age>=0&&Math.hypot(fl.x-108,35-(this.y+18))<25){this.apply(fl);this.pickups++;this.flying={};this.saveCheckpoint();}else if(fl.age>window)this.flying={};}
 for(const p of this.obstacles)if(!p.resolved&&p.x+p.w-3>100&&p.x+3<115&&this.y+2<p.h-2){if(this.invulnerable>0)continue;if(this.rescues){this.rescues--;p.resolved=true;this.invulnerable=f.invulnerability;}else{this.hit={...p};this.phase='over';this.settle();break;}}
 if(this.phase==='running'){
  this.checkClothingDrop();
  if(!this.demo&&this.distance>=this.nextChoice){
   this.nextChoice+=this.c.run.choiceEveryMetres;this.choices=this.offers(3);
   this.phase='upgrade';this.held=this.jet=false;
  }
 }
 this.obstacles=this.obstacles.filter(p=>p.x>=-110);this.coins=this.coins.filter(c=>c.x>=-40);if(this.time-this.checkpoint>=this.c.run.checkpointEvery){this.saveCheckpoint();this.checkpoint=this.time;}}
 saveCheckpoint(){if(this.phase==='siege'||this.demo||this.paid||!this.started||!this.runId)return;this.p.activeRun={id:this.runId,tier:1,seconds:this.time,coins:Math.floor(this.earned),score:Math.floor(this.distance),class:this.p.character.class,drops:this.runDrops,discoveries:this.runDiscoveries,mode:this.replay?'replay:web':'live'};this.persist();}
 settle(){if(this.phase==='siege'){this.saveSiege(true);return;}if(!this.runId||this.paid)return;this.paid=true;if(!this.started||this.demo)return;if(this.p.paidRuns.includes(this.runId))return;const saved=this.transaction(()=>{this.p.paidRuns=[...this.p.paidRuns,this.runId].slice(-128);const score=Math.floor(this.distance),key=this.c.balanceVersion+':'+(this.replay?'replay:web':'live')+':T1:'+this.p.character.class;this.p.records[key]=Math.max(this.p.records[key]||0,score);if(!this.replay){this.p.coins+=Math.floor(this.earned);this.p.runs++;this.p.inventory=[...new Set([...this.p.inventory,...(this.runDrops||[])])];this.p.discoveries=[...new Set([...this.p.discoveries,...(this.runDiscoveries||[])])];this.p.bestDistance=Math.max(this.p.bestDistance,score);this.p.totalDistance+=score;for(const m of this.c.milestones){const id='distance:'+m.meters;if(score>=m.meters&&!this.p.milestones.includes(id)){this.p.milestones.push(id);this.p.coins+=m.coins;this.p.seeds+=m.seeds;}}this.unlocks();}this.p.activeRun={};return true;});if(saved&&!this.replay){try{this.onLiveRunFinished?.({runId:this.runId,name:this.p.character.name,role:this.p.character.class,rules:this.c.balanceVersion,score:Math.floor(this.distance),seconds:this.time,mode:'live'});}catch{}}}
 camp(){this.settle();if(this.siege){this.siege=null;this.runId=null;this.paid=true;this.started=false;}this.phase='camp';this.station='';this.moves.clear();this.target=null;}
 dismiss(){this.p.announcements.shift();this.persist();}
 campStations(){
  return campStations.filter(station=>!station.unlock||(station.id==='mine'?this.canMine():this.has(station.unlock)));
 }
 stationAt(x,y){
  return this.campStations().map(spot=>({spot,distance:Math.hypot(x-spot.x,y-spot.y)}))
   .filter(item=>item.distance<43).sort((a,b)=>a.distance-b.distance)[0]?.spot;
 }
 tapStationAt(x,y){
  return this.campStations().find(station=>{
   const [left,top,width,height]=station.tap;
   const dx=x-station.x-left,dy=y-station.y-top;
   return dx>=0&&dx<width&&dy>=0&&dy<height;
  })||this.stationAt(x,y);
 }
 nearby(){return this.stationAt(this.campX,this.campY)?.id||'';}
 interact(){
  if(this.phase!=='camp'||this.station||this.p.announcements.length)return;
  this.moves.clear();this.target=null;const id=this.nearby();
  if(id==='portal'&&this.replay)this.start(false);else this.station=id;
 }
 state(){return {doubleCooldown:this.doubleCooldown||0,phase:this.phase,distance:this.distance,animation:this.animation,y:this.y,velocity:this.velocity,landing:this.landing||0,invulnerable:this.invulnerable,profile:this.p,region:this.region(),regionIndex:this.c.regions.indexOf(this.region()),obstacles:this.obstacles,coins:this.coins,hit:this.hit,flying:this.flying,campX:this.campX,campY:this.campY,facingLeft:this.moves.has('left')||!!(this.target&&this.target.x<this.campX),moving:this.moves.size>0||!!this.target};}
}
