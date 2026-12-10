import {CHARTER_LAYOUT} from '../packs/behavior/scripts/charter-layout.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import * as R from '../packs/behavior/scripts/global-research.js';
import * as E from '../packs/behavior/scripts/settlement-economy.js';
import {refreshProtection} from '../packs/behavior/scripts/settlement-effects.js';
import {MAP_POI_GLYPHS} from '../packs/behavior/scripts/settlement-map.js';
const realmLayout=CHARTER_LAYOUT.realmRows;
function realmRows(form,scope){
 const tag=realmLayout.tags[scope];
 return form.buttons.flatMap((record,index)=>{
  if(!record.startsWith(tag))return [];
  const action=Object.keys(realmLayout.actions).find(key=>record.includes(realmLayout.actions[key]));
  const roadTier=Object.keys(realmLayout.roadTiers).find(key=>record.includes(realmLayout.roadTiers[key]));
  const text=[tag,...Object.values(realmLayout.actions),...Object.values(realmLayout.roadTiers)]
   .reduce((value,marker)=>value.replace(marker,''),record);
  const [heading,owner,location,detail,time='']=text.split('\n');
  const name=heading.replace(/^§e|§r$/g,'');
  const [coordinates,distance]=location.split(' · ');
  const [development,status='']=detail.replace('Development ','').split(' · ');
  const actionLabel={send:'Send Route',establish:'Establish\nRoad'}[action]||'';
  const fields=scope==='roads'
   ?[name,owner,location.replace('Distance: ',''),detail.replace('Travel cost: ',''),'',time,'']
   :[name,owner,coordinates,distance,development,status,actionLabel];
  return [{index,fields,roadTier,action:Boolean(action),icon:form.icons[index]}];
 });
}
const mapLayout=CHARTER_LAYOUT.settlementMap;
const {point:pinMarker,province:provincePinMarker,tagLength,xBits,zBits,tooltipXBits,tooltipZBits}=mapLayout.item;
const itemPrefixLength=tagLength+xBits.length+zBits.length+tooltipXBits.length+tooltipZBits.length;
const pinText=record=>record.startsWith(pinMarker)||record.startsWith(provincePinMarker)?record.slice(itemPrefixLength):'';
const mapOverlays=(form,kind)=>form.buttons.filter(record=>
 Object.values(mapLayout.item.lines[kind]).some(tag=>record.startsWith(tag)));
const hour=3600000;
const fresh=(now=0)=>R.migrateResearch({productionVersion:2,developmentVersion:2,villages:{},global:{},stock:{},roads:{},economyAt:now});
const reload=s=>R.migrateResearch(JSON.parse(JSON.stringify(s)));
const grant=(s,key,material,n)=>R.applyContribution(s,key,material,n);
const village=(x=0)=>({id:'a',location:{x,y:64,z:0},dimension:'minecraft:overworld',biome:'minecraft:plains',efficiency:0,hearth:1,developmentValue:0,lifetimeProduced:{},census:{realmPowerTenths:100}});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} differs from ${b}`);

test('MineScape square rings use exact thresholds on both signed axes',()=>{
 for(const [i,d]of [2400,6000,11200,18400,28000].entries()){
  for(const sign of [-1,1])for(const axis of ['x','z']){
   const location={x:0,z:0,y:9999};location[axis]=sign*(d-0.001);
   assert.equal(R.zoneIndex(location),i);location[axis]=sign*d;assert.equal(R.zoneIndex(location),i+1);
  }
 }
 assert.equal(R.zoneAt({x:2000,z:2000}),'Heartlands');
 assert.equal(R.zoneAt({x:-6000,z:6000}),'Wildlands');
 assert.equal(R.zoneAt({x:28000,z:0}),'Blackreach');assert.equal(R.zoneAt({x:NaN,z:0}),null);
});
test('Stewardship is free at I and each further level costs exactly 192 copper',()=>{
 const s=fresh();assert.equal(s.global.innovation,1);
 for(let level=2;level<25;level++){
  assert.equal(grant(s,'innovation','minecraft:copper_ingot',191),191);assert.equal(s.global.innovation,level-1);
  assert.equal(grant(s,'innovation','minecraft:copper_ingot',100),1);assert.equal(s.global.innovation,level);
 }
 assert.equal(grant(s,'innovation','minecraft:emerald',192),0);
});
test('Capacity gives one slot per 64 mixed logs, saves partial progress and obeys Stewardship',()=>{
 let s=fresh();assert.equal(R.settlementLimit(s),2);
 grant(s,'capacity','minecraft:oak_log',40);s=reload(s);assert.equal(R.settlementLimit(s),2);
 assert.equal(s.researchProgress.capacity,40);assert.equal(grant(s,'capacity','minecraft:cherry_log',64),24);
 assert.equal(R.settlementLimit(s),3);assert.equal(grant(s,'capacity','minecraft:birch_log',64),0);
 grant(s,'innovation','minecraft:copper_ingot',192);assert.equal(grant(s,'capacity','minecraft:warped_stem',64),64);
 assert.equal(R.settlementLimit(s),4);assert.equal(Object.keys(s.villages).length,0);
});
test('Frontier unlocks only founding in sequence at fixed iron/gold costs within Stewardship',()=>{
 const s=fresh();assert.equal(R.foundingReason(s,'Heartlands'),'');assert.equal(R.foundingReason(s,'Borderlands'),'');
 for(const [i,cost]of [32,48,32,48].entries()){
  s.global.innovation=i+1;
  assert.match(R.foundingReason(s,R.ZONES[i+2]),/Frontier/);
  const material=i<2?'minecraft:iron_ingot':'minecraft:gold_ingot';
  assert.equal(grant(s,'frontier','minecraft:emerald',cost),0);
  grant(s,'frontier',material,cost-1);assert.equal(s.global.frontier,i);
  assert.equal(grant(s,'frontier',i<2?'minecraft:gold_ingot':'minecraft:iron_ingot',1),0);
  grant(s,'frontier',material,1);assert.equal(s.global.frontier,i+1);assert.equal(R.foundingReason(s,R.ZONES[i+2]),'');
 }
 assert.equal(s.global.innovation,4);assert.equal(R.settlementLimit(s),2);assert.equal(grant(s,'frontier','minecraft:gold_ingot',48),0);
});
test('Colonization costs 60 diamonds and preserves earlier zone-specific bonuses',()=>{
 const s=fresh();s.global.innovation=5;assert.equal(grant(s,'colonization','minecraft:diamond',4),0);
 grant(s,'frontier','minecraft:iron_ingot',32);let spent=0;
 for(let level=1;level<=5;level++){
  spent+=grant(s,'colonization','minecraft:diamond',4*level);
  for(let zone=0;zone<6;zone++)assert.equal(R.colonizationBonus(s,R.ZONES[zone]),zone>0&&zone<=level?zone/10:0);
 }
 assert.equal(spent,60);assert.equal(s.global.frontier,1);assert.equal(s.global.innovation,5);
});
test('Shared Storage starts at 128, adds 64 per level and costs 256 logs or stems',()=>{
 let s=fresh();assert.equal(R.storageIncrement(),64);assert.equal(E.capacity(s),128);
 assert.equal(grant(s,'storage','minecraft:poplar_log',256),0);
 grant(s,'capacity','minecraft:oak_log',64);
 for(const material of ['stone','oak_planks','oak_wood','warped_hyphae','dirt'])assert.equal(grant(s,'storage','minecraft:'+material,256),0);
 assert.equal(grant(s,'storage','minecraft:poplar_log',255),255);
 s=reload(s);assert.equal(E.capacity(s),128);
 assert.equal(grant(s,'storage','minecraft:stripped_warped_stem',64),1);assert.equal(E.capacity(s),192);
 assert.equal(grant(s,'storage','minecraft:oak_log',256),0);
});
test('Storage repricing preserves paid progress, including surplus at the Stewardship cap',()=>{
 let s=fresh();s.global.capacity=1;s.researchProgress.storage=511;
 s=reload(s);assert.equal(s.global.storage,1);assert.equal(s.researchProgress.storage,255);
 assert.deepEqual(reload(s),s);
 s.global.innovation=2;
 assert.equal(grant(s,'storage','minecraft:oak_log',64),1);
 assert.equal(s.global.storage,2);
});
test('Migration preserves stock, existing settlements, roads, local levels and unknown fields',()=>{
 const legacy={villages:{a:{...village(),efficiency:7,sanctuary:9,developmentValue:50000}},stock:{'minecraft:stone':9999},roads:{r:{level:3,from:'a',to:'b'}},global:{development:2,capacity:4,storage:3,frontier:2},custom:{keep:true}};
 const s=R.migrateResearch(legacy);assert.equal(s.global.innovation,9);assert.equal(s.villages.a.developmentValue,50000);
 assert.equal(s.stock['minecraft:stone'],9999);assert.equal(s.roads.r.level,3);assert.equal(s.global.frontier,2);
 assert.equal(s.researchLegacy.development,2);assert.equal(s.custom.keep,true);assert.deepEqual(reload(s),s);
 E.accountEconomy(s,hour);assert.equal(s.stock['minecraft:stone'],9999);
});
test('The first v0.0.32 backlog is paid under legacy effects before activating new storage and bonuses',()=>{
 const s={villages:{a:village(28000)},stock:{},global:{storage:0,colonization:5},roads:{},economyAt:0};
 E.accountEconomy(s,100*hour);close(E.stockTotal(s),128);assert.equal(s.researchVersion,3);assert.equal(E.capacity(s),128);
 s.stock={};const before=s.villages.a.developmentValue;E.accountEconomy(s,101*hour);
 assert.equal(E.development(s.villages.a),1);close(E.stockTotal(s),2.627625);close(s.villages.a.developmentValue-before,1.75175);
});
test('Stewardship caps endless local levels without capping permanent Development',()=>{
 const s=fresh(),v=village();v.biomeUnlocked=true;v.efficiency=1;v.sanctuary=1;v.developmentValue=100000;
 s.villages.a=v;assert.match(E.researchRequirement(v,'efficiency',s),/Stewardship/);assert.match(E.researchRequirement(v,'sanctuary',s),/Stewardship/);
 assert.equal(E.development(v),1000);assert.equal(R.localLevel(s,v,'efficiency'),1);
 grant(s,'innovation','minecraft:copper_ingot',192);assert.equal(E.researchRequirement(v,'efficiency',s),null);
 assert.equal(E.researchRequirement(v,'sanctuary',s),null);
 v.sanctuary=5;
 const props=new Map(),player={location:{x:0,z:0},dimension:{id:v.dimension},setDynamicProperty:(k,val)=>props.set(k,val),addEffect(){}};
 refreshProtection(player,s.villages,0,s.global.innovation);
 assert.equal(JSON.parse(props.get('jagsby_frontier:sanctuary')).level,2);
});
test('Founding enforces both research and capacity without rejecting existing settlements on migration',()=>{
 const s=fresh();s.villages.a=village();s.villages.b={...village(),id:'b'};
 assert.match(R.foundingReason(s,'Heartlands'),/capacity/);grant(s,'capacity','minecraft:oak_log',64);
 assert.equal(R.foundingReason(s,'Heartlands'),'');assert.match(R.foundingReason(s,'Wildlands'),/Frontier/);
 grant(s,'frontier','minecraft:iron_ingot',32);assert.equal(R.foundingReason(s,'Wildlands'),'');
 assert.equal(Object.keys(s.villages).length,2);assert.match(R.foundingReason(s,null),/zone/);
});
test('Offline Colonization output is separate from category-weighted base Development',()=>{
 const s=fresh();s.villages.a=village(28000);s.global.colonization=5;
 E.accountEconomy(s,20*hour);close(E.stockTotal(s),52.5);close(s.villages.a.developmentValue,35);
 close(Object.values(s.villages.a.lifetimeBaseProduced).reduce((a,n)=>a+n,0),35);
 close(Object.values(s.villages.a.lifetimeBonusProduced).reduce((a,n)=>a+n,0),17.5);
 const serialized=JSON.stringify(s);E.accountEconomy(s,20*hour);assert.equal(JSON.stringify(s),serialized);
});
test('Capacity limits base and bonus proportionally; blocked output cannot generate Development',()=>{
 const s=fresh();s.villages.a=village(28000);s.global.colonization=5;s.stock['minecraft:sand']=101.75;
 E.accountEconomy(s,20*hour);close(E.stockTotal(s),128);close(s.villages.a.developmentValue,17.5);
 E.accountEconomy(s,40*hour);close(s.villages.a.developmentValue,17.5);
});
test('Research changes do not reprice earlier offline production',()=>{
 let s=fresh();s.villages.a=village(28000);E.accountEconomy(s,20*hour);close(E.stockTotal(s),35);
 s.global.colonization=5;s=reload(s);E.accountEconomy(s,40*hour);close(E.stockTotal(s),87.5);close(s.villages.a.developmentValue,70);
});
test('Colonization catch-up remains independent of access frequency across Development thresholds',()=>{
 const s=fresh();s.global.colonization=5;s.global.storage=10;s.global.innovation=10;s.villages.a={...village(28000),developmentValue:99.9};
 const once=structuredClone(s),many=structuredClone(s);E.accountEconomy(once,100*hour);
 for(let t=hour;t<=100*hour;t+=hour)E.accountEconomy(many,t);
 close(E.stockTotal(once),E.stockTotal(many));close(once.villages.a.developmentValue,many.villages.a.developmentValue);
});
test('Partial contributions persist; excessive, fractional and invalid-resource submissions are clipped or refused',()=>{
 let s=fresh();grant(s,'innovation','minecraft:copper_ingot',90);s=reload(s);assert.equal(s.researchProgress.innovation,90);
 assert.equal(grant(s,'innovation','minecraft:copper_ingot',1000),102);
 for(const n of [-1,NaN,Infinity,1.5])assert.equal(grant(s,'innovation','minecraft:copper_ingot',n),0);
 assert.equal(grant(s,'innovation','minecraft:emerald',100),0);
 s.global.capacity=s.global.innovation;s.researchProgress.capacity=17;
 assert.equal(grant(s,'capacity','minecraft:oak_log',64),0);assert.equal(s.researchProgress.capacity,17);
});

async function runtime(initial=fresh(Date.now()),respond=()=>({canceled:true}),options={}){
 initial.villages.none??={...village(),id:'none',name:'Test',biome:'unknown',census:{realmPowerTenths:0},available:[]};
 E.accountEconomy(initial,initial.economyAt??Date.now());
 const slots=[{typeId:'minecraft:copper_ingot',amount:64},{typeId:'minecraft:copper_ingot',amount:64},{typeId:'minecraft:copper_ingot',amount:64}];
 let stored=JSON.stringify(initial),failWrite=0,write=0,failSlot=-1;
 const received=[];
 const inventory={addItem(item){received.push(item);return undefined;},size:slots.length,getItem(i){return slots[i]?{...slots[i]}:undefined;},setItem(i,item){if(i===failSlot){failSlot=-1;throw Error('interrupted inventory write');}slots[i]=item?{...item}:undefined;}};
 const messages=[],player={id:'p',selectedSlotIndex:0,sendMessage(text){messages.push(text);},getComponent(){return {container:inventory};}};
 const forms=[],guardColorProperties=new Map();
 const isColorProperty=key=>key==='jagsby_frontier:diplomacy_colors'||key.startsWith('jagsby_frontier:player_color:');
 class Form{constructor(){this.buttons=[];this.icons=[];forms.push(this);}title(text){this.heading=text;return this;}body(text){this.text=text;return this;}textField(){return this;}submitButton(){return this;}button(text,icon){this.buttons.push(text);this.icons.push(icon);return this;}show(){return Promise.resolve(respond(this));}}
 globalThis.__researchRuntime={world:{getDefaultSpawnLocation(){return options.spawnLocation?.()??{x:0,y:64,z:0};},getAbsoluteTime(){return options.gameTick?.()??0;},getDimension(){return {getBiome:loc=>({id:options.biomeAt?options.biomeAt(loc):'minecraft:forest'}),getEntities(query){options.onCensus?.(query);return options.censusEntities||[];}};},getDynamicProperty(key){return key==='jagsby_frontier:surveyed_pois'?JSON.stringify(options.surveyedPois??[]):isColorProperty(key)?guardColorProperties.get(key):stored;},setDynamicProperty(k,value){if(isColorProperty(k)){guardColorProperties.set(k,value);return;}write++;if(write===failWrite)throw Error('interrupted world write');stored=value;},afterEvents:Object.fromEntries(['playerPlaceBlock','playerBreakBlock'].map(x=>[x,{subscribe(){}}])),beforeEvents:{playerInteractWithBlock:{subscribe(){}}}},system:{beforeEvents:{startup:{subscribe(){}}},runInterval(){},run(){},runTimeout(fn,delay){return options.onTimeout?.(fn,delay)??1;},clearRun(handle){options.onClear?.(handle);}},Form};
 let source=await readFile(new URL('../packs/behavior/scripts/main.js',import.meta.url),'utf8');
 source=source.replace('import { world, system, ItemStack, BlockVolume, BlockTypes } from "@minecraft/server";','const {world,system}=globalThis.__researchRuntime;const {BlockVolume,BlockTypes}=globalThis.__researchRuntime;class ItemStack {constructor(typeId,amount){this.typeId=typeId;this.amount=amount;}}').replace('import { ActionFormData, ModalFormData } from "@minecraft/server-ui";','const {Form:ActionFormData,Form:ModalFormData}=globalThis.__researchRuntime;').replace(/from "(\.\/[^\"]+)"/g,(_,path)=>`from ${JSON.stringify(new URL('../packs/behavior/scripts/'+path.slice(2),import.meta.url).href)}`);
 source+='\nexport {cardContribution,contributeResearchCard,recoverResearch,state,open,globalResearchText,roadNetworkOverview,restoreLegacyControls,openSettlementMap,openProduction,selectBiome,applyProductionSelection,productionSelection,clearSecondary,collect,establishDirectoryRoad,surveySettlement,travelRoad,roadMenu,changeTradeRoute,buildRoad,accounted};\n//'+Math.random();
 const api=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
 return {api,player,slots,forms,messages,received,read:()=>JSON.parse(stored),update(fn){const s=JSON.parse(stored);fn(s);stored=JSON.stringify(s);},failWorld(n){failWrite=write+n;},failInventory(i){failSlot=i;}};
}
function choice(h,key,vid='none',player=h.player){const s=h.read();return h.api.cardContribution(player,s,s.villages[vid],key);}
function click(h,key,vid='none',shown=choice(h,key,vid),player=h.player){h.api.contributeResearchCard(player,vid,key,shown);}
test('Opening the Charter reads each inventory slot once for its research cards',async()=>{
 const h=await runtime(),getComponent=h.player.getComponent;
 const reads=[];
 h.player.getComponent=()=>{
  const {container}=getComponent();
  return {container:{size:container.size,getItem(i){reads.push(i);return container.getItem(i);}}};
 };
 h.api.open(h.player,'none');
 assert.deepEqual(reads,[0,1,2]);
});
test('A global card click is clipped, journaled and cannot be credited again on recovery',async()=>{
 const s=fresh();s.researchProgress.innovation=190;const h=await runtime(s);click(h,'innovation');
 assert.equal(h.read().global.innovation,2);assert.equal(h.slots[0].amount,62);
 h.api.recoverResearch(h.player);assert.equal(h.read().global.innovation,2);assert.equal(h.slots[0].amount,62);
 assert.ok(h.forms.every(f=>f.heading==='JF_CHARTER|Dashboard'));
});
test('Interrupted global final save recovers once without duplicate charge',async()=>{
 const h=await runtime();h.failWorld(3);click(h,'innovation');
 assert.ok(h.read().pendingResearch);assert.ok(h.slots.every(x=>!x));assert.equal(h.read().global.innovation,1);
 h.api.recoverResearch(h.player);assert.equal(h.read().global.innovation,2);assert.equal(h.read().pendingResearch,undefined);
 h.api.recoverResearch(h.player);assert.equal(h.read().global.innovation,2);
});
test('Outstanding storage and Prosperity payments survive a recipe change',async()=>{
 const s=fresh();
 s.global.capacity=1;s.researchProgress.storage=250;
 s.pendingResearch={playerId:'p',key:'storage',material:'minecraft:stone',amount:16,slots:[{slot:0,before:16,after:0}]};
 const h=await runtime(s);
 h.slots[0]=undefined;
 h.api.recoverResearch(h.player);
 assert.equal(h.read().global.storage,1);
 assert.equal(h.read().researchProgress.storage,10);
 assert.equal(h.read().pendingResearch,undefined);
 h.update(saved=>{
  saved.villages.none.biomeUnlocked=true;
  saved.pendingResearch={playerId:'p',scope:'local',vid:'none',key:'efficiency',material:'minecraft:oak_planks',
   amount:32,slots:[{slot:0,before:32,after:0}]};
 });
 h.slots[0]={typeId:'minecraft:oak_planks',amount:32};
 h.api.recoverResearch(h.player);
 h.api.recoverResearch(h.player);
 assert.equal(h.slots[0],undefined);
 assert.equal(h.read().villages.none.localResearch.progress.efficiency,32);
 assert.equal(h.read().pendingResearch,undefined);
});
test('Partly debited inventory recovers remaining slots; ambiguous inventories stop safely',async()=>{
 const h=await runtime();h.failInventory(1);click(h,'innovation');
 assert.ok(h.read().pendingResearch);assert.equal(h.slots[0],undefined);assert.equal(h.slots[1].amount,64);
 h.slots[1].amount=63;assert.throws(()=>h.api.recoverResearch(h.player),/inventory changed/);
 assert.equal(h.read().global.innovation,1);h.slots[1].amount=64;h.api.recoverResearch(h.player);assert.equal(h.read().global.innovation,2);
});
test('Journal-intent save failure leaves global inventory and research untouched',async()=>{
 const h=await runtime();h.failWorld(2);click(h,'innovation');
 assert.equal(h.read().global.innovation,1);assert.equal(h.read().pendingResearch,undefined);assert.deepEqual(h.slots.map(x=>x.amount),[64,64,64]);
});
test('Capped global cards do not debit inventory or erase partial progress',async()=>{
 const s=fresh();s.global.capacity=1;s.researchProgress.capacity=17;const h=await runtime(s);h.slots[0]={typeId:'minecraft:oak_log',amount:64};
 click(h,'capacity');assert.equal(h.read().researchProgress.capacity,17);assert.equal(h.slots[0].amount,64);
});
test('Global hover record exposes effect, next cost, progress, remaining amount, prerequisite and click action',async()=>{
 const s=fresh();const h=await runtime(s);h.api.open(h.player,'none','Research','global');
 const text=h.forms[0].buttons[10];
 for(const value of ['Lv 0','256 Logs or Nether Stems','Contributed: 0 / 256','256 remaining','Required: Settlement Charters Lv 1','Shared capacity: §b128§r §7→§r §a192§r items'])assert.ok(text.includes(value),value);
});
test('Save migration refuses a future version instead of overwriting it',()=>{
 assert.throws(()=>R.migrateResearch({researchVersion:4}),/newer/);
});
test('Opening and canceling Research shows costs in hover records without spending',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),hearth:0,name:'Test',available:[]};const h=await runtime(s);
 h.slots[0]={typeId:'minecraft:bread',amount:20};h.api.open(h.player,'a','Research','local');
 for(const value of ['Next cost: 32 Bread','32 remaining','Click to contribute','Villager healing'])assert.ok(h.forms[0].buttons[5].includes(value));
 assert.equal(h.slots[0].amount,20);assert.equal(h.read().villages.a.hearth,0);
});
test('Selecting the actual local card contributes directly and only redraws the dashboard',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),hearth:0,name:'Test',available:[]};let clicked=false;
 const h=await runtime(s,form=>{if(!clicked){clicked=true;return {canceled:false,selection:15};}return {canceled:true};});
 h.slots[0]={typeId:'minecraft:bread',amount:20};h.api.open(h.player,'a','Research','local');await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.slots[0],undefined);assert.equal(h.read().villages.a.localResearch.progress.hearth,20);
 assert.equal(h.forms.length,2);assert.ok(h.forms.every(f=>f.heading==='JF_CHARTER|Dashboard'));
 assert.ok(h.forms[1].buttons[5].includes('Contributed: 20 / 32'));
});
test('A stale local card never spends for a different level',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),hearth:0,name:'Test',available:[]};const h=await runtime(s);
 h.slots[0]={typeId:'minecraft:bread',amount:64};const shown=choice(h,'hearth','a');h.update(s=>s.villages.a.hearth=1);
 click(h,'hearth','a',shown);assert.equal(h.slots[0].amount,64);assert.equal(h.read().villages.a.hearth,1);
 assert.ok(h.forms[0].buttons[5].includes('Next cost: 64 Bread'));
});
test('Two players accumulate local progress; stale cards cannot double-debit',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),hearth:0,name:'Test',available:[]};const h=await runtime(s);h.slots[0]={typeId:'minecraft:bread',amount:20};
 let bread={typeId:'minecraft:bread',amount:50};
 const other={id:'other',sendMessage(){},getComponent(){return {container:{size:1,getItem(){return bread?{...bread}:undefined;},setItem(slot,item){bread=item?{...item}:undefined;}}};}};
 const stale=choice(h,'hearth','a',other);click(h,'hearth','a');assert.equal(h.read().villages.a.localResearch.progress.hearth,20);
 click(h,'hearth','a',stale,other);assert.equal(bread.amount,50);
 const refreshed=choice(h,'hearth','a',other);click(h,'hearth','a',refreshed,other);
 assert.equal(bread.amount,38);assert.equal(h.read().villages.a.hearth,1);
 click(h,'hearth','a',refreshed,other);assert.equal(bread.amount,38);
});
test('Local journal recovers a failed final save without charging or crediting twice',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),hearth:0,name:'Test',available:[]};const h=await runtime(s);h.slots[0]={typeId:'minecraft:bread',amount:32};h.failWorld(3);
 click(h,'hearth','a');assert.equal(h.read().pendingResearch.scope,'local');assert.equal(h.slots[0],undefined);assert.equal(h.read().villages.a.hearth,0);
 h.api.recoverResearch(h.player);assert.equal(h.read().villages.a.hearth,1);assert.equal(h.read().pendingResearch,undefined);
 h.api.recoverResearch(h.player);assert.equal(h.read().villages.a.hearth,1);
});
test('Local journal recovers interrupted multi-slot payments',async()=>{
 const s=fresh(Date.now());s.global.innovation=2;s.villages.a={...village(),hearth:1,name:'Test',available:[]};const h=await runtime(s);
 h.slots[0]={typeId:'minecraft:bread',amount:32};h.slots[1]={typeId:'minecraft:bread',amount:32,nameTag:'Contribution'};h.failInventory(1);
 click(h,'hearth','a');assert.equal(h.slots[0],undefined);assert.equal(h.slots[1].amount,32);assert.equal(h.read().villages.a.hearth,1);
 h.api.recoverResearch(h.player);assert.equal(h.read().villages.a.hearth,2);assert.equal(h.slots[1],undefined);
});
test('Hearthstone price cut preserves paid bread and recovers an outstanding old-price payment',async()=>{
 const s=fresh();s.global.innovation=2;
 s.villages.a={...village(),id:'a',hearth:0,localResearch:{version:1,progress:{hearth:40},revision:3}};
 s.pendingResearch={playerId:'p',scope:'local',vid:'a',key:'hearth',level:0,revision:3,recipeVersion:1,
  material:'minecraft:bread',amount:24,slots:[{slot:0,before:24,after:0}]};
 const h=await runtime(s);
 assert.equal(h.read().villages.a.hearth,0);
 h.slots[0]=undefined;
 h.api.recoverResearch(h.player);
 h.api.recoverResearch(h.player);
 assert.equal(h.read().villages.a.hearth,1);
 assert.equal(h.read().villages.a.localResearch.progress.hearth,32);
 assert.equal(h.read().pendingResearch,undefined);
});
test('Local journal intent-save failure leaves items and progress untouched',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),hearth:0,name:'Test',available:[]};const h=await runtime(s);h.slots[0]={typeId:'minecraft:bread',amount:20};h.failWorld(2);
 click(h,'hearth','a');assert.equal(h.slots[0].amount,20);assert.equal(h.read().pendingResearch,undefined);assert.equal(h.read().villages.a.localResearch.progress.hearth,0);
});
test('Capped local cards preserve saved progress and inventory until Stewardship rises',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),sanctuary:1,name:'Test',available:[],localResearch:{version:1,progress:{sanctuary:125},revision:0}};
 const h=await runtime(s);h.slots[0]={typeId:'minecraft:wheat',amount:64};click(h,'sanctuary','a');
 assert.ok(h.forms[0].buttons[55].includes('Contributed: 125 / 256'));assert.ok(h.forms[0].buttons[55].includes('Stewardship Lv 2'));assert.ok(h.forms[0].buttons[55].includes('§cRequired: Stewardship Lv 2§r'));assert.equal(h.forms[0].buttons[55].includes('Click to contribute'),false);assert.equal(h.forms[0].buttons[55].includes('Status: Requires'),false);
 assert.equal(h.slots[0].amount,64);assert.equal(h.read().villages.a.localResearch.progress.sanctuary,125);
 h.update(s=>s.global.innovation=2);click(h,'sanctuary','a');assert.equal(h.slots[0],undefined);assert.equal(h.read().villages.a.localResearch.progress.sanctuary,189);
 h.slots[0]={typeId:'minecraft:beetroot',amount:64};click(h,'sanctuary','a');
 assert.equal(h.read().villages.a.localResearch.progress.sanctuary,253);
 h.slots[0]={typeId:'minecraft:glow_berries',amount:64};click(h,'sanctuary','a');
 assert.equal(h.slots[0].amount,61);assert.equal(h.read().villages.a.sanctuary,2);
});
test('Sanctuary recovers bamboo already debited under the old recipe',async()=>{
 const s=fresh(Date.now());
 s.villages.a={...village(),hearth:1,sanctuary:0,localResearch:{version:1,progress:{sanctuary:240},revision:4}};
 s.pendingResearch={playerId:'p',scope:'local',vid:'a',key:'sanctuary',recipeVersion:2,
  level:0,revision:4,material:'minecraft:bamboo',amount:10,slots:[{slot:0,before:10,after:0}]};
 const h=await runtime(s);
 h.slots[0]=undefined;
 h.api.recoverResearch(h.player);
 h.api.recoverResearch(h.player);
 assert.equal(h.read().pendingResearch,undefined);
 assert.equal(h.read().villages.a.localResearch.progress.sanctuary,250);
 h.slots[0]={typeId:'minecraft:sweet_berries',amount:8};
 click(h,'sanctuary','a');
 assert.equal(h.slots[0].amount,2);
 assert.equal(h.read().villages.a.sanctuary,1);
});
test('Held eligible material is preferred, a single material type is spent, and no click exceeds its hover quote',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),hearth:1,sanctuary:0,name:'Test',available:[]};const h=await runtime(s);
 h.slots[0]={typeId:'minecraft:wheat',amount:100};h.slots[1]={typeId:'minecraft:cocoa_beans',amount:20};h.player.selectedSlotIndex=1;
 const shown=choice(h,'sanctuary','a');assert.equal(shown.material,'minecraft:cocoa_beans');assert.equal(shown.amount,20);
 h.slots[1].amount=64;click(h,'sanctuary','a',shown);assert.equal(h.slots[1].amount,44);assert.equal(h.slots[0].amount,100);assert.equal(h.read().villages.a.localResearch.progress.sanctuary,20);
 h.player.selectedSlotIndex=2;assert.equal(choice(h,'sanctuary','a').material,'minecraft:wheat');
});
test('Changing the selected eligible material invalidates the old hover quote without a payment',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),name:'Test',available:[]};const h=await runtime(s);
 h.slots[0]={typeId:'minecraft:wheat',amount:10};h.slots[1]={typeId:'minecraft:cocoa_beans',amount:10};
 const shown=choice(h,'sanctuary','a');h.player.selectedSlotIndex=1;click(h,'sanctuary','a',shown);
 assert.equal(h.slots[0].amount,10);assert.equal(h.slots[1].amount,10);assert.equal(h.read().villages.a.localResearch.progress.sanctuary,0);
});

test('All ten research hover records describe effects, next cost, progress, prerequisites and contribution action',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),hearth:0,name:'Test',available:[]};
 const h=await runtime(s);h.api.open(h.player,'a','Research','global');const records=h.forms[0].buttons;
 for(const index of [4,5,6,7,8,9,10,55,56,61]){
  const text=records[index];
  for(const label of ['Next cost:','Contributed:','remaining'])assert.ok(text.includes(label),`${index}: ${label}`);
  assert.equal(text.includes('Status:'),false);
  assert.doesNotMatch(text,/\(Stewardship ceiling\)/);
  assert.equal(text.includes('Click to contribute'),!text.includes('Required:'));
  assert.equal(text.includes('Carry the required material'),false);
  assert.equal(text.includes('Select for materials'),false);
 }
 assert.ok(records[5].includes('Villager healing: §b0§r §7→§r §a2§r'));
 assert.ok(records[55].includes('3 min after leaving'));
 assert.ok(records[9].includes('every other local and global tech'));
 assert.equal(records[9].includes('Required:'),false);
 assert.ok(records[61].includes('Bonus resources do not earn Development'));
});
test('Road Networks returns all connections for scrolling and distinguishes construction from travel',async()=>{
 const h=await runtime();const s=h.read(),v=s.villages.none;v.roads=3;
 for(let i=0;i<5;i++){
  s.villages['t'+i]={...v,id:'t'+i,name:'Town '+i};
  s.roads['r'+i]={from:v.id,to:'t'+i,level:1,distance:100};
 }
 s.roads.r2.level=2;s.roads.r3.level=3;
 s.roads.r0.targetLevel=2;s.roads.r0.startedTick=0;s.roads.r0.durationTicks=100;
 const first=h.api.roadNetworkOverview(s,v,0),last=h.api.roadNetworkOverview(s,v,99);
 assert.ok(first.summary.includes('0 sending, 1 building'));assert.equal(first.summary.includes('page'),false);
 assert.ok(first.details.includes('Upgrading'));assert.ok(first.details.includes('corndogs'));
 assert.ok(first.details.includes('Town 4'));assert.deepEqual(first.rows,last.rows);
 assert.deepEqual(first.rows.map(row=>row.texture),['trail','trail','road','highway','trail'].map(tier=>'textures/ui/frontier/road_icons/'+tier));
 assert.equal(last.rows.length,5);
 assert.equal(h.api.roadNetworkOverview({...s,roads:{}},v).rows.length,0);
});
test('Road rows show destination identity, current food cost and only completed road artwork',async()=>{
 const h=await runtime(),s=h.read(),v=s.villages.none;v.roads=3;
 const target={...v,id:'target',name:'Varnesk',owner:{id:'owner',name:'Jagsby'},census:{realmPowerTenths:20}};
 s.villages.target=target;
 const road={from:v.id,to:target.id,level:0,targetLevel:1,distance:1551,startedTick:0,durationTicks:100};
 s.roads={route:road};
 let row=h.api.roadNetworkOverview(s,v).rows[0];
 assert.equal(row.name,'Varnesk');assert.equal(row.owner,'Jagsby');assert.equal(row.distance,'1551 blocks');
 assert.equal(row.villageTexture,'textures/ui/frontier/settlement_icons/hamlet');
 assert.equal(row.status,'Building Trail');assert.equal(row.nextTexture,'textures/ui/frontier/road_icons/trail');assert.equal(row.time,'> 0.01 days');assert.equal(row.cost,'Unavailable');assert.equal(row.texture,undefined);
 assert.match(row.text,/No road built yet/);
 road.level=1;road.targetLevel=2;
 row=h.api.roadNetworkOverview(s,v).rows[0];
 assert.equal(row.status,'Upgrading Road');assert.equal(row.nextTexture,'textures/ui/frontier/road_icons/road');
 assert.equal(row.texture,'textures/ui/frontier/road_icons/trail');
 assert.equal(row.cost,E.corndogCost(E.foodCost(road,v)));assert.equal(row.canTravel,true);
 delete road.targetLevel;road.level=3;
 row=h.api.roadNetworkOverview(s,v).rows[0];
 assert.equal(row.status,'Highway');assert.equal(row.texture,'textures/ui/frontier/road_icons/highway');
 assert.equal(row.cost,E.corndogCost(E.foodCost(road,v)));
});
test('Removing the map restores only previously saved movement controls once',async()=>{
 const h=await runtime();let raw=JSON.stringify({4:true,6:false});const restored=[],titles=[];
 const player={getDynamicProperty:()=>raw,setDynamicProperty:(key,value)=>raw=value,inputPermissions:{setPermissionCategory:(key,value)=>restored.push([key,value])},onScreenDisplay:{setTitle:value=>titles.push(value)}};
 h.api.restoreLegacyControls(player);assert.deepEqual(restored,[[4,true],[6,false]]);assert.equal(raw,undefined);assert.deepEqual(titles,['']);
 h.api.restoreLegacyControls(player);assert.equal(restored.length,2);
});

test('Selecting a verified biome applies immediately without a confirmation form',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),name:'Test',biomeUnlocked:true,available:['minecraft:forest'],biomeSamples:{'minecraft:forest':{x:32,y:64,z:0}}};let clicked=false,reads=0;
 const h=await runtime(s,form=>{if(!clicked){clicked=true;return {canceled:false,selection:CHARTER_LAYOUT.actions.prospectSelect1};}return {canceled:true};},{biomeAt:()=>{reads++;return 'minecraft:forest';}});
 h.api.openProduction(h.player,'a','biomes');await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.read().villages.a.secondary,'minecraft:forest');assert.equal(reads,1);
 assert.equal(h.forms.length,2);assert.ok(h.forms.every(form=>form.heading==='JF_CHARTER|Dashboard'));
 assert.ok(h.forms[1].text.includes('[JF:production:biomes]'));
 assert.equal(h.forms[1].icons[CHARTER_LAYOUT.data.overviewProduction0],'textures/ui/frontier/production/wheat');
 assert.equal(h.forms[1].icons[CHARTER_LAYOUT.data.overviewProduction1],'textures/ui/frontier/production/oak_log');
 assert.equal(h.forms[1].buttons[CHARTER_LAYOUT.data.overviewProduction0],'+ 1.750/hr');
 assert.equal(h.forms[1].buttons[CHARTER_LAYOUT.data.overviewProduction1],'+ 0.750/hr');
 h.api.clearSecondary(h.player,'a');assert.equal(h.read().villages.a.secondary,null);
});

test('The Charter transports Prospecting previews and the Waystone owns the Realm rows',async()=>{
 const s=fresh(Date.now());
 s.villages.a={...village(),id:'a',name:'Dornwick',owner:{id:'p',name:'Jagsby'},biomeUnlocked:false,
  available:['minecraft:forest'],biomeSamples:{'minecraft:forest':{x:32,y:64,z:0}}};
 const h=await runtime(s);h.api.open(h.player,'a');
 const form=h.forms[0],layout=CHARTER_LAYOUT;
 assert.ok(form.text.includes('[JF:tab:overview]'));
 assert.equal(form.buttons.length,layout.recordCount);
 assert.doesNotMatch(form.text,/\[JF:row:/);
 h.api.open(h.player,'a','Realm');
 const waystone=h.forms[1];
 assert.equal(waystone.heading,'JF_CHARTER|Waystone');
 for(const scope of ['mine','all']){
  const [row]=realmRows(waystone,scope);
  assert.deepEqual(row.fields.slice(0,2),['Dornwick','Jagsby']);
  assert.ok(row.icon.startsWith('textures/ui/frontier/settlement_icons/'));
 }
 assert.ok(form.text.includes('[JF:prospectLocked]'));
 for(const slot of [0,1]){
  assert.ok(form.text.includes(`[JF:prospect:${slot}]`));
  assert.ok(form.buttons[layout.data['prospectInfo'+slot]].length>0);
  assert.ok(!form.buttons[layout.data['prospectInfo'+slot]].includes('[JF:data:'));
  assert.ok(form.icons[layout.data['prospectInfo'+slot]].startsWith('textures/ui/frontier/production/'));
  assert.equal(form.buttons[layout.actions['prospectSelect'+slot]],`[JF:disabled:prospectSelect${slot}]`);
 }
 assert.equal(h.forms.length,2);assert.equal(h.read().villages.a.biomeUnlocked,false);
});
test('Unverified/out-of-range biome controls are disabled and selecting unloaded samples never changes the second biome',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),name:'Test',biomeUnlocked:true,available:['minecraft:forest'],biomeSamples:{'minecraft:forest':{x:300,y:64,z:0}}};
 const h=await runtime(s,()=>({canceled:true}),{biomeAt:()=>{throw Error('unloaded');}});
 h.api.openProduction(h.player,'a','biomes');assert.equal(h.forms[0].buttons[CHARTER_LAYOUT.actions.prospectSelect1],'[JF:disabled:prospectSelect1]');
 await h.api.selectBiome(h.player,'a','minecraft:forest');assert.equal(h.read().villages.a.secondary,undefined);
 h.update(s=>s.villages.a.biomeSamples['minecraft:forest'].x=32);
 await assert.throws(()=>h.api.applyProductionSelection(h.player,'a','minecraft:forest','diversify',0),/unloaded/);assert.equal(h.read().villages.a.secondary,undefined);
});
test('The non-scrolling stockpile Collect all action transfers whole items and preserves fractions',async()=>{
 const s=fresh(Date.now());s.stock={'minecraft:wheat':2.75,'minecraft:stone':3.125};
 const h=await runtime(s);h.api.collect(h.player,'none');
 assert.equal(h.received.reduce((sum,item)=>sum+item.amount,0),5);
 assert.equal(h.read().stock['minecraft:wheat'],0.75);assert.equal(h.read().stock['minecraft:stone'],0.125);
 assert.ok(h.forms.at(-1).text.includes('[JF:production:summary]'));
});
test('Native Specialization applies immediately without any biome world reads',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),biomeUnlocked:true,available:[]};
 const h=await runtime(s,()=>({canceled:true}),{biomeAt:()=>{throw Error('Must not survey for specialization');}});
 await h.api.selectBiome(h.player,'a','minecraft:plains',{},'specialize');
 const v=h.read().villages.a;assert.equal(v.productionMode,'specialize');assert.equal(v.secondary,null);
 assert.equal(E.resourceRates(v).length,1);close(E.resourceRates(v)[0].rate,3.5);
 assert.equal(h.forms.length,1);assert.equal(h.forms[0].heading,'JF_CHARTER|Dashboard');
});
test('Closing the returned list does not undo an immediate selection',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),biomeUnlocked:true};
 const h=await runtime(s);await h.api.selectBiome(h.player,'a','minecraft:plains',{},'specialize');
 assert.equal(h.read().villages.a.productionMode,'specialize');assert.equal(h.read().villages.a.secondary,null);
});
test('Immediate selection rejects stale revisions and changed or unloaded world samples',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),biomeUnlocked:true,available:['minecraft:forest'],biomeSamples:{'minecraft:forest':{x:32,y:70,z:0}}};
 const h=await runtime(s,()=>({canceled:true}),{biomeAt:()=> 'minecraft:river'});
 assert.throws(()=>h.api.applyProductionSelection(h.player,'a','minecraft:forest','diversify',0),/must be loaded/);
 h.update(s=>s.villages.a.productionSelectionRevision=1);
 assert.throws(()=>h.api.applyProductionSelection(h.player,'a','minecraft:plains','specialize',0),/changed/);
 assert.equal(h.read().villages.a.productionMode,'unassigned');
});
test('Selecting a secondary allocation cannot bypass research, eligibility, different-biome or 256-block checks',async()=>{
 const h=await runtime(),v={...village(),biomeUnlocked:true,available:['minecraft:forest','minecraft:plains'],biomeSamples:{'minecraft:forest':{x:256,y:70,z:0},'minecraft:plains':{x:1,y:70,z:0}}};
 assert.equal(h.api.productionSelection(v,'minecraft:forest','diversify').secondary,'minecraft:forest');
 for(const candidate of [{...v,biomeUnlocked:false},{...v,dimension:'minecraft:nether'},{...v,biomeSamples:{'minecraft:forest':{x:257,z:0}}}])assert.throws(()=>h.api.productionSelection(candidate,'minecraft:forest','diversify'));
 for(const id of ['minecraft:plains','minecraft:lush_caves'])assert.throws(()=>h.api.productionSelection(v,id,'diversify'));
});
test('Production sends item images, aligned bonus percentages and whole stock counts on one page',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),biome:'minecraft:river',biomeUnlocked:true,productionMode:'specialize'};
 for(const id of ['bamboo','coal','iron_ingot','potato','sand','stone','wheat'])s.stock['minecraft:'+id]=10.25;
 const h=await runtime(s);h.api.openProduction(h.player,'a');
 assert.equal(h.forms[0].icons[96],'textures/ui/frontier/production/wheat');
 assert.equal(h.forms[0].icons[97],undefined);
 assert.ok(h.forms[0].buttons[96].includes('Wheat\n+ 3.850/hour'));
 for(const [i,value]of ['+ 0','+ 0','+ 0','+ 10'].entries())assert.equal(h.forms[0].buttons[CHARTER_LAYOUT.data.productionModifier0+i],value);
 assert.equal(h.forms[0].buttons[CHARTER_LAYOUT.data.productionModifierName3],'River');assert.equal(h.forms[0].buttons[CHARTER_LAYOUT.data.productionModifierTotal],'+ 10');
 assert.equal(h.forms.length,1);assert.ok(h.forms[0].text.includes('[JF:production:summary]'));
 const {STOCK_ITEMS}=await import('../packs/behavior/scripts/production-display.js');
 const stocked=STOCK_ITEMS.filter(item=>s.stock[item.id]>=1);
 for(const [i,item]of stocked.entries()){
  assert.equal(h.forms[0].buttons[CHARTER_LAYOUT.data.stockCount0+i],'10');
  assert.equal(h.forms[0].icons[CHARTER_LAYOUT.data.stockCount0+i],item.texture);
  assert.ok(h.forms[0].text.includes(`[JF:stock:${i}]`));
 }
 assert.equal(h.forms[0].buttons[CHARTER_LAYOUT.data.stockCount0+stocked.length],'');
 assert.equal(h.forms[0].text.includes(`[JF:stock:${stocked.length}]`),false);

});
test('Directory road button starts one Trail and returns to the same settlement list',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),name:'Alpha',owner:{id:'p',name:'Builder'},roads:1};
 s.villages.b={...village(100),id:'b',name:'Beta',owner:{id:'p',name:'Builder'},developmentValue:250,census:{realmPowerTenths:null,minimumPowerTenths:20}};
 let clicked=false;const h=await runtime(s,form=>{if(!clicked){clicked=true;return {canceled:false,selection:realmRows(form,"mine")[1].index};}return {canceled:true};});
 h.player.dimension={id:'minecraft:overworld'};h.player.location={x:0,y:64,z:0};
 h.api.open(h.player,'a','Realm','global',0,'mine');await new Promise(resolve=>setImmediate(resolve));
 const row=realmRows(h.forms[0],'mine')[1];
 assert.deepEqual(row.fields.slice(0,5),['Beta','Builder','100, 64, 0','100 blocks','2']);
 assert.equal(row.action,true);
 assert.equal(row.icon,'textures/ui/frontier/settlement_icons/hamlet');
 const roads=Object.values(h.read().roads);assert.equal(roads.length,1);assert.equal(roads[0].from,'a');assert.equal(roads[0].to,'b');assert.equal(roads[0].targetLevel,1);
 assert.equal(h.forms.length,2);assert.ok(h.forms[1].text.includes('[JF:realm:mine]'));
 const refreshed=realmRows(h.forms[1],'mine')[1];
 assert.equal(refreshed.fields[5],'Building');assert.equal(refreshed.action,false);
 h.api.establishDirectoryRoad(h.player,'a','b',0,'mine');assert.equal(Object.values(h.read().roads).length,1);
 assert.equal(Object.values(h.read().roads)[0].targetLevel,1);
});
test('Both settlement directories can send an outgoing route on an existing road',async()=>{
 for(const scope of ['mine','all']){
  const s=fresh(Date.now()),owner={id:'p',name:'Builder'};
  s.villages.a={...village(),name:'Alpha',owner,roads:1,developmentValue:387.5};
  s.villages.b={...village(100),id:'b',name:'Beta',owner};
  s.villages.c={...village(200),id:'c',name:'City',owner};
  s.roads.old={from:'a',to:'b',level:1,distance:100};
  s.roads.savedKey={from:'c',to:'a',level:1,distance:200};
  s.tradeRouteVersion=1;s.tradeRoutes={a:'old',c:'savedKey'};
  let clicked=false;
  const h=await runtime(s,form=>{
   if(!clicked&&form.text.includes('[JF:realm:'+scope+']')){
    clicked=true;return {canceled:false,selection:realmRows(form,scope)[2].index};
   }
   return {canceled:true};
  });
  h.player.dimension={id:'minecraft:overworld'};h.player.location={x:0,y:64,z:0};
  h.api.open(h.player,'a','Overview');
  assert.equal(h.forms[0].buttons[CHARTER_LAYOUT.data.developmentActual],'3.875');
  h.api.open(h.player,'a','Realm','global',0,scope);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(realmRows(h.forms[1],scope)[2].fields[6],'Send Route');
  assert.deepEqual(h.read().tradeRoutes,{a:'savedKey',c:'savedKey'});
  assert.deepEqual(Object.keys(h.read().roads),['old','savedKey']);
  assert.ok(h.forms[2].text.includes('[JF:realm:'+scope+']'));
  assert.equal(realmRows(h.forms[2],scope)[2].fields[5],'Sending');
  assert.equal(realmRows(h.forms[2],scope)[2].fields[6],'');
  h.update(saved=>saved.villages.a.developmentValue=399.99);
  h.api.open(h.player,'a','Overview');
  assert.equal(h.forms[3].buttons[CHARTER_LAYOUT.data.developmentValue],'Development 3');
  assert.equal(h.forms[3].buttons[CHARTER_LAYOUT.data.developmentActual],'3.999');
 }
});
test('Directory road creation cannot bypass research, dimension or source-location checks',async()=>{
 for(const scenario of ['research','dimension','distance']){
  const s=fresh(Date.now());s.villages.a={...village(),name:'Alpha',roads:scenario==='research'?0:1};s.villages.b={...village(100),id:'b',name:'Beta',dimension:scenario==='dimension'?'minecraft:nether':'minecraft:overworld'};
  const h=await runtime(s);h.player.dimension={id:'minecraft:overworld'};h.player.location={x:scenario==='distance'?1000:0,y:64,z:0};
  h.api.establishDirectoryRoad(h.player,'a','b',0,'all');assert.equal(Object.keys(h.read().roads).length,0);
 }
});
test('Simultaneous Survey requests share one villager census and biome scan',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),name:'Alpha'};let census=0,biomes=0;
 const h=await runtime(s,()=>({canceled:true}),{censusEntities:[{id:'v',typeId:'minecraft:villager_v2',getComponent:()=>({value:0})}],onCensus(){census++;},biomeAt(){biomes++;return 'minecraft:forest';}});
 await Promise.all([h.api.surveySettlement(h.player,'a',{page:'Production',productionScope:'biomes'}),h.api.surveySettlement({...h.player,id:'other'},'a',{page:'Production',productionScope:'biomes'})]);
 assert.equal(census,1);assert.equal(biomes,197);assert.equal(h.read().villages.a.productionPower,0.2);
 assert.ok(h.read().villages.a.available.includes('minecraft:forest'));
 assert.equal(h.forms.length,2);assert.ok(h.forms.every(form=>form.text.includes('[JF:production:biomes]')));
});

test('Scrollable Realm collections include every settlement and road beyond the former page sizes',async()=>{
 const s=fresh(Date.now());
 for(let i=0;i<40;i++){
  const id='v'+String(i).padStart(2,'0');
  s.villages[id]={...village(i*100),id,name:'Village '+i,owner:{id:'p',name:'Builder'},roads:1};
  if(i)s.roads['r'+i]={id:'r'+i,from:'v00',to:id,level:1,distance:i*100};
 }
 const h=await runtime(s);
 h.update(state=>{delete state.villages.none;});
 h.api.open(h.player,'v00','Realm','global',0,'roads');
 const form=h.forms[0],layout=CHARTER_LAYOUT.realmRows;
 assert.equal(realmRows(form,'mine').length,40);
 assert.equal(realmRows(form,'all').length,40);
 assert.equal(realmRows(form,'roads').length,39);
 assert.equal(realmRows(form,'roads').at(-1).fields[0],'Village 39');
 assert.equal(form.buttons.length,layout.base+119);
 for(const key of ['minePrev','mineNext','allPrev','allNext','roadsPrev','roadsNext'])assert.equal(CHARTER_LAYOUT.actions[key],undefined);
 assert.equal(form.buttons.some(text=>text.startsWith('Page ')),false);
});

test('Road construction time uses 24000 ticks per Minecraft day and rounds positive remainders up',async()=>{
 let tick=12000;
 const h=await runtime(undefined,undefined,{gameTick:()=>tick}),s=h.read(),v=s.villages.none;
 s.villages.target={...v,id:'target',name:'Next Village'};
 s.roads={r:{from:v.id,to:'target',level:1,targetLevel:2,distance:100,startedTick:0,durationTicks:60000,finishTick:60000}};
 let row=h.api.roadNetworkOverview(s,v).rows[0];
 assert.equal(row.remainingDays,2);assert.equal(row.time,'> 2 days');
 assert.equal(row.texture,'textures/ui/frontier/road_icons/trail');assert.equal(row.nextTexture,'textures/ui/frontier/road_icons/road');
 tick=48000;row=h.api.roadNetworkOverview(s,v).rows[0];assert.equal(row.time,'> 0.5 days');
 tick=59999;row=h.api.roadNetworkOverview(s,v).rows[0];assert.equal(row.time,'> 0.01 days');
 tick=60001;row=h.api.roadNetworkOverview(s,v).rows[0];assert.equal(row.remainingDays,0);
 s.roads.r.level=2;delete s.roads.r.targetLevel;
 row=h.api.roadNetworkOverview(s,v).rows[0];assert.equal(row.time,'');assert.equal(row.nextTexture,undefined);
 assert.equal(row.texture,'textures/ui/frontier/road_icons/road');assert.equal(row.nextTexture,undefined);
});

test('Compact road records show the upgrade icon and days, with a direct Travel action',async()=>{
 const s=fresh(Date.now());
 s.villages.a={...village(),name:'Alpha',roads:1};
 s.villages.b={...village(100),id:'b',name:'Beta',owner:{id:'p',name:'Builder'}};
 s.roads.r={from:'a',to:'b',level:1,targetLevel:2,distance:100,startedTick:0,durationTicks:60000,finishTick:60000};
 const h=await runtime(s,undefined,{gameTick:()=>12000});h.api.open(h.player,'a','Realm');
 const [row]=realmRows(h.forms[0],'roads');
 assert.deepEqual(row.fields.slice(0,3),['Beta','Builder','100 blocks']);
 assert.equal(row.fields[5],'> 5.5 days');
 assert.equal(row.roadTier,'road');
 assert.ok(row.action);
});

test('The Waystone road icons are inert and the header opens road management',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),name:'Alpha',roads:1};
 s.villages.b={...village(100),id:'b',name:'Beta'};
 s.roads.r={from:'a',to:'b',level:1,distance:100};
 const selections=[realmLayout.base-1,realmLayout.manageRoads];
 const h=await runtime(s,()=>selections.length?{selection:selections.shift()}:{canceled:true});
 h.api.open(h.player,'a','Realm');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.forms.length,1,'A road-tier icon cannot open a form');
 assert.match(h.forms[0].text,/\[JF:manageRoads\]/);
 h.api.open(h.player,'a','Realm');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.forms[2].heading,'JF_CHARTER|Roads');
 assert.ok(h.forms[2].buttons.includes('Upgrade Trail to Beta'));
 assert.match(h.forms[3].text,/^\[JF:realm:roads\]/);
});

test('Realm layout overflow is reported rather than silently discarding settlements',async()=>{
 const h=await runtime();h.update(s=>{
  s.villages=Object.fromEntries(Array.from({length:CHARTER_LAYOUT.realmRows.limit+1},(_,i)=>['v'+i,{...village(i*100),id:'v'+i,name:'Village '+i}]));
 });
 h.api.open(h.player,'v0','Realm');
 assert.equal(h.forms.length,0);assert.ok(h.messages.some(message=>message.includes('128-row layout')));
 assert.equal(Object.keys(h.read().villages).length,129);
});

test('Per-row Travel uses the completed road while upgrades remain pending',async()=>{
 for(const upgrading of [false,true]){
  const s=fresh(Date.now());s.villages.a={...village(),name:'Alpha',roads:2};
  s.villages.b={...village(100),id:'b',name:'Beta'};
  s.roads.savedKey={from:'a',to:'b',level:1,distance:100,...(upgrading?{targetLevel:2,startedTick:0,durationTicks:60000,finishTick:60000}:{})};
  const h=await runtime(s,form=>({canceled:false,selection:realmRows(form,'roads')[0].index}));
  h.slots[0]={typeId:'minecraft:bread',amount:64};
  h.player.dimension={id:'minecraft:overworld'};h.player.location={x:0,y:64,z:0};
  const arrivals=[];h.player.teleport=location=>arrivals.push(location);
  h.api.open(h.player,'a','Realm');await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(arrivals,[{x:100.5,y:65,z:0.5}]);assert.ok(h.slots[0].amount<64);
  assert.ok(h.messages.includes('Arrived at Beta.'));assert.equal(h.forms.length,1,'Travel opens no management menu');
 }
});

test('Travel spends two pumpkin pies from the first stack and leaves later bread untouched',async()=>{
 const s=fresh(Date.now());
 s.villages.a={...village(),name:'Alpha',roads:1};
 s.villages.b={...village(500),id:'b',name:'Beta'};
 s.roads.r={from:'a',to:'b',level:1,distance:500};
 const h=await runtime(s);
 h.slots[0]={typeId:'minecraft:pumpkin_pie',amount:64};
 h.slots[1]={typeId:'minecraft:bread',amount:33};
 h.slots[2]=undefined;
 h.player.selectedSlotIndex=1;
 h.player.dimension={id:'minecraft:overworld'};
 h.player.location={x:0,y:64,z:0};
 const arrivals=[];
 h.player.teleport=position=>arrivals.push(position);
 h.api.travelRoad(h.player,'a','r');
 assert.equal(h.slots[0].amount,62);
 assert.equal(h.slots[1].amount,33);
 assert.equal(arrivals.length,1);
});

test('New roads omit Travel and insufficient food never charges or teleports',async()=>{
 for(const level of [0,1]){
  const s=fresh(Date.now());s.villages.a={...village(),name:'Alpha',roads:1};s.villages.b={...village(100),id:'b',name:'Beta'};
  s.roads.r={from:'a',to:'b',level,distance:100,...(!level?{targetLevel:1,startedTick:0,durationTicks:60000,finishTick:60000}:{})};
  const h=await runtime(s,form=>({canceled:false,selection:realmRows(form,'roads')[0].index}));
  h.player.dimension={id:'minecraft:overworld'};h.player.location={x:0,y:64,z:0};h.player.teleport=()=>assert.fail('Must not teleport');
  const before=JSON.stringify(h.slots);
  h.api.open(h.player,'a','Realm');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(JSON.stringify(h.slots),before);
  assert.equal(realmRows(h.forms[0],'roads')[0].action,Boolean(level));
  if(level)assert.ok(h.messages.some(text=>text.includes('Need')&&text.includes('corndogs')));
 }
});

test('server travel rejects unbuilt roads and an unresearched departure even when called directly',async()=>{
 for(const scenario of ['research','trail']){
  const s=fresh(Date.now());s.villages.a={...village(),roads:scenario==='research'?0:3,name:'Alpha'};
  s.villages.b={...village(1551),id:'b',roads:3,name:'Beta'};
  s.roads.r={from:'a',to:'b',level:scenario==='trail'?0:1,distance:1551,...(scenario!=='research'?{targetLevel:2,startedTick:0,finishTick:144000,durationTicks:144000,timingVersion:1}:{})};
  const h=await runtime(s);h.slots[0]={typeId:'minecraft:bread',amount:64};
  h.player.dimension={id:'minecraft:overworld'};h.player.location={x:0,y:64,z:0};h.player.teleport=()=>assert.fail('Blocked travel must not teleport');
  const before=JSON.stringify(h.slots);h.api.travelRoad(h.player,'a','r');
  assert.equal(JSON.stringify(h.slots),before);
  assert.ok(h.messages.some(text=>text.includes(scenario==='research'?'Road Networks':scenario==='upgrade'?'construction':'completed')));
 }
});

test('both ends of the same Highway quote and charge their own local research efficiency in corndogs',async()=>{
 for(const [departure,tech,price,breadUsed] of [['a',1,'16 corndogs',7],['b',3,'7 corndogs',3]]){
  const s=fresh(Date.now());s.villages.a={...village(),id:'a',name:'Alpha',roads:1};
  s.villages.b={...village(1551),id:'b',name:'Beta',roads:3};s.roads.r={from:'a',to:'b',level:3,distance:1551};
  const h=await runtime(s);h.slots[0]={typeId:'minecraft:bread',amount:10};
  h.player.dimension={id:'minecraft:overworld'};h.player.location={...s.villages[departure].location};
  const arrivals=[];h.player.teleport=location=>arrivals.push(location);
  const row=h.api.roadNetworkOverview(h.read(),s.villages[departure]).rows[0];assert.equal(row.cost,price);
  h.api.open(h.player,departure,'Realm');
  assert.equal(realmRows(h.forms[0],'roads')[0].fields[3],price);
  h.api.travelRoad(h.player,departure,'r');assert.equal(arrivals.length,1);assert.equal(h.slots[0].amount,10-breadUsed);
 }
});

test('All global cards use compact colored comparisons while preserving zone meanings and capped states',async()=>{
 const h=await runtime(),s=h.read();
 const cases=[['innovation','Upgrade limit: §bLv 1§r §7→§r §aLv 2§r'],['capacity','Settlement limit: §b2§r §7→§r §a3§r'],['storage','Shared capacity: §b128§r §7→§r §a192§r items'],['frontier','Founding limit: §bBorderlands§r §7→§r §aWildlands§r'],['colonization','Zone bonus: §bNone§r §7→§r §aBorderlands +10％§r']];
 const before=JSON.stringify(s);
 for(const [key,expected] of cases){const text=h.api.globalResearchText(s,key);assert.ok(text.includes(expected),key);assert.equal(text.includes('Current:'),false);assert.equal(text.includes('Next:'),false);assert.ok(text.includes('Next cost:'));}
 assert.equal(JSON.stringify(s),before,'Rendering must not mutate research');
 s.global.colonization=1;let text=h.api.globalResearchText(s,'colonization');
 assert.ok(text.includes('§bBorderlands +10％§r §7→§r §aWildlands +20％§r'));assert.ok(text.includes('Earlier zone bonuses remain active.'));
 for(const [key,level] of [['colonization',5],['frontier',4]]){
  s.global[key]=level;text=h.api.globalResearchText(s,key);assert.equal(text.includes('→'),false);assert.equal(text.includes('undefined'),false);assert.ok(text.includes('Blackreach'));assert.ok(text.includes('Fully upgraded'));
 }
});

test('Global cards omit met prerequisites, explain Stewardship and remove charter filler',async()=>{
 const h=await runtime(),s=h.read();
 let text=h.api.globalResearchText(s,'innovation');
 assert.ok(text.includes('every other local and global tech'));
 assert.ok(text.includes('maximum level'));assert.equal(text.includes('Required:'),false);assert.equal(text.includes('None'),false);
 text=h.api.globalResearchText(s,'capacity');assert.equal(text.includes('Required:'),false);
 assert.equal(text.includes('Founded:'),false);assert.equal(text.toLowerCase().includes('founding'),false);
 assert.ok(h.api.globalResearchText(s,'storage').includes('Required: Settlement Charters Lv 1'));
 assert.ok(h.api.globalResearchText(s,'colonization').includes('Required: Frontier Expansion Lv 1'));
 s.global.capacity=1;s.global.frontier=1;
 text=h.api.globalResearchText(s,'storage');assert.equal(text.includes('Required:'),false);
 assert.equal(h.api.globalResearchText(s,'colonization').includes('Required:'),false);
 text=h.api.globalResearchText(s,'capacity');assert.ok(text.includes('Required: Stewardship Lv 2'));
 assert.equal(text.match(/Stewardship Lv 2/g).length,1);
 s.global.innovation=2;assert.equal(h.api.globalResearchText(s,'capacity').includes('Required:'),false);
 s.global.innovation=1;s.global.capacity=0;s.global.storage=1;
 text=h.api.globalResearchText(s,'storage');assert.ok(text.includes('Required: Settlement Charters Lv 1; Stewardship Lv 2'));
 s.global.frontier=4;s.global.colonization=5;
 for(const key of ['frontier','colonization'])assert.equal(h.api.globalResearchText(s,key).includes('Required:'),false);
});

test('Stewardship limits every global tech other than itself, including Colonization and Frontier',()=>{
 for(const key of ['capacity','storage','frontier','colonization']){
  const s=fresh();s.global.innovation=2;s.global.frontier=1;s.global.capacity=1;s.global[key]=2;s.researchProgress[key]=7;
  const material=R.acceptedMaterials(s,key)[0],cost=R.nextCost(s,key),before=JSON.stringify(s);
  assert.equal(R.maxLevel(s,key),2);assert.match(R.lockReason(s,key),/Stewardship/);
  assert.equal(grant(s,key,material,cost),0);assert.equal(JSON.stringify(s),before);
  s.global.innovation=3;assert.equal(grant(s,key,material,cost),cost-7);assert.equal(s.global[key],3);
 }
 const s=fresh();s.global.innovation=10;s.global.colonization=5;s.global.frontier=4;
 assert.equal(R.maxLevel(s,'colonization'),5);assert.equal(R.maxLevel(s,'frontier'),4);
 assert.equal(grant(s,'innovation','minecraft:copper_ingot',192),192);assert.equal(s.global.innovation,11);
});

test('Research tab navigation and contributions reopen the same Local or Global subtab',async()=>{
 for(const scope of ['local','global']){
  const s=fresh(Date.now());s.global.innovation=5;s.global.frontier=1;
  const key=scope==='local'?'hearth':'colonization';
  const steps=[CHARTER_LAYOUT.actions[key]];
  const h=await runtime(s,()=>steps.length?{canceled:false,selection:steps.shift()}:{canceled:true});
  h.slots[0]={typeId:scope==='local'?'minecraft:bread':'minecraft:diamond',amount:scope==='local'?10:4};
  h.slots[1]=undefined;h.slots[2]=undefined;
  h.api.open(h.player,'none');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.forms.length,2);
  const last=h.forms.at(-1);assert.ok(last.text.startsWith('[JF:tab:research]'));assert.ok(last.text.includes('[JF:research:'+scope+']'));
  if(scope==='local')assert.equal(h.read().villages.none.localResearch.progress.hearth,10);
  else assert.equal(h.read().global.colonization,1);
 }
});

test('Production clearing, collection and Survey preserve their selected tabs and remembered Research view',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),name:'Alpha',biomeUnlocked:true,secondary:'minecraft:forest',productionMode:'diversify'};
 const steps=[CHARTER_LAYOUT.actions.clearSecondary,CHARTER_LAYOUT.actions.collect,CHARTER_LAYOUT.actions.scanProductionsummary];
 const h=await runtime(s,()=>steps.length?{canceled:false,selection:steps.shift()}:{canceled:true});
 h.api.open(h.player,'a','Production','local',0,'all','summary');
 await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.forms.length,4);
 for(const index of [1])assert.ok(h.forms[index].text.includes('[JF:production:biomes]'));
 for(const index of [2,3])assert.ok(h.forms[index].text.includes('[JF:production:summary]'));
 for(const form of h.forms){assert.ok(form.text.startsWith('[JF:tab:production]'));assert.ok(form.text.includes('[JF:research:local]'));}
 assert.equal(h.read().villages.a.secondary,null);
});

test('Saving or canceling Rename returns to the same Production subtab',async()=>{
 for(const canceled of [false,true]){
  const s=fresh(Date.now());s.villages.a={...village(),name:'Alpha',biomeUnlocked:true};
  let clicked=false;
  const h=await runtime(s,form=>{
   if(form.heading==='JF_CHARTER|Rename')return {canceled,formValues:['Beta']};
   if(!clicked){clicked=true;return {canceled:false,selection:CHARTER_LAYOUT.actions.renameProductionbiomes};}
   return {canceled:true};
  });
  h.api.open(h.player,'a','Production','local',0,'all','biomes');await new Promise(resolve=>setImmediate(resolve));
  const last=h.forms.at(-1);assert.ok(last.text.startsWith('[JF:tab:production]'));assert.ok(last.text.includes('[JF:production:biomes]'));
  assert.ok(last.text.includes('[JF:research:local]'));
  assert.equal(h.read().villages.a.name,canceled?'Alpha':'Beta');
 }
});

test('Each header Survey variant returns to its visible client-side page and subtab',async()=>{
 for(const entry of CHARTER_LAYOUT.viewActions){
  let clicked=false;
  const h=await runtime(undefined,()=>{if(!clicked){clicked=true;return {canceled:false,selection:CHARTER_LAYOUT.actions[entry.scan]};}return {canceled:true};});
  h.api.open(h.player,'none');await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.forms.length,2);
  const last=h.forms.at(-1).text;assert.ok(last.startsWith('[JF:tab:'+entry.page.toLowerCase()+']'));
  const scope=entry[entry.page.toLowerCase()+'Scope'];if(scope)assert.ok(last.includes('[JF:'+entry.page.toLowerCase()+':'+scope+']'));
 }
});

test('Fresh charters request Overview and the first subtab of every section',async()=>{
 const h=await runtime();h.api.open(h.player,'none');
 const body=h.forms[0].text;
 for(const marker of ['[JF:tab:overview]','[JF:research:local]','[JF:production:summary]','[JF:diplomacy:provinces]'])assert.ok(body.includes(marker));
 assert.equal(h.forms.length,1);
});

test('Storage capacity follows the chosen 128 + 64 per level curve',()=>{
 for(const [level,capacity]of [[0,128],[1,192],[2,256],[3,320],[5,448],[10,768]]){
  const s=fresh();s.global.storage=level;assert.equal(R.storageCapacity(s),capacity);
  assert.equal(R.storageIncrement(),64);
 }
});

test('Collection returns all whole items from an old over-cap stockpile without discarding fractions',async()=>{
 const s=fresh(Date.now());s.stock={'minecraft:wheat':500.75,'minecraft:stone':300.25};
 const h=await runtime(s);h.api.collect(h.player,'none');
 assert.equal(h.received.reduce((sum,item)=>sum+item.amount,0),800);
 assert.equal(h.received.filter(item=>item.typeId==='minecraft:wheat').reduce((sum,item)=>sum+item.amount,0),500);
 assert.deepEqual(h.read().stock,{'minecraft:wheat':0.75,'minecraft:stone':0.25});
 assert.equal(h.read().global.storage,0);
});

test('New Trails and road upgrades show their target icon and greater-than six-day construction label',async()=>{
 for(const level of [0,1]){
  const s=fresh(Date.now());s.villages.a={...village(),name:'Alpha',roads:3};s.villages.b={...village(1551),id:'b',name:'Beta'};
  s.roads.r={from:'a',to:'b',level,targetLevel:level+1,distance:1551,startedTick:0,durationTicks:144000,finishTick:144000,timingVersion:1};
  const h=await runtime(s);h.api.open(h.player,'a','Realm');
  const [row]=realmRows(h.forms[0],'roads');
  assert.equal(row.fields[5],'> 6 days');assert.equal(row.fields[4],'');
  assert.equal(row.roadTier,level?'road':'trail');
  assert.equal(realmRows(h.forms[0],'roads')[0].action,Boolean(level));
 }
});

test('Upgrade travel charges the current tier before completion and the new tier afterward, capped by local research',async()=>{
 for(const research of [1,3]){
  let tick=0;const s=fresh(Date.now());s.global.innovation=3;
  s.villages.a={...village(),name:'Alpha',roads:research};s.villages.b={...village(1551),id:'b',name:'Beta'};
  s.roads.r={from:'a',to:'b',level:1,targetLevel:2,distance:1551,startedTick:0,durationTicks:144000,finishTick:144000,timingVersion:1};
  const h=await runtime(s,undefined,{gameTick:()=>tick});h.slots[0]={typeId:'minecraft:bread',amount:64};
  h.player.dimension={id:'minecraft:overworld'};h.player.location={x:0,y:64,z:0};
  let arrivals=0;h.player.teleport=()=>arrivals++;
  h.api.open(h.player,'a','Realm');
  assert.equal(realmRows(h.forms[0],'roads')[0].fields[3],'16 corndogs');assert.ok(realmRows(h.forms[0],'roads')[0].action);
  assert.equal(realmRows(h.forms[0],'roads')[0].roadTier,'road');
  h.api.travelRoad(h.player,'a','r');assert.equal(h.slots[0].amount,57);assert.equal(h.read().roads.r.level,1);
  tick=143999;assert.equal(h.api.roadNetworkOverview(h.read(),h.read().villages.a).rows[0].cost,'16 corndogs');
  tick=144000;h.api.open(h.player,'a','Realm');
  assert.equal(realmRows(h.forms.at(-1),'roads')[0].fields[3],research===3?'11 corndogs':'16 corndogs');
  h.api.travelRoad(h.player,'a','r');assert.equal(h.slots[0].amount,research===3?52:50);assert.equal(arrivals,2);
  assert.equal(h.read().roads.r.level,2);assert.equal(h.read().roads.r.targetLevel,undefined);
 }
});

test('Research cards omit redundant status and prompts for locked or completed techs',async()=>{
 const keys=['innovation','frontier','capacity','colonization','storage','hearth','biome','sanctuary','efficiency','roads'];
 for(const key of keys){
  const s=fresh(Date.now());s.global.innovation=10;s.global.frontier=1;s.global.capacity=1;
  s.villages.a={...village(),name:'Alpha',hearth:1,sanctuary:1,biomeUnlocked:key!=='biome'};
  const h=await runtime(s);h.api.open(h.player,'a','Research');
  const text=h.forms[0].buttons[CHARTER_LAYOUT.data[key]];
  assert.ok(text.includes('Click to contribute'),key+' available');assert.equal(text.includes('Status:'),false);
  if(key==='storage')assert.equal(text.includes('Stored:'),false);
  if(key==='innovation')continue;
  h.update(state=>{
   if(key in R.DEFINITIONS){state.global[key]=1;state.global.innovation=1;}
   else if(key==='biome'){state.villages.a.hearth=0;state.villages.a.biomeUnlocked=false;}
   else{state.villages.a[key]=1;state.global.innovation=1;}
  });
  h.api.open(h.player,'a','Research');const locked=h.forms.at(-1).buttons[CHARTER_LAYOUT.data[key]];
  assert.ok(locked.includes('§cRequired: '),key+' locked');assert.equal(locked.includes('Click to contribute'),false);
  assert.equal(locked.includes('Status:'),false);assert.equal(locked.includes('§eFully upgraded§r'),false);
 }
 for(const [key,level]of [['frontier',4],['colonization',5],['hearth',2],['biome',1],['roads',3]]){
  const s=fresh(Date.now());s.global.innovation=10;s.villages.a={...village(),name:'Alpha'};
  if(key in R.DEFINITIONS)s.global[key]=level;else if(key==='biome')s.villages.a.biomeUnlocked=true;else s.villages.a[key]=level;
  const h=await runtime(s);h.api.open(h.player,'a','Research');const records=h.forms[0].buttons;
  const text=records[CHARTER_LAYOUT.data[key]];
  assert.ok(text.includes('§eFully upgraded§r'),key+' complete');assert.equal(text.includes('Click to contribute'),false);
  assert.equal(text.includes('Status:'),false);assert.equal(text.includes('Required:'),false);
  assert.equal(records[CHARTER_LAYOUT.data[key+'Level']],`[JF:data:${key}Level]§eLv ${level}§r`);
 }
});

test('Road display leaves the completed-tier caption empty while retaining upgrade countdowns',async()=>{
 const s=fresh(Date.now());s.global.innovation=3;s.villages.a={...village(),name:'Alpha',roads:3};s.villages.b={...village(1551),id:'b',name:'Beta'};
 s.roads.r={from:'a',to:'b',level:1,distance:1551};
 const h=await runtime(s);h.api.open(h.player,'a','Realm');
 assert.equal(realmRows(h.forms[0],'roads')[0].fields[4],'');assert.equal(realmRows(h.forms[0],'roads')[0].fields[5],'');
 h.update(state=>Object.assign(state.roads.r,{targetLevel:2,startedTick:0,durationTicks:144000,finishTick:144000,timingVersion:1}));
 h.api.open(h.player,'a','Realm');assert.equal(realmRows(h.forms.at(-1),'roads')[0].fields[4],'');assert.equal(realmRows(h.forms.at(-1),'roads')[0].fields[5],'> 6 days');
});

test('Map Table reads fresh map data separately from the Charter and never scans or changes research',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),name:'Map home',id:'a'};
 const h=await runtime(s,()=>({canceled:true}),{onCensus(){assert.fail('Map must not scan villagers');}});
 const before=h.read();h.api.open(h.player,'a','Diplomacy');
 assert.equal(CHARTER_LAYOUT.actions.settlementMap,undefined);
 assert.ok(h.forms.every(f=>f.heading!=='JF_CHARTER|SettlementMap'),'Switching local tabs must not generate a map');
 const prior=h.read();h.api.openSettlementMap(h.player,'a');
 const m=CHARTER_LAYOUT.settlementMap,form=h.forms.at(-1);
 assert.equal(form.buttons[m.headerName],'[JF:data:overview]Map home');
 assert.equal(form.heading,'JF_CHARTER|SettlementMap');assert.match(form.buttons.slice(m.pinBase,m.pinBase+m.cells).join('\n'),/Map home/);
 assert.match(form.buttons.slice(m.pinBase,m.pinBase+m.cells).join('\n'),/Development:/);assert.deepEqual(h.read(),prior);
 h.update(s=>{s.villages.a.name='Renamed';s.villages.b={...village(1000),name:'Second',id:'b'};});
 h.api.openSettlementMap(h.player,'a');assert.ok(h.forms.at(-1).buttons.slice(m.pinBase,m.pinBase+m.cells).some(text=>pinText(text).startsWith('Second\n')));
 assert.equal(h.forms.at(-1).buttons[m.headerName],'[JF:data:overview]Renamed');
 assert.match(h.forms.at(-1).buttons.slice(m.pinBase,m.pinBase+m.cells).join('\n'),/Renamed/);
 h.update(s=>delete s.villages.a);h.api.openSettlementMap(h.player,'a');assert.ok(!h.forms.at(-1).buttons.slice(m.pinBase,m.pinBase+m.cells).join('\n').includes('Renamed'));
 assert.equal(h.forms.at(-1).buttons[m.headerName],'[JF:data:overview]Diplomacy Map');
 assert.deepEqual(h.read().global,before.global);assert.deepEqual(h.read().researchProgress,before.researchProgress);
});

test('Map controls retain zoom and dimensions; closing the map returns to play',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),name:'Map home',id:'a'};
 s.villages.b={...village(),name:'Map neighbour',id:'b'};
 s.villages.end={...village(200),name:'End',id:'end',dimension:'minecraft:the_end'};
 let respond=()=>({canceled:true});
 const h=await runtime(s,form=>respond(form));const m=CHARTER_LAYOUT.settlementMap;
 const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
 respond=()=>{respond=()=>({canceled:true});return {selection:m.zoomIn};};
 h.api.openSettlementMap(h.player,'a',{x:0,z:0,span:240});await flush();
 const [full,zoomed]=h.forms.filter(f=>f.heading==='JF_CHARTER|SettlementMap');
 assert.deepEqual(m.xTicks.map(i=>full.buttons[i]),['X -120','X -80','X -40','X 0','X 40','X 80','X 120']);
 assert.deepEqual(m.zTicks.map(i=>full.buttons[i]),['-75','-45','-15','15','45','75']);
 assert.deepEqual(m.xTicks.map(i=>zoomed.buttons[i]),['X -60','X -40','X -20','X 0','X 20','X 40','X 60']);
 respond=()=>{respond=()=>({canceled:true});return {selection:m.south};};
 h.api.openSettlementMap(h.player,'a',{x:0,z:0,span:240});await flush();
 assert.deepEqual(m.zTicks.map(i=>h.forms.at(-1).buttons[i]),['-37','-7','23','53','83','113']);
 const previousCount=h.forms.length;
 respond=form=>{respond=()=>({canceled:true});return {selection:form.buttons.findIndex((text,i)=>i>=m.pinBase&&i<m.pinBase+m.cells&&text.includes('Map home'))};};
 h.api.openSettlementMap(h.player,'a');await flush();assert.equal(h.forms.length,previousCount+1,'Marker data must not open a replacement or a cluster chooser');
 respond=()=>{respond=()=>({canceled:true});return {selection:m.dimension};};
 h.api.openSettlementMap(h.player,'a');await flush();assert.ok(h.forms.at(-1).buttons.slice(m.pinBase,m.pinBase+m.cells).some(text=>pinText(text).startsWith('End\n')));
 respond=()=>{respond=()=>({canceled:true});return {selection:m.back};};
 const beforeClose=h.forms.length;
 h.api.openSettlementMap(h.player,'a');await flush();assert.equal(h.forms.length,beforeClose+1);
 const closed=h.forms.at(-1);
 assert.equal(closed.buttons[m.back],'Close');
 assert.ok(closed.buttons.some(text=>pinText(text).startsWith('Map home\n')));
 h.api.openSettlementMap(h.player,'a');await flush();
 const reopened=h.forms.at(-1);
 assert.equal(h.forms.length,beforeClose+2);
 assert.deepEqual(reopened.buttons.slice(m.pinBase),closed.buttons.slice(m.pinBase));
 assert.deepEqual(reopened.icons.slice(m.pinBase),closed.icons.slice(m.pinBase));
});

test('Hover records include coordinates, biome, Development and owner; world spawn is fresh map data',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(500),id:'a',name:'Map home',owner:{id:'p',name:'Jagsby'},biome:'minecraft:forest'};
 let spawn={x:-1000,y:80,z:0};
 const h=await runtime(s,()=>({canceled:true}),{spawnLocation:()=>spawn});
 h.api.openSettlementMap(h.player,'a');const m=CHARTER_LAYOUT.settlementMap,form=h.forms.at(-1);
 assert.ok(form.buttons.slice(m.pinBase,m.pinBase+m.cells).some(text=>text.includes('X -1000, Y 80, Z 0')));
 const info=form.buttons.slice(m.pinBase,m.pinBase+m.cells).find(text=>text.includes('Map home'));
 assert.match(info,/Map home\nX 500, Y \d+, Z 0\nBiome: Forest\nDevelopment: \d+\nOwner: Jagsby/);
 const before=h.read();spawn={x:10000,y:60,z:10000};h.api.openSettlementMap(h.player,'a');
 const updated=h.forms.at(-1);
 assert.equal(updated.buttons[m.xTicks[0]],form.buttons[m.xTicks[0]],'Distant spawn must not frame the viewport');
 assert.ok(!updated.icons.includes('textures/ui/frontier/map_markers/world_spawn'));
 assert.deepEqual(h.read(),before,'Spawn is never registered as a settlement or written to world state');
});

test('Map Table opens locally and Fit returns to the opening position and dimension',async()=>{
 const s=fresh(Date.now());
 s.villages.a={...village(5020),id:'a',name:'Local Charter',location:{x:5020,y:64,z:-3990}};
 s.villages.b={...village(25000),id:'b',name:'Far Charter',location:{x:25000,y:64,z:-4000}};
 s.villages.nether={...village(),id:'nether',name:'Nether Charter',dimension:'minecraft:nether'};
 const m=CHARTER_LAYOUT.settlementMap,steps=[m.zoneLines,m.zoomOut,m.east,m.dimension,m.fit];
 const h=await runtime(s,()=>{
  if(!steps.length)return {canceled:true};
  const selection=steps.shift();
  if(selection===m.fit)h.player.location={x:-7000,y:85,z:9000};
  return {selection};
 },{surveyedPois:[
  {kind:'stronghold',x:5500,y:20,z:-3700},
  {kind:'desert_temple',x:25000,y:64,z:-4500},
  {kind:'jungle_temple',x:-7000,y:70,z:9000},
 ],spawnLocation:()=>({x:-25000,y:64,z:22000})});
 Object.assign(h.player,{dimension:{id:'minecraft:overworld'},location:{x:5000,y:64,z:-4000}});
 h.api.openSettlementMap(h.player,'a');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.forms.length,6);
 const initial=h.forms[0],otherDimension=h.forms.at(-2),fitted=h.forms.at(-1);
 assert.deepEqual([m.xTicks[0],m.xTicks.at(-1)].map(i=>initial.buttons[i]),['X 2952','X 7048']);
 assert.deepEqual([m.zTicks[0],m.zTicks.at(-1)].map(i=>initial.buttons[i]),['-5280','-2720']);
 const pinNames=form=>form.buttons.map(pinText).filter(Boolean).map(record=>record.split('\n')[0]).sort();
 assert.deepEqual(pinNames(initial),['Local Charter','Stronghold']);
 assert.deepEqual(pinNames(otherDimension),['Nether Charter']);
 for(const i of [...m.xTicks,...m.zTicks])assert.equal(fitted.buttons[i],initial.buttons[i]);
 assert.deepEqual(pinNames(fitted),['Local Charter','Stronghold']);
 assert.equal(fitted.text,'');
 assert.equal(fitted.buttons[m.zoneLines],'Zone Lines: On');
 h.api.openSettlementMap(h.player,'a');
 assert.deepEqual(pinNames(h.forms.at(-1)),['Jungle Temple'],'A new session captures the new location');
});

test('A single unowned settlement supplies exactly one Realm row record',async()=>{
 const name='🏘'.repeat(24);
 const h=await runtime();h.update(s=>s.villages.none.name=name);h.api.open(h.player,'none','Realm');
 const form=h.forms.at(-1);
 assert.deepEqual(realmRows(form,'all').map(row=>row.fields.slice(0,2)),[[name,'Unclaimed']]);
 assert.equal(realmRows(form,'mine').length,0);
 assert.equal(realmRows(form,'roads').length,0);
 assert.equal(form.buttons.length,realmLayout.base+1);
});

test('Spawn hover record and tier textures are shipped as inert map data without altering settlement totals',async()=>{
 const s=fresh(Date.now());s.villages.a={...village(),id:'a',name:'City',census:{realmPowerTenths:200}};
 const h=await runtime(s,()=>({canceled:true}),{spawnLocation:()=>({x:20,y:73,z:-50})});
 h.update(state=>{delete state.villages.none;});
 const before=h.read();h.api.openSettlementMap(h.player,'a');const f=h.forms.at(-1),m=CHARTER_LAYOUT.settlementMap;
 const spawnIndex=f.buttons.findIndex(record=>pinText(record)==='World spawn\nX 20, Y 73, Z -50');
 assert.ok(spawnIndex>=m.pinBase&&spawnIndex<m.pinBase+m.cells);
 assert.equal(f.icons[spawnIndex],'textures/ui/frontier/map_markers/world_spawn');
 const index=f.buttons.findIndex((text,i)=>i>=m.pinBase&&i<m.pinBase+m.cells&&text.includes('City'));
 assert.ok(index>=0);assert.equal(f.icons[index],'textures/ui/frontier/poi_markers/village');
 assert.equal(f.buttons.length,m.pinBase+mapOverlays(f,'province').length+2);assert.equal(m.bounds,undefined);
 assert.deepEqual(h.read(),before);
});

test('The Diplomacy form sends clustered icons in the village tooltip and ships separate landmark pins',async()=>{
 const s=fresh(Date.now());
 s.villages.a={...village(),id:'a',name:'Alpha'};
 const h=await runtime(s,undefined,{surveyedPois:[
  {kind:'stronghold',x:250,y:20,z:25},{kind:'trial_chamber',x:15,y:18,z:25},
 ]});
 h.api.openSettlementMap(h.player,'a',{x:0,z:0,span:4096});
 const form=h.forms.at(-1),layout=CHARTER_LAYOUT.settlementMap;
 const poi=form.buttons.findIndex((text,index)=>index>=layout.pinBase&&index<layout.pinBase+layout.cells&&pinText(text).startsWith('Stronghold\n'));
 const villagePin=form.buttons.findIndex((text,index)=>index>=layout.pinBase&&index<layout.pinBase+layout.cells&&pinText(text).startsWith('Alpha\n'));
 assert.equal(form.icons[poi],'textures/ui/frontier/poi_markers/stronghold');
 assert.equal(form.icons[villagePin],'textures/ui/frontier/poi_markers/village');
 assert.ok(form.buttons[villagePin].endsWith('\n§f'+MAP_POI_GLYPHS['textures/ui/frontier/poi_markers/trial_chambers']));
 assert.ok(!form.buttons.some(text=>pinText(text).startsWith('Trial Chamber\n')));
 assert.ok(form.buttons.length<layout.pinBase+layout.cells);
 assert.ok(mapOverlays(form,'province').length>0);
 h.api.openSettlementMap(h.player,'a',{dimension:'minecraft:nether',x:0,z:0,span:4096});
 assert.equal(h.forms.at(-1).text,'');
});

test('The Provinces tab enforces Development 10, persists one capital and lets its current owner rename',async()=>{
 const s=fresh(Date.now());
 const owner={id:'p',name:'Owner'};
 s.villages.a={...village(-40),id:'a',name:'Harbor',developmentThreshold:100,developmentValue:999,owner};
 s.villages.b={...village(-80),id:'b',name:'Hill',developmentThreshold:100,developmentValue:1000,owner};
 let respond=()=>({canceled:true});
 const h=await runtime(s,form=>respond(form)),{actions,data}=CHARTER_LAYOUT;
 const latest=()=>h.forms.at(-1);
 const open=(id='a')=>h.api.open(h.player,id,'Diplomacy','local',0,'roads','summary',{},'provinces');
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 const clickOnce=selection=>{
  respond=()=>{respond=()=>({canceled:true});return {selection};};
  open();
  return flush();
 };
 open();
 assert.match(latest().text,/\[JF:diplomacy:provinces\]/);
 assert.match(latest().buttons[data.provinceDetails],/Found Capital: 9 \/ 10 Development/);
 assert.equal(latest().buttons[actions.designateCapital],'[JF:disabled:designateCapital]');
 h.update(state=>{state.villages.a.developmentValue=1000;});
 await clickOnce(actions.designateCapital);
 assert.equal(h.read().provinces['-1,0'].capitalId,'a');
 assert.equal(latest().buttons[actions.renameProvince],'[JF:action:renameProvince]');
 open('b');
 assert.equal(latest().buttons[actions.designateCapital],'[JF:disabled:designateCapital]');
 assert.match(latest().buttons[data.provinceDetails],/Capital: Harbor/);
 respond=form=>{
  if(form.heading==='JF_CHARTER|Rename'){
   respond=()=>({canceled:true});
   return {formValues:['West Reach']};
  }
  return {selection:actions.renameProvince};
 };
 open();await flush();
 assert.equal(h.read().provinces['-1,0'].name,'West Reach');
 assert.match(latest().text,/\[JF:diplomacy:provinces\]/);
 assert.match(latest().buttons[data.provinceName],/West Reach/);
 respond=form=>{
  if(form.heading==='JF_CHARTER|Rename'){
   h.update(state=>{state.villages.a.owner={id:'other',name:'Other player'};});
   respond=()=>({canceled:true});
   return {formValues:['Stale name']};
  }
  return {selection:actions.renameProvince};
 };
 open();await flush();
 assert.equal(h.read().provinces['-1,0'].name,'West Reach');
 assert.equal(latest().buttons[actions.renameProvince],'[JF:disabled:renameProvince]');
});

test('The Provinces tab shows both perk tiers from combined Development in the charter province',async()=>{
 const s=fresh(Date.now());
 s.villages.a={...village(-1),id:'a',name:'Harbor',developmentValue:1000};
 s.villages.b={...village(-2048),id:'b',name:'Hill',developmentValue:500};
 s.villages.neighbor={...village(-2049),id:'neighbor',name:'Neighbor',developmentValue:10000};
 s.villages.nether={...village(-10),id:'nether',name:'Nether',dimension:'minecraft:nether',developmentValue:10000};
 const h=await runtime(s),{data}=CHARTER_LAYOUT;
 const open=(id='a')=>{
  h.api.open(h.player,id,'Diplomacy','local',0,'roads','summary',{},'provinces');
  return h.forms.at(-1);
 };
 let form=open('b');
 assert.match(form.text,/\[JF:provincePerks\]/);
 assert.match(form.buttons[data.provinceDetails],/Combined Development: 15/);
 assert.match(form.buttons[data.provincialTravelTier],/§bLocked§r/);
 assert.match(form.buttons[data.provincialTravel],/Requires a capital/);
 assert.match(form.buttons[data.provincialPatrolsTier],/§bLocked§r/);
 assert.match(form.buttons[data.provincialPatrols],/Requires a capital/);
 h.update(state=>{state.provinces={'-1,0':{capitalId:'a'}};});
 for(const [total, travel, discount, patrol, roster] of [
  [14,'I',0,'Locked',[]],
  [15,'I',0,'Tier I',['3 Swordsmen']],
  [20,'I',0,'Tier II',['3 Swordsmen, 1 Arbalist']],
  [25,'II',30,'Tier II',['3 Swordsmen, 1 Arbalist']],
  [30,'II',30,'Tier III',['2 Swordsmen, 1 Juggernaut','1 Arbalist']],
  [40,'II',30,'Tier IV',['1 Swordsman, 2 Juggernauts','1 Arbalist']],
  [50,'III',55,'Tier V',['1 Horse Lancer, 2 Juggernauts','1 Arbalist']],
  [51,'III',55,'Tier V',['1 Horse Lancer, 2 Juggernauts','1 Arbalist']],
 ]){
  h.update(state=>{state.villages.b.developmentValue=(total-10)*100;});
  form=open('b');
  assert.ok(form.buttons[data.provinceDetails].endsWith(`Combined Development: ${total}`));
  assert.ok(form.buttons[data.provincialTravelTier].startsWith(`[JF:data:provincialTravelTier]§bTier ${travel}§r`));
  assert.ok(form.buttons[data.provincialTravel].includes(`Food discount §b${discount}％§r`));
  assert.match(form.buttons[data.provincialTravel],/Capital Map Table → POIs/);
  assert.ok(form.buttons[data.provincialPatrolsTier].startsWith(`[JF:data:provincialPatrolsTier]§b${patrol}§r`));
  for(const line of roster)assert.ok(form.buttons[data.provincialPatrols].includes(`§b${line}§r`));
 }
 form=open('nether');
 assert.doesNotMatch(form.text,/\[JF:provincePerks\]/);
 assert.match(form.buttons[data.provinceDetails],/Provinces are in the Overworld/);
});

test('Choosing another province refreshes the same Charter with the selected settlements and perks',async()=>{
 const s=fresh(Date.now());
 const owner={id:'p',name:'Player'};
 s.villages.home={...village(-20),id:'home',name:'Harbor',owner,developmentValue:900};
 s.villages.capital={...village(4100),id:'capital',name:'Great Hall',owner,developmentValue:1500};
 s.villages.hill={...village(4105),id:'hill',name:'Hill',owner:{id:'other',name:'Neighbor'},developmentValue:500};
 s.provinces={'2,0':{name:'Highlands',capitalId:'capital'}};
 const {actions,data}=CHARTER_LAYOUT;
 let selections=[actions.changeProvince,1];
 const h=await runtime(s,()=>selections.length?{selection:selections.shift()}:{canceled:true});
 h.api.open(h.player,'home','Diplomacy','local',0,'roads','summary',{},'provinces');
 await new Promise(resolve=>setImmediate(resolve));
 const [initial,picker,selected]=h.forms;
 assert.equal(initial.buttons[actions.changeProvince],'[JF:action:changeProvince]');
 assert.match(initial.buttons[data.provinceSettlements],/Harbor/);
 assert.equal(picker.heading,'Choose Province');
 assert.match(picker.buttons[1],/^Highlands\n/);
 assert.match(selected.text,/\[JF:diplomacy:provinces\]/);
 assert.match(selected.buttons[data.overview],/Harbor/);
 assert.match(selected.buttons[data.provinceName],/Highlands/);
 assert.match(selected.buttons[data.provinceDetails],/Combined Development: 20$/);
 assert.ok(selected.buttons[data.provinceSettlements].endsWith('§6◆ Great Hall§r\nHill'));
 assert.ok(selected.buttons[data.provinceSettlementOwners].endsWith('Player\nNeighbor'));
 assert.ok(selected.buttons[data.provinceSettlementDev].endsWith('15\n5'));
 assert.doesNotMatch(selected.buttons[data.provinceSettlements],/Harbor/);
 assert.match(selected.buttons[data.provincialPatrolsTier],/§bTier II§r/);
 assert.equal(selected.buttons[actions.designateCapital],'[JF:disabled:designateCapital]');
});

test('Diplomacy map line toggles act independently and survive viewport changes',async()=>{
 const s=fresh(Date.now());
 s.villages.a={...village(2400),id:'a',name:'Alpha'};
 s.villages.nether={...village(),id:'nether',dimension:'minecraft:nether'};
 const m=CHARTER_LAYOUT.settlementMap;
 const actions=['zoneLines','provinceLines','east','refresh','fit','dimension','dimension','zoneLines'];
 const h=await runtime(s,()=>actions.length?{selection:m[actions.shift()]}:{canceled:true});
 const before=h.read();
 h.api.openSettlementMap(h.player,'a',{x:2400,z:0,span:2400});
 await new Promise(resolve=>setImmediate(resolve));
 const [initial,both,zones,panned,refreshed,fitted,nether,returned,neither]=h.forms;
 const flags=form=>[form.buttons[m.provinceLines],form.buttons[m.zoneLines]];
 assert.deepEqual(flags(initial),['Province Lines: On','Zone Lines: Off']);
 assert.ok(mapOverlays(initial,'province').length>0);
 const zoneIcons=form=>form.icons.filter(icon=>icon?.startsWith('textures/ui/frontier/zone_spans/'));
 assert.equal(zoneIcons(initial).length,0);
 assert.ok(initial.buttons.length<m.pinBase+m.cells);
 assert.deepEqual(flags(both),['Province Lines: On','Zone Lines: On']);
 assert.deepEqual(mapOverlays(initial,'province'),mapOverlays(both,'province'));
 assert.deepEqual(zoneIcons(both),['textures/ui/frontier/zone_spans/x_0_25']);
 for(const form of [zones,panned,refreshed,fitted,returned]){
  assert.deepEqual(flags(form),['Province Lines: Off','Zone Lines: On']);
  assert.deepEqual(mapOverlays(form,'province'),[]);
  assert.ok(zoneIcons(form).length>0);
  const zoneRecords=mapOverlays(form,'zone');
  assert.equal(zoneRecords.length,zoneIcons(form).length);
  for(const [index,icon] of form.icons.entries()){
   if(icon?.startsWith('textures/ui/frontier/zone_spans/'))assert.ok(zoneRecords.includes(form.buttons[index]));
  }
 }
 const markerInfo=form=>form.buttons.map(pinText).filter(Boolean);
 assert.deepEqual(markerInfo(initial),markerInfo(zones));
 assert.deepEqual(m.xTicks.map(i=>initial.buttons[i]),m.xTicks.map(i=>zones.buttons[i]));
 assert.deepEqual(flags(nether),['','']);
 assert.equal(nether.text,'');
 assert.equal(zoneIcons(nether).length,0);
 assert.deepEqual(flags(neither),['Province Lines: Off','Zone Lines: Off']);
 assert.equal(neither.text,'');
 assert.equal(zoneIcons(neither).length,0);
 assert.deepEqual(h.read(),before);
});

test('The first minus press shows province icons with no capital, and Fit restores individual pins',async()=>{
 const s=fresh(Date.now());
 s.villages.a={...village(),id:'a',name:'Alpha'};
 const m=CHARTER_LAYOUT.settlementMap,selections=[m.zoomOut,m.refresh,m.fit];
 const h=await runtime(s,()=>selections.length?{selection:selections.shift()}:{canceled:true});
 h.api.openSettlementMap(h.player,'a');
 await new Promise(resolve=>setImmediate(resolve));
 const [initial,zoomed,refreshed,fitted]=h.forms;
 const provinceIcon='textures/ui/frontier/province_pins/0_3';
 assert.ok(initial.icons.includes('textures/ui/frontier/poi_markers/village'));
 assert.ok(!initial.icons.includes(provinceIcon));
 for(const form of [zoomed,refreshed]){
  const index=form.icons.indexOf(provinceIcon);
  assert.ok(index>=0);
  assert.equal(pinText(form.buttons[index]),'Alderwatch\nCapital: None\nCombined Development: 0');
  assert.match(form.text,/\[JF:provinceView\]/);
 }
 assert.deepEqual(fitted.icons,initial.icons);
});

test('route changes cancel old completion timers; stale callbacks cannot finish paused construction',async()=>{
 const s=fresh(Date.now());for(const [i,id]of ['a','b','c'].entries())s.villages[id]={...village(i*1000),id,name:id,roads:3,biome:'unknown'};
 let tick=0;const jobs=[],cleared=[];
 const h=await runtime(s,()=>({canceled:true}),{gameTick:()=>tick,onTimeout(fn,delay){jobs.push({fn,delay});return jobs.length;},onClear(handle){cleared.push(handle);}});
 Object.assign(h.player,{location:s.villages.a.location,dimension:{id:s.villages.a.dimension}});
 h.api.buildRoad(h.player,'a','b');await new Promise(resolve=>setImmediate(resolve));
 const first=jobs[0];assert.equal(first.delay,144000);tick=24000;
 h.api.buildRoad(h.player,'a','c');await new Promise(resolve=>setImmediate(resolve));
 assert.ok(cleared.includes(1));assert.equal(jobs.length,2);
 const ab=E.connectionKey('a','b'),ac=E.connectionKey('a','c');
 assert.equal(h.read().roads[ab].paused,true);assert.equal(h.read().roads[ab].remainingTicks,120000);
 tick=144000;first.fn();assert.equal(h.read().roads[ab].level,0);assert.equal(h.read().roads[ac].level,0);
 tick=168000;jobs[1].fn();assert.equal(h.read().roads[ab].level,0);assert.equal(h.read().roads[ac].level,1);
 h.api.changeTradeRoute(h.player,'a',ab);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.read().roads[ab].finishTick,288000);assert.equal(jobs[2].delay,120000);
 tick=288000;jobs[2].fn();assert.equal(h.read().roads[ab].level,1);
});

test('road management exposes sending/resume choices and preserves Travel for an unselected completed connection',async()=>{
 const s=fresh(Date.now());for(const [i,id]of ['a','b','c','d'].entries())s.villages[id]={...village(i*1000),id,name:id,roads:3,biome:'unknown'};
 const ab=E.startRoad(s,'a','b',0);E.completeRoads(s,144000);
 const ac=E.startRoad(s,'a','c',150000);E.startRoad(s,'a','d',174000);
 const h=await runtime(s,()=>({canceled:true}),{gameTick:()=>174000});
 await h.api.roadMenu(h.player,'a');
 const choices=h.forms[0].buttons.join('\n');
 for(const caption of ['Send trade route to b','Travel to b','Resume construction to c (16.7%)','Stop sending trade route to d'])assert.ok(choices.includes(caption),caption);
 const view=h.api.roadNetworkOverview(h.read(),h.read().villages.a);
 assert.ok(view.summary.includes('0 sending, 1 building, 1 paused'));assert.equal(view.rows.find(r=>r.roadId===ac.id).time,'Paused');
 assert.equal(view.rows.find(r=>r.roadId===ab.id).canTravel,true);
});

test('route handlers use latest saved state and refuse a departure outside the player settlement',async()=>{
 const s=fresh(Date.now());for(const [i,id]of ['a','b','c'].entries())s.villages[id]={...village(i*1000),id,name:id,roads:3,biome:'unknown'};
 const ab=E.startRoad(s,'a','b',0);E.completeRoads(s,144000);const ac=E.startRoad(s,'a','c',144000);E.completeRoads(s,288000);
 const h=await runtime(s,()=>({canceled:true}),{gameTick:()=>300000});
 Object.assign(h.player,{location:s.villages.a.location,dimension:{id:s.villages.a.dimension}});
 h.api.changeTradeRoute(h.player,'a',ab.id);h.api.changeTradeRoute(h.player,'a',ac.id);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.read().tradeRoutes.a,ac.id);assert.equal(Object.keys(h.read().tradeRoutes).length,1);
 h.player.location={x:99999,y:64,z:0};h.api.changeTradeRoute(h.player,'a',ab.id);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.read().tradeRoutes.a,ac.id);assert.ok(h.messages.at(-1).includes('Stand inside'));
});

test('Diplomacy color choices apply on click and reopen the Colors subtab', async()=>{
 const {actions,data}=CHARTER_LAYOUT;
 let choose=true;
 const h=await runtime(undefined,()=>choose?(choose=false,{selection:actions.guardColor5}):{canceled:true});
 h.api.open(h.player,'none','Diplomacy');
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(h.forms[0].buttons[data.guardColor],/Your color: Standard/);
 assert.match(h.forms.at(-1).text,/\[JF:diplomacy:colors\]/);
 assert.match(h.forms.at(-1).buttons[data.guardColor],/Your color: Blue/);
 h.update(state=>{
  state.villages.a={...village(-50),id:'a',name:'Capital',owner:{id:'p',name:'Owner'}};
  state.provinces={'-1,0':{capitalId:'a'}};
 });
 h.api.open({...h.player,id:'other'},'none','Diplomacy');
 assert.match(h.forms.at(-1).buttons[data.guardColor],/Your color: Standard/);
 assert.equal(h.forms.at(-1).buttons[actions.guardColor5],'[JF:taken:guardColor5]');
 h.api.openSettlementMap(h.player,'a',{x:-50,z:50,span:4096,showProvinces:false});
 const form=h.forms.at(-1);
 const fill=form.buttons.findIndex(record=>record.startsWith(CHARTER_LAYOUT.settlementMap.item.fill));
 assert.ok(fill>=CHARTER_LAYOUT.settlementMap.pinBase);
 assert.equal(form.icons[fill],'textures/ui/frontier/province_fills/5');
 assert.deepEqual(mapOverlays(form,'province'),[]);
});
