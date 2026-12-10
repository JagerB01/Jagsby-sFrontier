// Read-only projection of registered POIs. Settlement persistence belongs to the
// existing world registry; viewport/selection belong only to the current form.
import { development } from './settlement-economy.js';
import { biomeName } from './settlement-overview.js';
import { ownerName } from './settlement-realm.js';
import { toMapPoi } from './poi-survey.js';
import { CENSUS_RADIUS } from './village-census.js';
import { DISTANCE_STEP, ZONE_LEVELS } from './global-research.js';
import { PROVINCE_SIZE, provinceAt, provinceDevelopment, provinceInfo } from './provinces.js';
export const MAP_COLUMNS=40, MAP_ROWS=25, MAP_ASPECT=MAP_COLUMNS/MAP_ROWS;
export const MAP_MIN_SPAN=64, MAP_MAX_SPAN=200000000;
export const MAP_FIT_SPAN=2*PROVINCE_SIZE;
export {PROVINCE_SIZE};
const CELL_PIXELS=6;
export const MAP_POI_GLYPHS=Object.fromEntries([
 'village','trial_chambers','ancient_city','desert_temple','jungle_temple','stronghold',
 'ocean_monument','trail_ruins','illager_mine','illager_camp','illager_outpost','illager_stronghold',
 'pillager_outpost','cultist_lair','desert_well','swamp_hut','hanging_dungeon','lords_domain',
 'buried_treasure','end_mine','arcane_tower',
].map((texture,index)=>[`textures/ui/frontier/poi_markers/${texture}`,String.fromCodePoint(0xF7D0+index)]));
const finite=n=>typeof n==='number'&&Number.isFinite(n);
export function settlementPoints(villages={}) {
 return Object.entries(villages).filter(([,v])=>v&&finite(v.location?.x)&&finite(v.location?.z)&&typeof v.dimension==='string').map(([id,v])=>({
  id,type:'settlement',name:String(v.name||'Unnamed settlement'),dimension:v.dimension,
  texture:'textures/ui/frontier/poi_markers/village',
  x:v.location.x,y:finite(v.location.y)?v.location.y:null,z:v.location.z,development:development(v),biome:biomeName(v.biome),owner:ownerName(v)
 })).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
export function mapOverview(points,dimension,provinceAnchor) {
 const inDimension=points.filter(p=>p.dimension===dimension);
 if(!inDimension.length)return {dimension,x:0,z:0,span:256};
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(const p of inDimension){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);}
 const province=provinceAt(provinceAnchor,dimension);
 if(province){
  const {west,north}=province;
  minX=Math.min(minX,west);maxX=Math.max(maxX,west+PROVINCE_SIZE);
  minZ=Math.min(minZ,north);maxZ=Math.max(maxZ,north+PROVINCE_SIZE);
 }
 return {dimension,x:(minX+maxX)/2,z:(minZ+maxZ)/2,span:Math.min(MAP_MAX_SPAN,Math.max(256,(maxX-minX)*1.2,(maxZ-minZ)*MAP_ASPECT*1.2))};
}
export function provinceLinePixels(min,max,pixels){
 const span=max-min;
 // Keep wide views readable by retaining a power-of-two subset of real borders.
 const stride=PROVINCE_SIZE*2**Math.max(0,Math.ceil(Math.log2(8*span/(pixels*PROVINCE_SIZE))));
 const lines=[];
 for(let at=Math.ceil(min/stride)*stride;at<=max;at+=stride){
  lines.push(Math.max(0,Math.min(pixels-1,Math.round((at-min)/span*pixels))));
 }
 return lines;
}
// Square zone rings are centered on the Overworld origin. The UI draws their
// clipped edges on the same six-pixel lattice used to place POI pins.
export function mapZoneEdges({viewport,bounds:{minX,maxX,minZ,maxZ}}){
 if(viewport.dimension!=='minecraft:overworld'||!viewport.showZones)return [];
 const edges=new Map();
 const project=(at,min,max,cells)=>Math.round((at-min)/(max-min)*cells);
 function edge(axis,at,radius,min,max,alongMin,alongMax,acrossCells,alongCells){
  if(at<min||at>max||radius<=alongMin||-radius>=alongMax)return;
  const line=project(at,min,max,acrossCells);
  const start=project(Math.max(-radius,alongMin),alongMin,alongMax,alongCells);
  const end=project(Math.min(radius,alongMax),alongMin,alongMax,alongCells);
  if(start>=end)return;
  const key=axis+line,previous=edges.get(key);
  // All these squares share an origin. Where their projected edges land
  // on the same column or row, their projected spans are nested.
  if(!previous||end-start>previous.end-previous.start)edges.set(key,{axis,line,start,end});
 }
 for(const level of ZONE_LEVELS.slice(1)){
  const radius=level*DISTANCE_STEP;
  for(const at of [-radius,radius]){
   edge('x',at,radius,minX,maxX,minZ,maxZ,MAP_COLUMNS,MAP_ROWS);
   edge('z',at,radius,minZ,maxZ,minX,maxX,MAP_ROWS,MAP_COLUMNS);
  }
 }
 return [...edges.values()];
}
export function mapProvinceLines({viewport,bounds},width,height){
 if(viewport.dimension!=='minecraft:overworld'||!viewport.showProvinces)return [];
 const {minX,maxX,minZ,maxZ}=bounds;
 return [
  ...provinceLinePixels(minX,maxX,width).map(pixel=>({axis:'x',pixel})),
  ...provinceLinePixels(minZ,maxZ,height).map(pixel=>({axis:'z',pixel})),
 ];
}
export function mapProvinceFills({viewport,bounds},state,colorFor,width,height){
 if(viewport.dimension!=='minecraft:overworld')return [];
 const {minX,maxX,minZ,maxZ}=bounds;
 const x=at=>Math.max(0,Math.min(width,Math.round((at-minX)/(maxX-minX)*width)));
 const z=at=>Math.max(0,Math.min(height,Math.round((at-minZ)/(maxZ-minZ)*height)));
 const fills=[];
 for(const record of Object.values(state.provinces??{})){
  const capital=state.villages[record?.capitalId];
  if(!capital?.owner?.id)continue;
  const province=provinceAt(capital.location,capital.dimension);
  if(!province||state.provinces[province.key]!==record)continue;
  const left=x(province.west),top=z(province.north);
  const right=x(province.west+PROVINCE_SIZE),bottom=z(province.north+PROVINCE_SIZE);
  if(left<right&&top<bottom)fills.push({
   x:left,z:top,width:right-left,height:bottom-top,color:colorFor(capital.owner.id),
  });
 }
 return fills;
}
function provincePoints(points,state) {
 const provinces=new Map();
 const developmentByProvince=provinceDevelopment(state.villages);
 for(const point of points){
  const province=provinceAt(point,point.dimension);
  if(!province||provinces.has(province.key))continue;
  const info=provinceInfo(state,province);
  provinces.set(province.key,{...province,id:province.key,type:'province',name:info.name,capital:info.capital?.name,
   dimension:point.dimension,development:developmentByProvince.get(province.key)??0});
 }
 return [...provinces.values()].sort((a,b)=>a.z-b.z||a.x-b.x);
}
export function mapSnapshot(villages,requested={},selectedId=null,spawnLocation=null,surveyed=[],provinces={}) {
 const points=settlementPoints(villages);
 const state={villages,provinces};
 for(const point of points){
  const province=provinceAt(point,point.dimension);
  const info=province&&provinceInfo(state,province);
  if(info?.capitalId===point.id){
   point.provinceName=info.name;
   point.texture='textures/ui/frontier/poi_markers/capital';
  }
 }
 const spawn=finite(spawnLocation?.x)&&finite(spawnLocation?.z)?{id:'world-spawn',type:'spawn',dimension:'minecraft:overworld',name:'World spawn',texture:'textures/ui/frontier/map_markers/world_spawn',x:spawnLocation.x,y:finite(spawnLocation.y)?spawnLocation.y:null,z:spawnLocation.z}:null;
 // A bell inside a Charter's survey area represents that settlement.
 // Resolve the duplicate before drawing province markers or grouping pins.
 const landmarks=surveyed.map(toMapPoi).filter(point=>point.kind!=='village'||!points.some(charter=>
  charter.dimension===point.dimension&&Math.hypot(charter.x-point.x,charter.z-point.z)<=CENSUS_RADIUS));
 const pois=[...points,...landmarks];
 const mapPoints=spawn?[...pois,spawn]:pois;
 const dimensions=[...new Set(mapPoints.map(p=>p.dimension))].sort();
 const dimension=typeof requested.dimension==='string'?requested.dimension:dimensions[0]||'minecraft:overworld';
 if(!dimensions.includes(dimension))dimensions.push(dimension);
 const selected=points.find(p=>p.id===selectedId&&p.dimension===dimension)||null;
 const overview=finite(requested.x)&&finite(requested.z)&&finite(requested.span)
  ?requested:mapOverview(mapPoints,dimension,selected);
 const viewport={dimension,x:finite(requested.x)?requested.x:overview.x,z:finite(requested.z)?requested.z:overview.z,
  span:finite(requested.span)?Math.min(MAP_MAX_SPAN,Math.max(MAP_MIN_SPAN,requested.span)):overview.span,
  showProvinces:requested.showProvinces??true,showZones:requested.showZones??false,
  provinceViewSpan:requested.provinceViewSpan};
 const width=viewport.span,height=width/MAP_ASPECT;
 const bounds={minX:viewport.x-width/2,maxX:viewport.x+width/2,minZ:viewport.z-height/2,maxZ:viewport.z+height/2};
 const cells=Array.from({length:MAP_COLUMNS*MAP_ROWS},()=>[]);
 const projectPixel=point=>{
  if(point.dimension!==dimension||point.x<bounds.minX||point.x>bounds.maxX||point.z<bounds.minZ||point.z>bounds.maxZ)return null;
  return [
   Math.min(MAP_COLUMNS*CELL_PIXELS-1,Math.floor((point.x-bounds.minX)/width*(MAP_COLUMNS*CELL_PIXELS))),
   Math.min(MAP_ROWS*CELL_PIXELS-1,Math.floor((point.z-bounds.minZ)/height*(MAP_ROWS*CELL_PIXELS))),
  ];
 };
 const pinCell=([x,z])=>Math.floor(z/CELL_PIXELS)*MAP_COLUMNS+Math.floor(x/CELL_PIXELS);
 const project=point=>{const pixel=projectPixel(point);return pixel&&pinCell(pixel);};
 const count=points.filter(point=>point.dimension===dimension).length;
 const visible=points.filter(point=>project(point)!==null).length;
 const provinceView=dimension==='minecraft:overworld'&&finite(viewport.provinceViewSpan)&&width>=viewport.provinceViewSpan;
 let page=Number.isInteger(requested.page)?Math.max(0,requested.page):0;
 if(provinceView){
  // Never displace a province marker. Centers sharing a map cell are shown
  // on different pages, each at the cell that contains the actual center.
  for(const point of provincePoints(pois,state)){
   const pixel=projectPixel(point);
   if(!pixel)continue;
   const [x,z]=pixel;
   point.texture=`textures/ui/frontier/province_pins/${x%CELL_PIXELS}_${z%CELL_PIXELS}`;
   cells[pinCell(pixel)].push(point);
  }
  const pageCount=Math.max(1,...cells.map(cell=>cell.length));
  page=Math.min(page,pageCount-1);
  return {viewport,bounds,cells:cells.map(cell=>cell.slice(page,page+1)),dimensions,count,visible,spawn,
   spawnCell:null,page,pageCount,selected,provinceView};
 }
 const projected=[];
 const settlementsByCell=new Map();
 for(const point of mapPoints){
  const slot=project(point);
  if(slot===null)continue;
  const settlements=settlementsByCell.get(slot);
  if(point.type==='settlement'){
   if(settlements)settlements.push(point);
   else settlementsByCell.set(slot,[point]);
  }else if(point.type==='survey'&&settlements){
   const distance=village=>(point.x-village.x)**2+(point.z-village.z)**2;
   const nearest=settlements.reduce((first,village)=>distance(village)<distance(first)?village:first);
   (nearest.nearbyPois??=[]).push(point);
   continue;
  }
  projected.push({point,slot});
 }
 const pageCount=Math.max(1,Math.ceil(projected.length/cells.length));
 page=Math.min(page,pageCount-1);
 const displaced=[];
 for(const entry of projected.slice(page*cells.length,(page+1)*cells.length)){
  if(cells[entry.slot].length)displaced.push(entry);
  else cells[entry.slot].push(entry.point);
 }
 // Reserve each unoccupied projected cell before moving overlapping pins.
 for(const {point,slot} of displaced){
  const column=slot%MAP_COLUMNS,row=Math.floor(slot/MAP_COLUMNS);
  let closest=-1,best=Infinity;
  for(let i=0;i<cells.length;i++){
   if(cells[i].length)continue;
   const distance=(i%MAP_COLUMNS-column)**2+(Math.floor(i/MAP_COLUMNS)-row)**2;
   if(distance<best){closest=i;best=distance;}
  }
  cells[closest].push(point);
 }
 const spawnIndex=cells.findIndex(cell=>cell[0]?.type==='spawn');
 return {viewport,bounds,cells,dimensions,count,visible,spawn,spawnCell:spawnIndex<0?null:spawnIndex,page,pageCount,selected,provinceView};
}
export function moveMap(viewport,action){
 const next={...viewport};
 if(action==='zoomIn'){
  next.span=Math.max(MAP_MIN_SPAN,next.span/2);
  if(next.span<next.provinceViewSpan)delete next.provinceViewSpan;
 }
 if(action==='zoomOut'){
  next.span=Math.min(MAP_MAX_SPAN,next.span*2);
  // Keep province markers through further zoom steps until the player
  // zooms back in past the step where they first appeared.
  if(next.dimension==='minecraft:overworld')next.provinceViewSpan??=next.span;
 }
 if(action==='west')next.x-=next.span/4;
 if(action==='east')next.x+=next.span/4;
 if(action==='north')next.z-=next.span/MAP_ASPECT/4;
 if(action==='south')next.z+=next.span/MAP_ASPECT/4;
 return next;
}
function coordinates(point){
 return `X ${point.x}, Y ${point.y??'?'}, Z ${point.z}`;
}

// Spacers in the native factory read these flags to place each map item.
function positionFlags(value,names){
 return [...names].map((name,index)=>value & (1<<index)?name:'_').join('');
}

export function mapPinRecord(point,cell,layout){
 const {xBits,zBits,tooltipXBits,tooltipZBits,cellSize,artSize,tooltipWidth,tooltipGap,tooltipOrigin}=layout.item;
 const col=cell%layout.columns,row=Math.floor(cell/layout.columns);
 const x=col*cellSize,z=row*cellSize;
 const pinCenterX=x+cellSize/2;
 const right=Math.min(layout.width,pinCenterX+artSize/2)+tooltipGap;
 const tooltipX=right+tooltipWidth<=layout.width?right:pinCenterX-artSize/2-tooltipWidth-tooltipGap;
 const margin=-tooltipOrigin[1];
 const tooltipCenterZ=Math.max(margin,Math.min(layout.height-margin,z+cellSize/2));
 const flags=positionFlags(x,xBits)+positionFlags(z,zBits)
  +positionFlags(tooltipX-x-tooltipOrigin[0],tooltipXBits)
  +positionFlags(tooltipCenterZ-z-tooltipOrigin[1],tooltipZBits);
 return (point.type==='province'?layout.item.province:layout.item.point)+flags+mapDetails(point);
}

export function mapLineRecord(kind,axis,pixel,{item}){
 return item.lines[kind][axis]+positionFlags(axis==='x'?pixel:0,item.xBits)
  +positionFlags(axis==='z'?pixel:0,item.zBits)
  +'_'.repeat(item.tooltipXBits.length+item.tooltipZBits.length);
}

export function mapProvinceFillRecord(fill,{item}){
 return item.fill+positionFlags(fill.x,item.xBits)+positionFlags(fill.z,item.zBits)
  +positionFlags(fill.width-1,item.tooltipXBits)+positionFlags(fill.height-1,item.fillHeightBits);
}

export function mapDetails(point){
 if(!point)return '';
 if(point.type==='province')return `${point.name}\nCapital: ${point.capital||'None'}\nCombined Development: ${point.development}`;
 if(point.type==='spawn')return `World spawn\n${coordinates(point)}`;
 if(point.type==='survey')return `${point.name}\n${coordinates(point)}`;
 const icons=new Set(point.nearbyPois?.map(poi=>MAP_POI_GLYPHS[poi.texture]).filter(Boolean));
 return `${point.name}\n${coordinates(point)}\nBiome: ${point.biome}\nDevelopment: ${point.development}\nOwner: ${point.owner}`+
  (point.provinceName?`\nCapital of ${point.provinceName}`:'')+
  (icons.size?`\n§f${[...icons].join(' ')}`:'');
}
