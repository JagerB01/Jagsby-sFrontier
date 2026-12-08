import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { CLAPPING_EMOTE, HABITATIONS_DISCOVERY_EVENT, POI_KEY, readSurveyedPois, rememberPoiPlacement, surveyLoadedPois, wasPoiPlaced } from '../packs/behavior/scripts/poi-survey.js';
import { mapDetails, mapSnapshot } from '../packs/behavior/scripts/settlement-map.js';
import { HABITATIONS_LANDMARK_BLOCK, HABITATIONS_LANDMARK_STATE } from '../packs/behavior/scripts/poi-habitations.js';

test('Clap surveys flag villages from bells, skip player placements, and use each landmark sprite',async()=>{
 const sample=(id,x,y,z)=>({typeId:'minecraft:'+id,x,y,z});
 const worldBlocks=[
  sample('bell',0,63,0),
  sample('trial_spawner',12,-20,0),sample('trial_spawner',14,-20,0),
  sample('tuff_bricks',12,-21,0),sample('waxed_oxidized_copper_grate',12,-20,3),
  sample('trial_spawner',15,40,0), // An isolated Habitations-style spawner.
  sample('end_portal_frame',10,-28,12),
  sample('sea_lantern',-20,49,2),sample('water',-21,50,2),
  sample('prismarine_bricks',-20,48,2),sample('dark_prismarine',-22,49,2),
  sample('suspicious_gravel',-28,64,-12),sample('mud_bricks',-27,64,-12),sample('orange_terracotta',-28,63,-12),
  {typeId:'rev:vindicator_miner_spawner',x:26,y:-18,z:2},
  // Wild camp center, turned 90 degrees.
  sample('campfire',30,64,1),sample('dark_oak_shelf',31,64,1),
  sample('mossy_cobblestone',33,63,1),sample('stone_stairs',34,63,1),
  // Watchtower and castle section.
  sample('wall_banner',20,66,25),sample('stripped_spruce_log',20,66,24),
  sample('dark_oak_fence',19,66,24),sample('spruce_trapdoor',20,67,26),sample('dark_oak_log',19,67,26),
  sample('wall_banner',-25,66,25),sample('iron_bars',-25,67,25),
  sample('stone_bricks',-24,66,25),sample('andesite_wall',-27,66,24),
  sample('reinforced_deepslate',20,-50,0),
  sample('tnt',-14,55,12),sample('sandstone',-14,56,12),sample('stone_pressure_plate',-14,57,12),
  sample('dispenser',-12,63,-17),sample('mossy_cobblestone',-12,62,-17),sample('tripwire_hook',-12,63,-16),
  sample('tnt',30,63,0),sample('sandstone',30,62,0),sample('stone_pressure_plate',31,63,0),
  sample('bell',40,-20,0),
  sample('trial_spawner',48,-20,48),
 ];
 class Volume{constructor(from,to){this.from=from;this.to=to;}}
 let queries=0,habitations=true;
 const dimension={
  id:'minecraft:overworld',
  heightRange:{min:-64,max:320},
  getBlock:pos=>worldBlocks.find(block=>['x','y','z'].every(key=>block[key]===pos[key])),
  getBlocks({from,to},{includeTypes},allowUnloaded){
   queries++;
   assert.equal(allowUnloaded,true);
   if(!habitations)assert.ok(includeTypes.every(type=>type.startsWith('minecraft:')));
   assert.ok((to.x-from.x+1)*(to.y-from.y+1)*(to.z-from.z+1)<=33**3);
   const matches=worldBlocks.filter(block=>includeTypes.includes(block.typeId)
    &&['x','y','z'].every(key=>block[key]>=from[key]&&block[key]<=to[key]));
   return {getBlockLocationIterator:()=>matches};
  },
 };
 const properties=new Map();
 const world={getDynamicProperty:key=>properties.get(key),setDynamicProperty:(key,value)=>{
  if(value===undefined)properties.delete(key);else properties.set(key,value);
 }};
 const trackedBell={x:40,y:-20,z:0},trackedSandstone={x:30,y:62,z:0};
 rememberPoiPlacement(world,{dimension,location:trackedBell},'minecraft:bell',true);
 rememberPoiPlacement(world,{dimension,location:trackedSandstone},'minecraft:sandstone',true);
 assert.equal(wasPoiPlaced(world,trackedBell),true);
 assert.equal(wasPoiPlaced(world,{x:40,y:-4,z:0}),false);
 const saved=[];
 function scan(){
  const survey=surveyLoadedPois(dimension,{x:0,y:64,z:0},Volume,saved,pos=>wasPoiPlaced(world,pos),type=>type.startsWith('minecraft:')||(habitations&&type.startsWith('rev:')));
  let step;
  do{
   const before=queries;
   step=survey.next();
   assert.ok(queries-before<=1);
  }while(!step.done);
  return step.value;
 }
 assert.equal(scan(),12);
 assert.equal(scan(),0);
 assert.deepEqual(saved.map(p=>p.kind).sort(),['ancient_city','desert_temple','illager_camp','illager_mine','illager_outpost','illager_stronghold','jungle_temple','ocean_monument','stronghold','trail_ruins','trial_chamber','village']);
 const registered=readSurveyedPois({getDynamicProperty(key){assert.equal(key,POI_KEY);return JSON.stringify([...saved,{kind:'unknown',x:0,y:0,z:0}]);}});
 const map=mapSnapshot({}, {}, null, {x:0,y:63,z:0},registered);
 const pins=map.cells.flat();
 assert.equal(pins.length,13,'The village and spawn at the same location still have separate pins');
 assert.equal(map.visible,0);
 assert.equal(map.count,0);
 const city=pins.find(pin=>pin.kind==='ancient_city');
 assert.equal(city.texture,'textures/ui/frontier/poi_markers/ancient_city');
 assert.equal(mapDetails(city),'Ancient City\nX 20, Y -50, Z 0');
 assert.equal(mapDetails(pins.find(pin=>pin.kind==='village')),'Village\nX 0, Y 63, Z 0');
 assert.equal(new Set(pins.map(pin=>pin.texture)).size,13);
 for(const pin of pins){
  const png=await readFile(new URL('../packs/resource/'+pin.texture+'.png',import.meta.url));
  assert.equal(png.readUInt32BE(16),64);
  assert.equal(png.readUInt32BE(20),64);
 }
 assert.deepEqual(readSurveyedPois({getDynamicProperty:()=>'{invalid'}),[]);
 habitations=false;
 saved.length=0;
 assert.equal(scan(),8);
 assert.ok(saved.every(point=>!point.kind.startsWith('illager_')));
 rememberPoiPlacement(world,{dimension,location:trackedBell},'minecraft:bell',false);
 assert.equal(wasPoiPlaced(world,trackedBell),false);
});

test('The survey finds vanilla outposts independently and groups both Polar Dungeon clues into one pin',()=>{
 const worldBlocks=[
  // The outpost's banner surrounded by the watchtower frame, turned 90 degrees.
  ['minecraft:wall_banner',-18,76,20],['minecraft:dark_oak_log',-18,76,21],
  ['minecraft:dark_oak_fence',-18,77,21],['minecraft:birch_planks',-18,76,22],
  ['minecraft:cobblestone',-18,75,22],
  // A vanilla clue for an optional addon and a second clue deep below it.
  ['minecraft:oxidized_copper_bars',18,84,12],['minecraft:chiseled_stone_bricks',18,83,11],
  ['minecraft:stone_brick_wall',18,85,11],['minecraft:oxidized_copper_bars',18,84,16],
  ['mm:snowy_stone_bricks',18,82,16],['mm:permafrost_icicle',19,-3,10],
  ['mm:chiseled_calcite_bricks',19,-3,11],['mm:snowy_stone_bricks',20,-3,10],
  ['mm:snowy_stone_brick_slab',20,-2,10],
 ].map(([typeId,x,y,z])=>({typeId,x,y,z}));
 class Volume{constructor(from,to){this.from=from;this.to=to;}}
 function scan(mythsMagic,includeUnderground=true){
  const blocks=worldBlocks.filter(block=>includeUnderground||block.y>=0);
  const dimension={
   heightRange:{min:-64,max:320},
   getBlock:({x,y,z})=>blocks.find(block=>block.x===x&&block.y===y&&block.z===z),
   getBlocks({from,to},{includeTypes}){
    assert.ok(mythsMagic||includeTypes.every(type=>type.startsWith('minecraft:')));
    assert.ok(!includeTypes.some(type=>type.startsWith('rev:')));
    return {getBlockLocationIterator:()=>blocks.filter(block=>includeTypes.includes(block.typeId)
     &&['x','y','z'].every(axis=>block[axis]>=from[axis]&&block[axis]<=to[axis]))};
   },
  };
  const saved=[];
  const survey=surveyLoadedPois(dimension,{x:0,y:64,z:0},Volume,saved,()=>false,
   type=>type.startsWith('minecraft:')||(mythsMagic&&type.startsWith('mm:')));
  for(const step of survey)assert.equal(step,undefined);
  return saved;
 }
 assert.deepEqual(scan(false),[{kind:'pillager_outpost',x:-18,y:76,z:20}]);
 assert.deepEqual(scan(true).map(point=>point.kind).sort(),['pillager_outpost','polar_dungeon']);
 assert.deepEqual(scan(true,false).find(point=>point.kind==='polar_dungeon'),{kind:'polar_dungeon',x:18,y:84,z:12});
});

test('Habitations hamlets use their buildings to distinguish the shared plaza from a peaceful village',()=>{
 const plaza=[
  ['bell',-15,64,0],['iron_bars',-16,63,0],['iron_bars',-13,63,0],
  ['cobblestone_wall',-16,64,0],['polished_andesite_slab',-13,65,0],
 ];
 // The matching house stands beyond the plaza and its illagers have spawned.
 const house=[
  ['dark_oak_shelf',10,63,2],['brown_carpet',7,64,4],['cobbled_deepslate_wall',11,63,1],
  ['black_wool',10,62,3],['black_wool',11,62,2],
 ];
 class Volume{constructor(from,to){this.from=from;this.to=to;}}
 function scan(entries,habitations,points=[]){
  const worldBlocks=entries.map(([id,x,y,z])=>({typeId:'minecraft:'+id,x,y,z}));
  const dimension={
   heightRange:{min:-64,max:320},
   getBlock:({x,y,z})=>worldBlocks.find(block=>block.x===x&&block.y===y&&block.z===z),
   getBlocks({from,to},{includeTypes}){
    return {getBlockLocationIterator:()=>worldBlocks.filter(block=>includeTypes.includes(block.typeId)
     &&['x','y','z'].every(axis=>block[axis]>=from[axis]&&block[axis]<=to[axis]))};
   },
  };
  for(const _ of surveyLoadedPois(dimension,{x:0,y:64,z:0},Volume,points,()=>false,
   type=>type.startsWith('minecraft:')||(habitations&&type==='rev:vindicator_miner_spawner'))){}
  return points;
 }
 assert.deepEqual(scan(plaza,true).map(point=>point.kind),['village']);
 assert.deepEqual(scan([...plaza,...house],false).map(point=>point.kind),['village']);
 const points=scan([...plaza,...house],true);
 assert.deepEqual(points,[{kind:'illager_hamlet',x:10,y:63,z:2}]);
 scan([...plaza,...house],true,points);
 assert.equal(points.length,1);
 const saved=readSurveyedPois({getDynamicProperty:()=>JSON.stringify(points)});
 const map=mapSnapshot({}, {}, null, null, saved);
 assert.ok(map.cells.flat().some(pin=>pin.name==='Illager Hamlet'&&pin.texture.endsWith('/illager_camp')));
});

test('Clap surveys and automatic Habitations discoveries emit one season event per saved pin',async()=>{
 const prior={kind:'village',x:0,y:64,z:0};
 const blocks=[
  {typeId:'minecraft:bell',x:0,y:64,z:0},
  {typeId:'minecraft:end_portal_frame',x:-11,y:-27,z:9},
  {typeId:'minecraft:reinforced_deepslate',x:20,y:-50,z:-8},
 ];
 const dimension={
  id:'minecraft:overworld',heightRange:{min:-64,max:320},
  getBlock:pos=>blocks.find(block=>['x','y','z'].every(axis=>block[axis]===pos[axis])),
  getPlayers({maxDistance,closest}){
   assert.equal(maxDistance,48);
   assert.equal(closest,1);
   return visitors;
  },
  getBlocks({from,to},{includeTypes}){
   return {getBlockLocationIterator:()=>blocks.filter(block=>includeTypes.includes(block.typeId)
    &&['x','y','z'].every(axis=>block[axis]>=from[axis]&&block[axis]<=to[axis]))};
  },
 };
 const queued=[],events=[],messages=[];
 let registry=JSON.stringify([prior]),saveFails=false,emitFails=false,clap,receive,registerMarkers;
 let visitors=[],frontierInstalled=false,habitationsMessages=0;
 const signal={subscribe(){}};
 class Form{
  title(){return this;}
  body(){return this;}
  button(){return this;}
  show(){return Promise.resolve({canceled:true});}
 }
 globalThis.__frontierPoiRuntime={
  Form,world:{
   afterEvents:{playerEmote:{subscribe:handler=>{clap=handler;}},playerPlaceBlock:signal,playerBreakBlock:signal},
   beforeEvents:{playerInteractWithBlock:signal},
   getDimension:()=>dimension,
   getDefaultSpawnLocation:()=>({x:0,y:64,z:0}),
   getDynamicProperty:key=>key===POI_KEY?registry:undefined,
   setDynamicProperty(key,value){
    assert.equal(key,POI_KEY);
    if(saveFails)throw Error('Failed POI write');
    registry=value;
   },
  },system:{
   afterEvents:{scriptEventReceive:{subscribe:handler=>{receive=handler;}}},
   beforeEvents:{startup:signal},run:fn=>queued.push(fn),runInterval(){},
   sendScriptEvent(name,text){
    events.push({name,body:JSON.parse(text),saved:JSON.parse(registry)});
    if(emitFails)throw Error('Season event unavailable');
   },
  },
 };
 const scripts=new URL('../packs/behavior/scripts/',import.meta.url);
 try{
  let main=await readFile(new URL('main.js',scripts),'utf8');
  main=main.replace('import { world, system, ItemStack, BlockVolume, BlockTypes } from "@minecraft/server";',
   'const {world,system}=globalThis.__frontierPoiRuntime;class BlockVolume{constructor(from,to){this.from=from;this.to=to;}}const BlockTypes={get:type=>type.startsWith("minecraft:")};')
   .replace('import { ActionFormData, ModalFormData } from "@minecraft/server-ui";',
    'const {Form:ActionFormData,Form:ModalFormData}=globalThis.__frontierPoiRuntime;')
   .replace(/from "(\.\/[^"]+)"/g,(_,path)=>`from ${JSON.stringify(new URL(path,scripts).href)}`);
  const {openSettlementMap}=await import(`data:text/javascript;base64,${Buffer.from(main+'\nexport {openSettlementMap};').toString('base64')}`);
  const player={id:'surveyor',dimension,location:{x:0,y:64,z:0},isValid:true,sendMessage:text=>messages.push(text)};
  const emote={player,personaPieceId:CLAPPING_EMOTE};
  const flush=()=>{while(queued.length)queued.shift()();};
  openSettlementMap(player);
  assert.deepEqual(events,[]);
  clap(emote);
  assert.deepEqual(events,[]);
  player.id='later-id';
  flush();
  const saved=JSON.parse(registry);
  assert.deepEqual(saved,[prior,{kind:'stronghold',x:-11,y:-27,z:9},{kind:'ancient_city',x:20,y:-50,z:-8}]);
  assert.deepEqual(events,[
   {name:'jagsby_frontier:season_poi_discovered',body:{playerId:'surveyor',poiId:'minecraft:overworld|stronghold|-11,-27,9'},saved},
   {name:'jagsby_frontier:season_poi_discovered',body:{playerId:'surveyor',poiId:'minecraft:overworld|ancient_city|20,-50,-8'},saved},
  ]);
  clap(emote);
  flush();
  openSettlementMap(player);
  assert.equal(events.length,2);
  player.location={x:160,y:64,z:0};
  blocks.push({typeId:'minecraft:bell',x:160,y:64,z:0});
  saveFails=true;
  clap(emote);
  flush();
  assert.equal(events.length,2);
  assert.deepEqual(JSON.parse(registry),saved);
  saveFails=false;
  emitFails=true;
  clap(emote);
  flush();
  const latest={kind:'village',x:160,y:64,z:0};
  assert.deepEqual(JSON.parse(registry),[...saved,latest]);
  assert.deepEqual(events.at(-1).body,{playerId:'later-id',poiId:'minecraft:overworld|village|160,64,0'});
  assert.match(messages.at(-1),/^Added 1 landmark pin/);

  globalThis.__frontierPoiRuntime.habitations={
   BlockTypes:{get:()=>frontierInstalled},
   system:{
    beforeEvents:{startup:{subscribe:setup=>{registerMarkers=setup;}}},
    sendScriptEvent(id,message){
     assert.equal(id,HABITATIONS_DISCOVERY_EVENT);
     habitationsMessages++;
     receive({id,message});
    },
   },
  };
  let tick;
  const bridge=(await readFile(new URL('./habitations/frontier-landmarks.mjs',import.meta.url),'utf8'))
   .replace("import { BlockTypes, system } from '@minecraft/server';",
    'const {BlockTypes,system}=globalThis.__frontierPoiRuntime.habitations;');
  await import(`data:text/javascript;base64,${Buffer.from(bridge).toString('base64')}`);
  registerMarkers({blockComponentRegistry:{registerCustomComponent(name,component){
   assert.equal(name,'rev:report_frontier_landmark');
   tick=component.onTick;
  }}});
  const markerAt=x=>({
   x,y:64,z:0,location:{x,y:64,z:0},dimension,typeId:HABITATIONS_LANDMARK_BLOCK,
   permutation:{getState(state){assert.equal(state,HABITATIONS_LANDMARK_STATE);return 'illager_hamlet';}},
   setType(type){this.typeId=type;},
  });
  const marker=markerAt(192);
  blocks.push(marker);
  tick({block:marker});
  frontierInstalled=true;
  tick({block:marker});
  assert.equal(habitationsMessages,0);

  visitors=[{id:'explorer'}];
  emitFails=false;
  receive({id:HABITATIONS_DISCOVERY_EVENT,message:JSON.stringify({x:191,y:64,z:0})});
  assert.equal(events.length,3,'A report without a real marker cannot add a pin');
  clap(emote);
  tick({block:marker});
  assert.equal(events.length,3,'The in-progress clap gets to finish its registry write first');
  flush();
  saveFails=true;
  tick({block:marker});
  assert.equal(marker.typeId,HABITATIONS_LANDMARK_BLOCK);
  assert.equal(events.length,3);
  saveFails=false;
  tick({block:marker});
  const hamlet={kind:'illager_hamlet',x:192,y:64,z:0};
  assert.equal(marker.typeId,'minecraft:air');
  assert.deepEqual(events[3],{
   name:'jagsby_frontier:season_poi_discovered',
   body:{playerId:'explorer',poiId:'minecraft:overworld|illager_hamlet|192,64,0'},
   saved:[...saved,latest,hamlet],
  });
  const duplicate=markerAt(197);
  blocks.push(duplicate);
  tick({block:duplicate});
  assert.equal(duplicate.typeId,'minecraft:air');
  assert.equal(events.length,4);
  assert.deepEqual(JSON.parse(registry),[...saved,latest,hamlet]);
 }finally{
  delete globalThis.__frontierPoiRuntime;
 }
});
