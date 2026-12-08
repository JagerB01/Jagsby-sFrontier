import { BlockTypes, system } from '@minecraft/server';

system.beforeEvents.startup.subscribe(({blockComponentRegistry})=>{
 blockComponentRegistry.registerCustomComponent('rev:report_frontier_landmark',{
  onTick({block}){
   const {dimension,location}=block;
   if(dimension.id!=='minecraft:overworld'||!BlockTypes.get('jagsby_frontier:village_charter'))return;
   const {x,y,z}=location;
   const [player]=dimension.getPlayers({location:{x:x+0.5,y:y+0.5,z:z+0.5},maxDistance:48,closest:1});
   if(!player)return;
   // Frontier removes the marker after its registry write. A marker that
   // could not be saved will receive another native tick and try again.
   system.sendScriptEvent('jagsby_frontier:habitations_discovery',JSON.stringify({x,y,z}));
  },
 });
});
