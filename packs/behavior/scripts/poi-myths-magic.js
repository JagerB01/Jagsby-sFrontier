// Landmark signatures measured from Myths & Magic 1.0.19's Overworld templates.
// Prefer blocks left in place by its world generation processors and mob scripts.
export const MYTHS_MAGIC_BLOCK = 'mm:sparkling_crystal_block';

export const MYTHS_MAGIC_LANDMARKS = {
 abandoned_graves:{name:'Abandoned Graves',icon:'trail_ruins',spacing:24},
 altercult_lair:{name:'Altercult Lair',icon:'cultist_lair',spacing:64},
 arid_remnants:{name:'Arid Remnants',icon:'desert_well',spacing:48},
 coven_ruins:{name:'Coven Ruins',icon:'swamp_hut',spacing:48},
 polar_dungeon:{name:'Polar Dungeon',icon:'hanging_dungeon',spacing:96,verticalSpacing:128},
 sanctuary:{name:'Sanctuary',icon:'lords_domain',spacing:64},
 scrubel_treasure_pile:{name:'Scrubel Treasure Pile',icon:'buried_treasure',spacing:24},
 sparkling_geode:{name:'Sparkling Geode',icon:'end_mine',spacing:24},
 sparkling_tower:{name:'Sparkling Tower',icon:'arcane_tower',spacing:64},
 tower_ruin:{name:'Tower Ruin',icon:'illager_outpost',spacing:32},
};

export const MYTHS_MAGIC_PATTERNS = [
 ['abandoned_graves','cobbled_deepslate_slab',[
  [2,0,0,'cobbled_deepslate_slab'],[0,-1,0,'cobbled_deepslate'],[2,-1,0,'cobbled_deepslate'],
  [-3,-1,2,'cobbled_deepslate_slab'],
 ]],
 ['altercult_lair','waxed_exposed_copper_bars',[
  [1,0,-1,'waxed_exposed_copper_bars'],[1,0,1,'waxed_exposed_copper_bars'],
  [2,0,0,'waxed_exposed_copper_bars'],[0,0,-1,'granite'],
 ]],
 ['arid_remnants','mm:soul_brazier',[
  [0,0,-4,'mm:arid_sandstone_tile_wall'],[0,1,-4,'mm:arid_sandstone_tile_wall'],
  [-4,0,1,'mm:arid_sandstone_slab'],
 ]],
 ['coven_ruins','mm:brazier',[
  [-1,0,0,'stone_brick_wall'],[0,0,3,'mm:brazier'],[0,1,-2,'dark_oak_fence'],
 ]],
 // The surface entrance and the main room can be visible on separate surveys.
 ['polar_dungeon','oxidized_copper_bars',[
  [0,-1,-1,'chiseled_stone_bricks'],[0,1,-1,'stone_brick_wall'],
  [0,0,4,'oxidized_copper_bars'],[0,-2,4,'mm:snowy_stone_bricks'],
 ]],
 ['polar_dungeon','mm:permafrost_icicle',[
  [0,0,1,'mm:chiseled_calcite_bricks'],[1,0,0,'mm:snowy_stone_bricks'],
  [1,1,0,'mm:snowy_stone_brick_slab'],
 ]],
 ['sanctuary','mm:chiseled_arid_sandstone_tile',[
  [-1,0,-1,'black_glazed_terracotta'],[1,0,1,'black_glazed_terracotta'],
  [-1,0,1,'black_glazed_terracotta'],[1,0,-1,'black_glazed_terracotta'],
  [2,0,0,'mm:arid_sandstone'],
 ]],
 ['scrubel_treasure_pile','mm:scrubel_treasure_pile',[[0,-1,0,'mm:arid_dirt']]],
 ['sparkling_geode','mm:sparkling_crystal_block',[
  [0,1,0,'mm:sparkling_crystal_block'],[0,2,0,'mm:sparkling_crystal_block'],
  [0,0,-1,'cobbled_deepslate_slab'],[0,-2,0,'deepslate'],
 ]],
 ['sparkling_tower','mm:sparkling_lantern',[
  [0,-1,0,'spruce_fence'],[0,0,4,'mm:sparkling_lantern'],[0,-1,4,'spruce_fence'],[-2,0,0,'dark_oak_trapdoor'],
 ]],
 ['sparkling_tower','mm:spell_manager',[
  [0,-1,0,'dark_oak_planks'],[-1,0,0,'dark_oak_slab'],[1,0,0,'dark_oak_slab'],[0,0,2,'tuff_wall'],
 ]],
 // Both the short and tall ruins use the same corner.
 ['tower_ruin','mm:snowy_stone_brick_slab',[
  [0,0,1,'stone_brick_wall'],[0,1,1,'stone_brick_wall'],
  [1,0,0,'stone_brick_wall'],[1,0,1,'mm:snowy_stone_bricks'],
 ]],
];
