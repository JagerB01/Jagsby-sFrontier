// Block offsets measured from Habitations templates. The 1.0.5 rules recognize
// permanent blocks after jigsaw generation and after the spawners disappear.
export const HABITATIONS_BLOCK = 'rev:vindicator_miner_spawner';
export const HABITATIONS_LANDMARK_BLOCK = 'rev:frontier_landmark';
export const HABITATIONS_LANDMARK_STATE = 'rev:landmark_kind';
export const HABITATIONS_LANDMARK_KINDS = ['illager_hamlet','illager_camp','illager_outpost','illager_stronghold','illager_mine'];

// The same plaza is used by both cobbled and illager hamlets. Only the
// surrounding illager buildings can confirm that this bell is a hostile site.
export const HABITATIONS_HAMLET_BELL = [
 [-1,-1,0,'iron_bars'],[2,-1,0,'iron_bars'],[-1,0,0,'cobblestone_wall'],[2,1,0,'polished_andesite_slab'],
];

export const HABITATIONS_PATTERNS = [
 // Illager hamlet houses, animal shelter, fishery and market.
 ['illager_hamlet','dark_oak_shelf',[
  [-3,1,2,'brown_carpet'],[1,0,-1,'cobbled_deepslate_wall'],[0,-1,1,'black_wool'],[1,-1,0,'black_wool'],
 ]],
 ['illager_hamlet','dark_oak_shelf',[
  [0,-1,1,'deepslate'],[0,0,1,'campfire'],[0,-2,-1,'light_gray_wool_slab'],[1,-3,-2,'gray_wool'],
 ]],
 ['illager_hamlet','cobbled_deepslate_wall',[
  [4,-1,-2,'reeds'],[0,-1,0,'cobbled_deepslate_wall'],[0,0,1,'iron_chain'],[-1,0,0,'spruce_stairs'],
 ]],
 ['illager_hamlet','cobbled_deepslate_wall',[
  [1,0,-1,'cobbled_deepslate_double_slab'],[0,0,-1,'cobbled_deepslate_slab'],[3,0,-2,'gray_wool_stairs'],[2,0,-1,'gray_wool_stairs'],
 ]],
 ['illager_hamlet','cobbled_deepslate_wall',[
  [0,0,1,'loom'],[-2,0,2,'cobbled_deepslate_wall'],[2,2,0,'light_gray_wool_slab'],[2,3,-1,'gray_wool'],
 ]],
 // Small and wild camps share three tent designs, all with the same lantern rig.
 ['illager_camp','iron_chain',[
  [0,-1,0,'lantern'],[0,0,-3,'dark_oak_trapdoor'],[0,0,3,'dark_oak_trapdoor'],[0,0,2,'iron_chain'],
 ]],
 // Camp town center, wild camp center and legacy small-camp variants.
 ['illager_camp','wall_banner',[
  [1,3,-2,'blue_carpet'],[-1,3,-2,'blue_carpet'],[4,0,-1,'white_stained_glass_pane'],[-4,0,-2,'smooth_stone_double_slab'],
 ]],
 ['illager_camp','infested_cobblestone',[
  [-1,1,2,'stripped_spruce_log'],[0,1,3,'stone_bricks'],[-1,2,5,'iron_bars'],
 ]],
 ['illager_camp','campfire',[
  [0,0,-1,'dark_oak_shelf'],[0,-1,-3,'mossy_cobblestone'],[0,-1,-4,'stone_stairs'],
 ]],
 ['illager_camp','campfire',[
  [0,-1,0,'cobblestone'],[-1,-1,0,'grass_path'],[-2,0,2,'chest'],
 ]],
 ['illager_camp','campfire',[
  [-1,0,0,'dark_oak_shelf'],[0,-1,0,'cobblestone'],[3,0,1,'barrel'],
 ]],
 // Watchpost and watchtower.
 ['illager_outpost','infested_cobblestone',[
  [0,0,1,'stripped_spruce_log'],[-1,2,0,'dark_oak_shelf'],[-1,2,2,'iron_chain'],[1,5,0,'dark_oak_stairs'],
 ]],
 ['illager_outpost','wall_banner',[
  [0,0,-1,'stripped_spruce_log'],[-1,0,-1,'dark_oak_fence'],[0,1,1,'spruce_trapdoor'],[-1,1,1,'dark_oak_log'],
 ]],
 ['illager_outpost','dark_oak_shelf',[
  [-1,0,0,'brown_carpet'],[1,2,1,'wall_banner'],[0,-2,-1,'infested_cobblestone'],[-1,-2,0,'infested_cobblestone'],
 ]],
 ['illager_outpost','wall_banner',[
  [0,0,-3,'wall_banner'],[0,1,2,'campfire'],[0,1,-1,'spruce_trapdoor'],[-1,0,0,'stripped_dark_oak_log'],
 ]],
 // Castle clues avoid the stone bricks and planks changed by its processor.
 ['illager_stronghold','wall_banner',[
  [2,0,-1,'candle'],[3,0,-3,'wall_banner'],[1,2,0,'polished_deepslate_wall'],[1,-1,0,'deepslate_tiles'],
 ]],
 ['illager_stronghold','wall_banner',[
  [-2,0,-1,'sea_pickle'],[-1,0,1,'deepslate_brick_wall'],[0,0,1,'wall_banner'],[-2,-2,0,'polished_andesite_slab'],
 ]],
 ['illager_stronghold','dark_oak_shelf',[
  [-1,-3,0,'pale_moss_carpet'],[-2,-3,-2,'pale_moss_carpet'],[0,-3,0,'gray_carpet'],[-3,0,-1,'cobblestone_wall'],
 ]],
 // Older fortress and castle clues.
 ['illager_stronghold','rev:vindicator_minor_spawner',[
  [0,0,-1,'deepslate_tiles'],[0,1,-1,'deepslate_bricks'],[-1,0,-2,'polished_deepslate_wall'],[2,-1,-2,'spruce_shelf'],
 ]],
 ['illager_stronghold','wall_banner',[
  [0,1,0,'iron_bars'],[1,0,0,'stone_bricks'],[-2,0,-1,'andesite_wall'],
 ]],
 ['illager_stronghold','iron_chain',[
  [-1,-3,0,'smooth_stone_slab'],[-4,0,0,'stone_bricks'],[-1,-4,0,'iron_bars'],[4,4,-1,'deepslate_bricks'],
 ]],
 // The mine entrance and the chamber at the bottom of its shaft.
 ['illager_mine','polished_deepslate_slab',[
  [-1,-1,-1,'spruce_pressure_plate'],[0,-1,0,'oxidized_copper_chain'],[-1,-1,0,'spruce_trapdoor'],[-1,-1,1,'spruce_slab'],
 ]],
 ['illager_mine','spruce_shelf',[
  [2,0,4,'diorite_stairs'],[1,2,0,'oxidized_copper_lantern'],[-1,-1,0,'stripped_dark_oak_log'],[-1,0,1,'spruce_shelf'],
 ]],
];
