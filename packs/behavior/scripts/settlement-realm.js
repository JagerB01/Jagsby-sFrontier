import { settlementTier } from "./settlement-tiers.js";
import { development, connectionKey } from "./settlement-economy.js";

export function ownerName(village) { return village.owner?.name || "Unclaimed"; }
export function ownerRecord(player) { return {id: player.id, name: player.name || "Unknown player"}; }
export function claimSettlement(state, id, player) {
  const village = state.villages[id];
  if (!village || village.owner) return false;
  village.owner = ownerRecord(player);
  return true;
}

export function directoryRoadState(source,target,roads={}) {
 if(!source)return {canEstablish:false,status:'Open a charter'};
 if(source.id===target.id)return {canEstablish:false,status:'Here'};
 if(source.dimension!==target.dimension)return {canEstablish:false,status:'Different\ndimension'};
 const matches=r=>(r.from===source.id&&r.to===target.id)||(r.to===source.id&&r.from===target.id);
 const canonical=connectionKey(source.id,target.id);
 const roadId=roads[canonical]?canonical:Object.keys(roads).find(id=>matches(roads[id]));
 const road=roads[roadId];
 const sendRoadId=road?.level&&source.roads?roadId:undefined;
 if(road?.targetLevel)return {canEstablish:false,status:road.paused?'Paused':'Building',sendRoadId};
 if(road?.level)return {canEstablish:false,status:'Connected',sendRoadId};
 if(!source.roads)return {canEstablish:false,status:'Requires\nRoads I'};
 return {canEstablish:true,status:''};
}
export function settlementDirectory(villages, player, requestedPage = 0, mine = false, source=null, roads={}) {
 const settlements=Object.values(villages).filter(v=>!mine||v.owner?.id===player.id).sort((a,b)=>a.name.localeCompare(b.name));
 const rows=settlements.map(target=>{
  const sameDimension=source?.dimension===target.dimension;
  const distance=sameDimension?Math.hypot(target.location.x-source.location.x,target.location.z-source.location.z):null;
  const road=directoryRoadState(source,target,roads);
  return {id:target.id,name:target.name,owner:ownerName(target),ownerId:target.owner?.id,icon:settlementTier(target.census).iconTexture,
   coordinates:`${Math.floor(target.location.x)}, ${Math.floor(target.location.y)}, ${Math.floor(target.location.z)}`,
   distance, distanceText:sameDimension?`${Math.round(distance)} blocks`:target.dimension.replace('minecraft:',''),
   development:development(target),canEstablishRoad:road.canEstablish,roadStatus:road.status,sendRoadId:road.sendRoadId};
 });
 return {count:settlements.length,rows,empty:mine?'You do not own any settlements yet.':'No settlements registered.'};
}

function menuField(value, width) {
 let text='',remaining=width;
 for(const character of String(value??'')){
  const point=character.codePointAt(0);
  const bytes=point<=0x7f?1:point<=0x7ff?2:point<=0xffff?3:4;
  if(bytes>remaining)break;
  text+=character;
  remaining-=bytes;
 }
 // Formatting resets fill most padding without widening the visible text.
 return text+'§r'.repeat(Math.floor(remaining/3))+' '.repeat(remaining%3);
}

export function waystoneRowRecord(layout,scope,fields,action,roadTexture) {
 const tier=roadTexture?.split('/').pop();
 const code=layout.roadTiers.indexOf(tier)+1;
 return layout.tags[scope]+code+(action?'1':'0')+
  layout.fieldWidths.map((width,index)=>menuField(fields[index],width)).join('');
}
