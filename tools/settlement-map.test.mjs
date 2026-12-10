import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {mapSnapshot,mapOverview,provinceLinePixels,settlementPoints,moveMap,mapDetails,mapPinRecord,mapLineRecord,mapProvinceLines,mapZoneEdges,mapProvinceFills,mapProvinceFillRecord,MAP_ASPECT,MAP_COLUMNS,MAP_ROWS,MAP_MIN_SPAN,MAP_MAX_SPAN,MAP_POI_GLYPHS} from '../packs/behavior/scripts/settlement-map.js';
import {CHARTER_LAYOUT as L} from '../packs/behavior/scripts/charter-layout.js';
import {browseProvinces,capitalStatus,designateCapital,provincePerkText,updateProvinceCapitalId} from '../packs/behavior/scripts/provinces.js';
const village=(name,x,z,dimension='minecraft:overworld')=>({name,location:{x,y:64,z},dimension,developmentValue:250,developmentThreshold:100});
const points=s=>s.cells.flat();
const children=v=>Object.assign({},...(v.controls||[]));
const record=v=>Object.values(v.controls[0])[0];
const pinLayout=L.settlementMap.item;
const prefixLength=pinLayout.tagLength+pinLayout.xBits.length+pinLayout.zBits.length+
 pinLayout.tooltipXBits.length+pinLayout.tooltipZBits.length;
function decodePin(record){
 const flags=record.slice(pinLayout.tagLength,prefixLength);
 const decode=bits=>[...bits].reduce((value,bit,index)=>value+(flags.includes(bit)?1<<index:0),0);
 const x=decode(pinLayout.xBits);
 const z=decode(pinLayout.zBits);
 const tooltipX=x+pinLayout.tooltipOrigin[0]+decode(pinLayout.tooltipXBits);
 const tooltipCenterZ=z+pinLayout.tooltipOrigin[1]+decode(pinLayout.tooltipZBits);
 return {x,z,tooltipX,tooltipCenterZ,text:record.slice(prefixLength)};
}
test('The dimension overview maps signed X/Z coordinates with north up and east right without mutation',()=>{
 const villages={nw:village('Northwest',-2000,-1000),se:village('Southeast',2000,1000)},before=JSON.stringify(villages);
 const snapshot=mapSnapshot(villages);assert.equal(snapshot.count,2);assert.equal(snapshot.visible,2);
 const a=snapshot.cells.findIndex(c=>c.some(p=>p.id==='nw')),b=snapshot.cells.findIndex(c=>c.some(p=>p.id==='se'));
 assert.ok(a%MAP_COLUMNS<b%MAP_COLUMNS);assert.ok(Math.floor(a/MAP_COLUMNS)<Math.floor(b/MAP_COLUMNS));
 assert.equal(JSON.stringify(villages),before);assert.equal(snapshot.cells.length,MAP_COLUMNS*MAP_ROWS);
});
test('Separate dimensions, preserve raw coordinates, and expose the existing Development calculation',()=>{
 const villages={o:village('Surface',8,10),n:village('Nether',8,10,'minecraft:nether')};
 const s=mapSnapshot(villages,{dimension:'minecraft:nether'},'n');
 assert.deepEqual(points(s).map(p=>p.id),['n']);assert.equal(s.selected.x,8);assert.equal(s.selected.z,10);
 assert.equal(s.selected.development,2);assert.match(mapDetails(s.selected),/Nether\nX 8, Y 64, Z 10\nBiome: Unknown\nDevelopment: 2\nOwner: Unclaimed/);
 assert.equal(s.dimensions.length,2);
});
test('Registry is the only source: creation, rename, removal and world serialization appear on the next snapshot',()=>{
 let saved={a:village('Old name',-10,20)};
 assert.equal(mapSnapshot(saved).count,1);
 saved.a.name='New name';saved.b=village('New settlement',100,200);
 saved=JSON.parse(JSON.stringify(saved));assert.equal(mapSnapshot(saved).count,2);
 assert.ok(points(mapSnapshot(saved)).some(p=>p.name==='New name'));
 delete saved.a;const s=mapSnapshot(saved,{},'a');assert.equal(s.count,1);assert.equal(s.selected,null);
 assert.equal(points(s)[0].id,'b');
});
test('Overlapping settlements get separate pins and a full map spills onto another page',()=>{
 const capacity=MAP_COLUMNS*MAP_ROWS;
 const villages=Object.fromEntries(Array.from({length:capacity+2},(_,i)=>['v'+i,village('Settlement '+i,0,0)]));
 const first=mapSnapshot(villages),second=mapSnapshot(villages,{page:1});
 assert.equal(first.visible,capacity+2);
 assert.equal(first.pageCount,2);
 assert.ok(first.cells.every(cell=>cell.length===1));
 assert.ok(second.cells.every(cell=>cell.length<=1));
 assert.equal(points(second).length,2);
 assert.equal(new Set([...points(first),...points(second)].map(p=>p.id)).size,capacity+2);
});
test('Landmarks sharing a settlement cell move into its tooltip and separate as the map zooms in',()=>{
 const viewport={dimension:'minecraft:overworld',x:0,z:0,span:240};
 const villages={a:village('Home',0,0)};
 const discoveries=[
  {kind:'stronghold',x:5,y:25,z:1},{kind:'trial_chamber',x:4,y:13,z:2},
  {kind:'stronghold',x:5,y:-40,z:2},{kind:'desert_temple',x:20,y:69,z:0},
 ];
 const visible=points(mapSnapshot(villages,viewport,'a',null,discoveries));
 const home=visible.find(p=>p.id==='a');
 assert.equal(visible.length,2);
 assert.equal(home.nearbyPois.length,3);
 assert.equal(visible.find(p=>p.kind==='desert_temple').type,'survey');
 const glyph=name=>MAP_POI_GLYPHS[`textures/ui/frontier/poi_markers/${name}`];
 assert.ok(mapDetails(home).endsWith(`\n§f${glyph('stronghold')} ${glyph('trial_chambers')}`));
 const zoomed=points(mapSnapshot(villages,{...viewport,span:64},'a',null,discoveries));
 assert.equal(zoomed.find(p=>p.id==='a').nearbyPois,undefined);
 assert.equal(zoomed.length,5);
});
test('The nearest settlement in an overlapping cell gets the icon row; spawn and independent landmarks stay separate',()=>{
 const viewport={dimension:'minecraft:overworld',x:0,z:0,span:240};
 const villages={a:village('A',0,0),b:village('B',5,0)};
 const discoveries=[
  {kind:'trial_chamber',x:4,y:25,z:0},
  {kind:'stronghold',x:20,y:25,z:0},{kind:'jungle_temple',x:21,y:68,z:0},
 ];
 const visible=points(mapSnapshot(villages,viewport,'a',{x:4,y:63,z:0},discoveries));
 assert.equal(visible.length,5);
 assert.equal(visible.find(p=>p.id==='a').nearbyPois,undefined);
 assert.equal(visible.find(p=>p.id==='b').nearbyPois[0].kind,'trial_chamber');
 assert.ok(visible.some(p=>p.type==='spawn'));
 assert.deepEqual(visible.filter(p=>p.type==='survey').map(p=>p.kind).sort(),['jungle_temple','stronghold']);
});
test('Charter villages replace nearby vanilla village pins before zoom and province projection',()=>{
 const nearby={kind:'village',x:80,y:90,z:0},distant={kind:'village',x:81,y:90,z:0};
 const villages={a:village('Hilltop',0,0),nether:village('Nether',81,0,'minecraft:nether')};
 const surveyed=[nearby,distant],before=JSON.stringify(surveyed);
 for(const span of [240,1200]){
  const pins=points(mapSnapshot(villages,{dimension:'minecraft:overworld',x:40,z:0,span},'a',null,surveyed));
  assert.deepEqual(pins.filter(pin=>pin.kind==='village').map(pin=>pin.x),[81]);
  assert.equal(pins.find(pin=>pin.id==='a').nearbyPois,undefined,'The duplicate is also absent from the tooltip');
 }
 assert.equal(JSON.stringify(surveyed),before);
 assert.ok(points(mapSnapshot({nether:villages.nether},{dimension:'minecraft:overworld'},null,null,[nearby]))
  .some(pin=>pin.kind==='village'));
 const border=mapSnapshot({a:village('Border Charter',2047,400)},
  {x:2048,z:400,span:8192,provinceViewSpan:8192},'a',null,[{kind:'village',x:2049,y:64,z:400}]);
 assert.deepEqual(points(border).map(pin=>pin.key),['0,0']);
});
test('Empty and invalid locations are safe; zero coordinates and legacy ids remain valid',()=>{
 assert.equal(mapSnapshot({}).count,0);assert.equal(mapDetails(null),'');
 const locations={good:village('Good',0,0),bad:village('Bad',NaN,0),infinite:village('Bad',0,Infinity),missing:{name:'Bad'}};
 assert.deepEqual(settlementPoints(locations).map(p=>p.id),['good']);
 const empty=mapSnapshot(locations,{dimension:'minecraft:the_end'});assert.equal(empty.count,0);assert.equal(empty.visible,0);
 assert.deepEqual(mapOverview([],'minecraft:overworld'),{dimension:'minecraft:overworld',x:0,z:0,span:256});
});
test('Zoom, pan and edge clipping use bounded viewports and correct axes',()=>{
 const v={dimension:'minecraft:overworld',x:0,z:0,span:256};
 assert.equal(moveMap(v,'zoomIn').span,128);assert.equal(moveMap(v,'zoomOut').span,512);
 assert.equal(moveMap({...v,span:MAP_MIN_SPAN},'zoomIn').span,MAP_MIN_SPAN);
 assert.equal(moveMap({...v,span:MAP_MAX_SPAN},'zoomOut').span,MAP_MAX_SPAN);
 assert.equal(moveMap(v,'west').x,-64);assert.equal(moveMap(v,'east').x,64);
 assert.equal(moveMap(v,'north').z,-256/MAP_ASPECT/4);assert.equal(moveMap(v,'south').z,256/MAP_ASPECT/4);
 const villages={edge:village('Edge',128,128/MAP_ASPECT),off:village('Off',129,0)};
 const s=mapSnapshot(villages,v);assert.equal(s.count,2);assert.equal(s.visible,1);assert.equal(s.cells.at(-1)[0].id,'edge');
 assert.equal(mapSnapshot(villages,{span:-1}).viewport.span,MAP_MIN_SPAN);
});
test('Map UI keeps indexed controls and allocates the pin layer from the native form records',async()=>{
 const ui=JSON.parse(await readFile(new URL('../packs/resource/ui/jagsby_frontier/charter.json',import.meta.url)));
 const children=value=>Object.assign({},...(value.controls||[]));
 assert.ok(children(ui.jf_router)['map@jagsby_frontier.jf_settlement_map']);
 const map=children(ui.jf_settlement_map),grid=children(map.grid);
 const waystone=children(ui.jf_waystone);
 assert.deepEqual(map.header_name.offset,waystone.header_name.offset);
 assert.deepEqual(map.header_name.controls,[{'record@jagsby_frontier.jf_data_overview':{collection_index:L.settlementMap.headerName}}]);
 assert.equal(map.header_name.clips_children,true);
 assert.ok(map.header_name.offset[0]+map.header_name.size[0]<=map.provinceLines.offset[0]);
 assert.deepEqual(map.subtitle,{...waystone.subtitle,text:'Map Table',size:[map.header_name.size[0],8]});
 assert.equal(map.title,undefined);
 assert.equal(L.settlementMap.cells,MAP_COLUMNS*MAP_ROWS);assert.deepEqual(map.grid.size,[240,150]);
 const {items:pins}=grid;
 assert.equal(pins.type,'stack_panel');assert.equal(pins.collection_name,'form_buttons');
 assert.deepEqual(pins.size,[240,150]);assert.equal(pins.controls,undefined);
 assert.deepEqual(pins.property_bag,{'#collection_length':0});
 assert.deepEqual(pins.factory,{name:'buttons',control_ids:{button:'jagsby_frontier.jf_map_item_slot'}});
 assert.deepEqual(pins.bindings,[{
  binding_name:'#form_button_contents',binding_name_override:'#collection_length',
 }]);
 assert.deepEqual(ui.jf_map_item_slot.size,[0,0]);
 assert.ok(ui.jf_map_item_slot.bindings.some(b=>b.binding_name==='#form_button_text'&&b.binding_type==='collection'));
 assert.ok(children(ui.jf_map_item_slot).position_z);
 assert.doesNotMatch(JSON.stringify(ui.jf_map_pin),/collection_index|maximum_grid_items/);
 assert.equal(L.settlementMap.poiTravel,undefined);
 assert.equal(L.settlementMap.headerName,L.settlementMap.zTicks.at(-1)+1);
 assert.doesNotMatch(JSON.stringify(ui.jf_settlement_map),/poiTravel/);
 assert.ok(!Object.keys(grid).some(name=>/^cell\d+$/.test(name)));
 for(const [axis,ticks] of [['x',L.settlementMap.xTicks],['z',L.settlementMap.zTicks]]){
  ticks.forEach((index,i)=>{
   const tick=map[axis+'_tick'+i];
   assert.equal(record(tick).collection_index,index);
   const dimension=axis==='x'?0:1;
   const center=tick.offset[dimension]+tick.size[dimension]/2-map.grid.offset[dimension];
   assert.ok(Math.abs(center-grid[axis+i].offset[dimension])<=1);
  });
 }
 const marker=ui.jf_map_pin;assert.equal(marker.$pressed_button_name,undefined);assert.deepEqual(marker.button_mappings,[]);
 assert.equal(marker.hover_enabled,true);assert.equal(marker.focus_enabled,true);
 assert.deepEqual(marker.size,[6,6]);
 assert.equal(marker.use_anchored_offset,undefined);
 const tooltip=ui.jf_map_pin_details;
 const {text}=children(tooltip);
 assert.equal(tooltip.type,'image');
 assert.equal(tooltip.nineslice_size,7);
 assert.equal(text.size[1],'default');
 assert.equal(text.font_type,'unicode');
 assert.deepEqual(text.offset,[6,5]);
 assert.ok(text.bindings.some(b=>b.binding_name==='#form_button_text'&&b.binding_type==='collection'));
 const code=await readFile(new URL('../packs/behavior/scripts/settlement-map.js',import.meta.url),'utf8');
 for(const forbidden of ['runInterval','runTimeout','getBlock','getEntities','setDynamicProperty'])assert.ok(!code.includes(forbidden));
});

test('The dimension overview covers the supported Minecraft coordinate range',()=>{
 const s=mapSnapshot({north:village('Far north',-30000000,-30000000),south:village('Far south',30000000,30000000)});
 assert.equal(s.visible,2);assert.equal(points(s).length,2);
});

test('Map D-pad zoom is gamepad-only, scoped to the zoom controls and keeps native button indices',async()=>{
 const ui=JSON.parse(await readFile(new URL('../packs/resource/ui/jagsby_frontier/charter.json',import.meta.url)));
 const children=value=>Object.assign({},...(value.controls||[])),map=children(ui.jf_settlement_map);
 for(const [action,direction]of [['zoomIn','up'],['zoomOut','down']]){
  const wrapper=children(map.controls)[action];assert.equal(wrapper.controls[0]['record@jagsby_frontier.jf_map_'+action].collection_index,L.settlementMap[action]);
  const button=ui['jf_map_'+action+'@common.button'];
  assert.ok(button.button_mappings.some(m=>m.from_button_id==='button.menu_select'&&m.mapping_type==='pressed'));
  assert.ok(button.button_mappings.some(m=>m.from_button_id==='button.menu_ok'&&m.mapping_type==='focused'));
  assert.deepEqual(button.button_mappings.find(m=>m.from_button_id==='button.menu_'+direction),{
   from_button_id:'button.menu_'+direction,to_button_id:'button.form_button_click',mapping_type:'global',scope:'view',input_mode_condition:'gamepad_and_not_gaze'});
 }
 function check(value,path=''){
  if(!value||typeof value!=='object')return;
  for(const mapping of value.button_mappings||[])if(['button.menu_up','button.menu_down'].includes(mapping.from_button_id)){
   assert.ok(path.startsWith('/jf_map_zoomIn@common.button')||path.startsWith('/jf_map_zoomOut@common.button'),path);
  }
  for(const [key,child]of Object.entries(value))check(child,path+'/'+key);
 }
 check(ui);
});

test('World spawn is projected inside the Overworld viewport without affecting settlement counts or registry',()=>{
 const villages={a:village('A',5000,2000)},before=JSON.stringify(villages);
 const s=mapSnapshot(villages,{},null,{x:-1200,y:70,z:-700});
 assert.equal(s.count,1);assert.equal(s.visible,1);assert.ok(Number.isInteger(s.spawnCell));
 assert.ok(s.bounds.minX<-1200&&s.bounds.maxX>5000);assert.ok(s.bounds.minZ<-700&&s.bounds.maxZ>2000);
 assert.equal(mapSnapshot(villages,{dimension:'minecraft:nether'},null,{x:0,z:0}).spawnCell,null);
 assert.equal(mapSnapshot(villages,{dimension:'minecraft:overworld',x:5000,z:2000,span:64},null,{x:0,z:0}).spawnCell,null);
 assert.equal(mapSnapshot(villages,{},null,{x:NaN,z:0}).spawnCell,null);
 assert.equal(JSON.stringify(villages),before);
 const empty=mapSnapshot({}, {}, null,{x:320,z:-900});assert.equal(empty.count,0);assert.ok(Number.isInteger(empty.spawnCell));
 assert.equal(empty.viewport.x,320);assert.equal(empty.viewport.z,-900);
});

test('Hover data resolves biome and owner',()=>{
 const villages={a:{...village('Home',0,0),biome:'minecraft:birch_forest',owner:{name:'Jagsby',id:'p'}}};
 const p=settlementPoints(villages)[0];
 assert.equal(mapDetails(p),'Home\nX 0, Y 64, Z 0\nBiome: Birch Forest\nDevelopment: 2\nOwner: Jagsby');

});

test('Map drawing fills its rectangle and controls are framed entirely to its left',async()=>{
 const ui=JSON.parse(await readFile(new URL('../packs/resource/ui/jagsby_frontier/charter.json',import.meta.url)));
 const children=v=>Object.assign({},...(v.controls||[])),map=children(ui.jf_settlement_map),grid=children(map.grid);
 assert.deepEqual(map.grid.size,[240,150]);assert.equal(MAP_ASPECT,240/150);
 assert.ok(map.controls.offset[0]+map.controls.size[0]<map.grid.offset[0]);
 for(const child of Object.values(children(map.controls)))if(child.collection_name){
  assert.ok(child.offset[0]>=0&&child.offset[1]>=0);
  assert.ok(child.offset[0]+child.size[0]<=map.controls.size[0]);
  assert.ok(child.offset[1]+child.size[1]<=map.controls.size[1]);
 }
 for(const [name,image]of Object.entries(grid))if(image.type==='image'){
  assert.equal(image.keep_ratio,false,`${name} must not collapse a rectangular image to a square`);
  assert.equal(image.bilinear,false);
 }
 assert.deepEqual(grid.black.size,map.grid.size);
 assert.deepEqual(grid.x1.size,[1,150]);assert.deepEqual(grid.z1.size,[240,1]);
});

test('All 1,000 cells keep their marker positions with centered hover art and one bounded card',async()=>{
 const ui=JSON.parse(await readFile(new URL('../packs/resource/ui/jagsby_frontier/charter.json',import.meta.url)));
 const map=children(ui.jf_settlement_map);
 assert.equal(map.info_dock,undefined);
 assert.deepEqual(ui.jf_map_point_idle.size,[6,6]);
 const marker=ui.jf_map_pin,pinChildren=children(marker);
 assert.deepEqual(Object.keys(pinChildren),[marker.default_control,marker.hover_control]);
 assert.equal(marker.pressed_control,marker.hover_control);
 assert.deepEqual(children(pinChildren[marker.default_control])['art@jagsby_frontier.jf_map_point_idle'],{});
 const hover=children(pinChildren[marker.hover_control]);
 const art=hover.hover_art;
 const tooltip=hover.tooltip;
 const tooltipXStack=children(tooltip).position_x;
 assert.deepEqual(art.size,[16,16]);
 assert.equal(art.anchor_from,'center');
 assert.equal(art.anchor_to,'center');
 assert.deepEqual(art.offset,[0,0]);
 assert.equal(art.texture,ui.jf_map_point_idle.texture);
 for(const image of [ui.jf_map_point_idle,art])for(const suffix of ['texture','texture_file_system']){
  assert.ok(image.bindings.some(binding=>binding.binding_type==='collection'
   &&binding.binding_name==='#form_button_'+suffix&&binding.binding_name_override==='#'+suffix));
 }
 const [width,height]=map.grid.size;
 const [artWidth]=art.size;
 const [tooltipWidth]=ui.jf_map_pin_details.size;
 const zStack=children(ui.jf_map_item_slot).position_z;
 const xStack=children(zStack).position_x;
 assert.equal(xStack.orientation,'horizontal');assert.equal(zStack.orientation,'vertical');
 function stackedPosition(stack,bits,axis,record){
  const spacers=children(stack);
  return [...bits].reduce((size,flag,index)=>{
   const spacer=spacers[`space_${index}`];
   const predicate=spacer.bindings.find(binding=>binding.target_property_name==='#visible');
   assert.ok(predicate.source_property_name.includes(` - '${flag}')`));
   return size+(record.slice(pinLayout.tagLength,prefixLength).includes(flag)?spacer.size[axis]:0);
  },0);
 }
 const point={type:'province',name:'Māroveḱ 🏘',development:24};
 for(let slot=0;slot<L.settlementMap.cells;slot++){
  const record=mapPinRecord(point,slot,L.settlementMap);
  assert.ok(record.startsWith(pinLayout.province));
  const pin=decodePin(record);
  assert.equal(pin.x,slot%MAP_COLUMNS*6);
  assert.equal(pin.z,Math.floor(slot/MAP_COLUMNS)*6);
  assert.equal(stackedPosition(xStack,pinLayout.xBits,0,record),pin.x);
  assert.equal(stackedPosition(zStack,pinLayout.zBits,1,record),pin.z);
  assert.equal(pin.text,mapDetails(point));
  const centerX=pin.x+pinLayout.cellSize/2;
  const right=Math.min(width,centerX+artWidth/2)+pinLayout.tooltipGap;
  const tooltipX=right+tooltipWidth<=width?right:centerX-artWidth/2-tooltipWidth-pinLayout.tooltipGap;
  assert.equal(pin.tooltipX,tooltipX);
  assert.ok(pin.tooltipX>=0&&pin.tooltipX+tooltipWidth<=width);
  const verticalMargin=-pinLayout.tooltipOrigin[1];
  assert.equal(pin.tooltipCenterZ,Math.max(verticalMargin,Math.min(height-verticalMargin,pin.z+3)));
  assert.equal(pin.x+tooltip.offset[0]+stackedPosition(tooltipXStack,pinLayout.tooltipXBits,0,record),pin.tooltipX);
  assert.equal(pin.z+tooltip.offset[1]+stackedPosition(tooltip,pinLayout.tooltipZBits,1,record),pin.tooltipCenterZ);
 }
 assert.equal((JSON.stringify(ui.jf_map_pin).match(/@jagsby_frontier\.jf_map_pin_details/g)||[]).length,1);
 assert.deepEqual(children(children(tooltipXStack).anchor),{'card@jagsby_frontier.jf_map_pin_details':{}});
 assert.equal(ui.jf_map_pin_details.anchor_to,'left_middle');
 assert.equal(ui.jf_map_pin_details.size[1],'100%cm + 10px');
 assert.deepEqual(Object.keys(children(ui.jf_map_pin_details)),['text']);
});

test('Points within the old coarse cell project independently and spawn shares the same axes',()=>{
 const viewport={dimension:'minecraft:overworld',x:0,z:0,span:240};
 const s=mapSnapshot({a:village('A',-39,-14),b:village('B',-20,-8)},viewport,null,{x:-20,y:70,z:-8});
 assert.equal(s.cells[10*MAP_COLUMNS+13][0].id,'a');
 const slot=11*MAP_COLUMNS+16;
 assert.equal(s.cells[slot][0].id,'b');
 assert.notEqual(s.spawnCell,slot);
 const columnDelta=s.spawnCell%MAP_COLUMNS-slot%MAP_COLUMNS;
 const rowDelta=Math.floor(s.spawnCell/MAP_COLUMNS)-Math.floor(slot/MAP_COLUMNS);
 assert.equal(Math.abs(columnDelta)+Math.abs(rowDelta),1);
 assert.equal(mapDetails(s.cells[s.spawnCell][0]),'World spawn\nX -20, Y 70, Z -8');
});

test('Map charter settlements share the Village artwork, and world spawn keeps its own icon',async()=>{
 for(const power of [0,20,50,100,200]){
  const p=settlementPoints({a:{...village('A',0,0),census:{realmPowerTenths:power}}})[0];
  assert.equal(p.texture,'textures/ui/frontier/poi_markers/village');
 }
 const s=mapSnapshot({}, {}, null,{x:-10.2,y:75,z:20.8});
 assert.equal(mapDetails(s.spawn),'World spawn\nX -10.2, Y 75, Z 20.8');
 for(const art of ['map_markers/world_spawn','poi_markers/village']){
  const data=await readFile(new URL('../packs/resource/textures/ui/frontier/'+art+'.png',import.meta.url));
  assert.equal(data.readUInt32BE(16),64);assert.equal(data.readUInt32BE(20),64);
 }
});

test('Province borders align to signed multiples of 2,048 and the overview frames the charter province',async()=>{
 assert.deepEqual(provinceLinePixels(-4096,4096,240),[0,60,120,180,239]);
 assert.deepEqual(provinceLinePixels(-3072,3072,240),[40,120,200]);
 assert.deepEqual(provinceLinePixels(100,200,240),[]);
 const wide=provinceLinePixels(-30000000,30000000,240);
 assert.ok(wide.length>1&&wide.length<=31);
 assert.ok(wide.slice(1).every((pixel,index)=>pixel-wide[index]>=7));
 const s=mapSnapshot({a:village('A',-100,300)}, {},'a');
 assert.ok(s.bounds.minX<-2048&&s.bounds.maxX>0);
 assert.ok(s.bounds.minZ<0&&s.bounds.maxZ>2048);
 const lines=mapProvinceLines(s,240,150);
 assert.ok(lines.some(({axis})=>axis==='x'));assert.ok(lines.some(({axis})=>axis==='z'));
 for(const {axis,pixel} of lines){
  const {x,z}=decodePin(mapLineRecord('province',axis,pixel,L.settlementMap));
  assert.deepEqual([x,z],axis==='x'?[pixel,0]:[0,pixel]);
 }
});

test('Zone lines trace clipped squares with a single image per row or column',async()=>{
 const layout=L.settlementMap;
 const view={x:0,z:0,span:9600,showZones:true,showProvinces:false};
 const snapshot=mapSnapshot({},view);
 const edges=mapZoneEdges(snapshot);
 assert.deepEqual(edges.find(edge=>edge.axis==='x'&&edge.line===10),{axis:'x',line:10,start:3,end:23});
 assert.deepEqual(edges.find(edge=>edge.axis==='x'&&edge.line===30),{axis:'x',line:30,start:3,end:23});
 assert.deepEqual(edges.find(edge=>edge.axis==='z'&&edge.line===3),{axis:'z',line:3,start:10,end:30});
 assert.deepEqual(edges.find(edge=>edge.axis==='z'&&edge.line===23),{axis:'z',line:23,start:10,end:30});
 assert.deepEqual(mapProvinceLines(snapshot,layout.width,layout.height),[]);
 const clipped=mapZoneEdges(mapSnapshot({},{...view,x:2400,span:200}));
 assert.deepEqual(clipped,[{axis:'x',line:20,start:0,end:MAP_ROWS}]);
 const veryWide=mapZoneEdges(mapSnapshot({},{...view,span:MAP_MAX_SPAN}));
 assert.equal(new Set(veryWide.map(edge=>edge.axis+edge.line)).size,veryWide.length);
 assert.deepEqual(mapZoneEdges(mapSnapshot({},{...view,dimension:'minecraft:nether'})),[]);
 const ui=JSON.parse(await readFile(new URL('../packs/resource/ui/jagsby_frontier/charter.json',import.meta.url)));
 const map=children(ui.jf_settlement_map);
 const y=children(ui.jf_map_item_slot).position_z;
 const layers=children(children(children(y).position_x).art);
 for(const [axis,pixel] of [['x',60],['z',18],['x',239],['z',149]]){
  const record=mapLineRecord('zone',axis,pixel,layout);
  const {x,z}=decodePin(record);
  assert.deepEqual([x,z],axis==='x'?[pixel,0]:[0,pixel]);
  const art=layers['zone_'+axis];
  assert.ok(art.bindings.some(b=>b.binding_name==='#form_button_texture'&&b.binding_name_override==='#texture'));
  assert.ok(art.bindings.some(b=>b.target_property_name==='#visible'&&b.source_property_name.includes(pinLayout.lines.zone[axis])));
 }
 for(const key of ['provinceLines','zoneLines']){
  assert.equal(record(map[key]).collection_index,layout[key]);
  const button=ui['jf_map_'+key+'@common.button'];
  assert.equal(button.$pressed_button_name,'button.form_button_click');
  assert.ok(button.bindings.some(b=>b.target_property_name==='#enabled'&&b.source_property_name.includes('#form_button_text')));
 }
});

test('One zoom-out step switches Overworld pins to province centers',()=>{
 const villages={capital:village('Harbor',-2048,0),local:village('South Gate',-11,1),east:village('East',5,90)};
 const provinces={'-1,0':{name:'West Reach',capitalId:'capital'}};
 const detail=mapSnapshot(villages,{},'capital',null,[],provinces);
 const capital=points(detail).find(point=>point.id==='capital');
 assert.equal(capital.texture,'textures/ui/frontier/poi_markers/capital');
 assert.match(mapDetails(capital),/Capital of West Reach/);
 assert.equal(points(detail).find(point=>point.id==='local').texture,'textures/ui/frontier/poi_markers/village');
 const wide=mapSnapshot(villages,moveMap(detail.viewport,'zoomOut'),'capital',null,[],provinces);
 assert.equal(wide.viewport.span,detail.viewport.span*2);
 assert.equal(wide.provinceView,true);
 assert.deepEqual(points(wide).map(({x,z,name})=>[x,z,name]),[
  [-1024,1024,'West Reach'],
  [1024,1024,'Alderwatch'],
 ]);
 assert.equal(mapDetails(points(wide)[0]),'West Reach\nCapital: Harbor\nCombined Development: 4');
 const wider=moveMap(wide.viewport,'zoomOut');
 assert.equal(mapSnapshot(villages,moveMap(wider,'zoomIn')).provinceView,true);
 assert.equal(mapSnapshot(villages,moveMap(wide.viewport,'zoomIn')).provinceView,false);
 const nether=mapSnapshot({fort:village('Fort',0,0,'minecraft:nether')},
  moveMap({dimension:'minecraft:nether',x:0,z:0,span:256},'zoomOut'));
 assert.equal(nether.provinceView,false);
 assert.equal(points(nether)[0].name,'Fort');
});

test('Province art uses the projected pixel within its pin cell, including hover',async()=>{
 const view=moveMap({dimension:'minecraft:overworld',x:1000,z:1000,span:1200},'zoomOut');
 const snapshot=mapSnapshot({a:village('A',20,20)},view);
 const point=points(snapshot)[0];
 assert.equal(point.texture,'textures/ui/frontier/province_pins/2_5');
 const slot=snapshot.cells.findIndex(cell=>cell.length);
 const ui=JSON.parse(await readFile(new URL('../packs/resource/ui/jagsby_frontier/charter.json',import.meta.url)));
 const pin=children(ui.jf_map_pin);
 const position=decodePin(mapPinRecord(point,slot,L.settlementMap));
 assert.deepEqual([position.x,position.z],[120,72]);
 assert.deepEqual(children(pin.idle)['province_art@jagsby_frontier.jf_map_province_idle'],{});
 assert.deepEqual(children(pin.info)['province_art@jagsby_frontier.jf_map_province_hover'],{});
 for(const [name,size,uv] of [['idle',12,0],['hover',22,48]]){
  const art=ui['jf_map_province_'+name];
  assert.deepEqual(art.uv,[uv,0]);
  assert.deepEqual(art.uv_size,[size*4,size*4]);
  assert.deepEqual(art.offset,[(6-size)/2,(6-size)/2]);
  assert.ok(art.bindings.some(b=>b.target_property_name==='#visible'&&b.source_property_name.includes(pinLayout.province)));
  assert.ok(art.bindings.some(b=>b.binding_name==='#form_button_texture'&&b.binding_name_override==='#texture'));
 }
});

test('Province icons require a settlement or surveyed landmark, and Development counts all province settlements',()=>{
 const view=moveMap({dimension:'minecraft:overworld',x:4096,z:1024,span:7000},'zoomOut');
 const villages={
  a:{...village('Capital',20,10),developmentValue:1075},
  b:{...village('Nearby',2047,2047),developmentValue:199},
  nether:{...village('Nether',10,10,'minecraft:nether'),developmentValue:5000},
 };
 const saved={'0,0':{name:'Riverlands',capitalId:'a'},'3,0':{name:'Empty Province'}};
 const surveyed=[{kind:'stronghold',x:50,y:20,z:50},{kind:'stronghold',x:2200,y:20,z:30}];
 const spawn={x:4300,y:64,z:0};
 const visible=points(mapSnapshot(villages,view,'a',spawn,surveyed,saved));
 assert.deepEqual(visible.map(({key})=>key),['0,0','1,0']);
 assert.equal(mapDetails(visible[0]),'Riverlands\nCapital: Capital\nCombined Development: 11');
 assert.equal(mapDetails(visible[1]),'Greyford\nCapital: None\nCombined Development: 0');
 // A settlement outside the viewport still contributes to its visible province.
 const tight={...view,x:1000,z:1000,span:1000,provinceViewSpan:1000};
 const province=points(mapSnapshot(villages,tight,'a',spawn,surveyed,saved))[0];
 assert.equal(province.development,11);
});

test('Standard province names repeat by coordinates and saved names take priority',()=>{
 const names=['Alderwatch','Greyford','Flintmarch','Bracken Vale','Foxmere','Stonecross','Westreach','Iron Hollow'];
 const state={villages:{}};
 for(let i=-8;i<9;i++){
  const x=i*2048;
  state.villages.a=village('A',x,0);
  const standard=names[(i+8)%8];
  assert.equal(capitalStatus(state,'a','p').province.name,standard);
  state.villages.a.location.x=x+2047;
  assert.equal(capitalStatus(state,'a','p').province.name,standard);
 }
 state.villages.a=village('A',0,-1);
 assert.equal(capitalStatus(state,'a','p').province.name,'Stonecross');
 state.villages.a.location.z=2048;
 assert.equal(capitalStatus(state,'a','p').province.name,'Bracken Vale');
 const owner={id:'p',name:'Owner'};
 state.villages.a={...village('A',-1,0),owner,developmentValue:1000};
 assert.equal(designateCapital(state,'a','p'),'');
 assert.equal(capitalStatus(state,'a','p').province.name,'Iron Hollow');
 state.provinces['-1,0'].name='Custom Name';
 updateProvinceCapitalId(state,'a');
 assert.equal(capitalStatus(state,'a','p').province.name,'Custom Name');
});

test('Province centers sharing a cell paginate without moving either icon',()=>{
 const villages={a:village('A',1,1),b:village('B',3000,1)};
 const view=moveMap({dimension:'minecraft:overworld',x:0,z:0,span:100000},'zoomOut');
 const one=mapSnapshot(villages,view),two=mapSnapshot(villages,{...view,page:1});
 assert.equal(one.pageCount,2);
 assert.equal(one.cells.findIndex(cell=>cell.length),two.cells.findIndex(cell=>cell.length));
 assert.deepEqual([points(one)[0].x,points(two)[0].x],[1024,3072]);
});

test('Capital identity follows legacy charter migration and the province name survives removal',()=>{
 const old='-1,64,-1',canonical='minecraft:overworld|'+old;
 const owner={id:'p',name:'Owner'};
 const capital={...village('Capital',-1,-1),owner,developmentValue:1000};
 const state={villages:{[old]:capital},provinces:{'-1,-1':{name:'West Reach',capitalId:old}}};
 updateProvinceCapitalId(state,old,canonical);
 state.villages[canonical]=capital;
 delete state.villages[old];
 assert.equal(capitalStatus(state,canonical,'p').canRename,true);
 updateProvinceCapitalId(state,canonical);
 delete state.villages[canonical];
 assert.deepEqual(state.provinces['-1,-1'],{name:'West Reach'});
 state.villages.next={...capital,name:'Next'};
 assert.equal(designateCapital(state,'next','other'),'Only the settlement owner can designate it as capital.');
 assert.equal(designateCapital(state,'next','p'),'');
 assert.deepEqual(state.provinces['-1,-1'],{name:'West Reach',capitalId:'next'});
});

test('Province browsing includes the charter, player position and owned settlements and counts every resident settlement',()=>{
 const owner={id:'p',name:'Owner'};
 const player={...village('Player',2300,0),id:owner.id,dimension:{id:'minecraft:overworld'}};
 const state={villages:{
  home:village('Home',2047,0),
  remote:{...village('Capital',4200,0),owner,developmentValue:1000},
  neighbor:{...village('Neighbor',4205,0),owner:{id:'q',name:'Other Owner'},developmentValue:1800},
  lonely:village('Lonely',7000,0),
  nether:{...village('Nether',8000,0),owner,dimension:'minecraft:nether'},
 }};
 assert.equal(designateCapital(state,'remote','p'),'');
 const home=browseProvinces(state,'home',player);
 assert.equal(home.province.key,'0,0');
 assert.deepEqual(home.options.map(p=>p.key),['0,0','1,0','2,0']);
 const remote=browseProvinces(state,'home',player,'2,0');
 assert.equal(remote.province.key,'2,0');
 assert.deepEqual(remote.settlements.map(row=>[row.village.name,row.development,row.capital]),
  [['Capital',10,true],['Neighbor',18,false]]);
 assert.equal(remote.combinedDevelopment,28);
 assert.equal(browseProvinces(state,'home',player,'3,0').province.key,'0,0');
 assert.deepEqual(browseProvinces(state,'home',player,'1,0').settlements,[]);
});

test('Province shading clips to the viewport and follows the capital owner independently of the lines',async()=>{
 const state={villages:{
  a:{...village('West',-10,1),owner:{id:'p'}},
  b:{...village('East',10,-1),owner:{id:'q'}},
  unclaimed:village('Unclaimed',15,15),
 },provinces:{'-1,0':{capitalId:'a'},'0,-1':{capitalId:'b'},'0,0':{capitalId:'unclaimed'},'2,2':{capitalId:'a'}}};
 const layout=L.settlementMap;
 const colors={p:2,q:5};
 const fills=(view)=>mapProvinceFills(mapSnapshot(state.villages,view),state,id=>colors[id],layout.width,layout.height);
 assert.deepEqual(fills({x:0,z:0,span:4096,showProvinces:false}),[
  {x:0,z:75,width:120,height:75,color:2},
  {x:120,z:0,width:120,height:75,color:5},
 ]);
 assert.deepEqual(fills({dimension:'minecraft:nether'}),[]);
 state.villages.a.owner=state.villages.b.owner;
 const [full]=fills({x:-1000,z:768,span:512});
 assert.deepEqual(full,{x:0,z:0,width:240,height:150,color:5});
 const fill=mapProvinceFillRecord(full,layout);
 const decode=bits=>[...bits].reduce((sum,bit,index)=>sum+(fill.includes(bit)?1<<index:0),0);
 assert.ok(fill.startsWith(layout.item.fill));
 assert.equal(decode(layout.item.tooltipXBits)+1,240);
 assert.equal(decode(layout.item.fillHeightBits)+1,150);
 const ui=JSON.parse(await readFile(new URL('../packs/resource/ui/jagsby_frontier/charter.json',import.meta.url)));
 const shade=children(ui.jf_map_province_fill).shade;
 const grid=children(children(ui.jf_settlement_map).grid);
 assert.deepEqual(shade.size,['100%sm','100%sm']);
 assert.ok(grid.border.layer<grid.black.layer,'The gray border backing stays behind the dark map');
 assert.ok(grid.black.layer<shade.layer&&shade.layer<grid.x0.layer);
 assert.notEqual(ui.jf_map_province_fill.type,'button');
});

test('Province cards apply research colors to the current and next unlock, including patrol roster changes',()=>{
 const province={capital:{}};
 const {travel,patrols}=provincePerkText(province,18);
 assert.match(travel,/§bTier I§r §7→§r §aTier II · Dev 25§r/);
 assert.match(travel,/§b0％§r §7→§r §a30％§r/);
 assert.match(patrols,/§b3 Swordsmen§r\n§a\+1 Arbalist§r/);
 assert.match(provincePerkText(province,40).patrols,/§a−1 Swordsman, \+1 Horse Lancer§r/);
 assert.ok(!provincePerkText(province,50).travel.includes('§a'));
 assert.ok(!provincePerkText(province,50).patrols.includes('§a'));
 assert.match(provincePerkText({},50).travel,/Requires a capital/);
 assert.match(provincePerkText({},50).patrols,/Requires a capital/);
});
