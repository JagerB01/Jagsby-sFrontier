import { GUARD_COLORS } from './guard-color-palette.js';
import { GUARD_HORSE, isFrontierGuard } from './frontier-guards.js';
import { bindTownPost, nearestTownPost } from './town-guard-posts.js';

export { GUARD_COLORS };
const OWNER = 'jagsby_frontier:guard_owner';
const HEADBAND = 'jagsby_frontier:headband';
const DIMENSIONS = ['overworld', 'nether', 'the_end'];
const ROLES = ['swordsman', 'arbalist', 'lancer', 'juggernaut', 'guard_horse'];
const HORSE_RIDERS = new Map([
  [GUARD_HORSE, 'jagsby_frontier:horse_lancer'],
  ['jagsby_frontier:town_guard_horse', 'jagsby_frontier:town_horse_lancer'],
]);
const EGGS = new Map([...ROLES, ...ROLES.map(role => `town_${role}`)].map(role =>
  [`jagsby_frontier:${role}_team_egg`, `jagsby_frontier:${role}`]));
const OFFSETS = {
  Up: [0, 1, 0], Down: [0, -1, 0],
  North: [0, 0, -1], South: [0, 0, 1],
  East: [1, 0, 0], West: [-1, 0, 0],
};

const COLORS_KEY = 'jagsby_frontier:diplomacy_colors';
const LEGACY_COLOR_PREFIX = 'jagsby_frontier:player_color:';
const colorRegistries = new WeakMap();
const validColor = index => Number.isInteger(index) && index >= 0 && index < GUARD_COLORS.length;

export function guardColorOwners(world) {
  let owners = colorRegistries.get(world);
  if (owners) return owners;
  const saved = world.getDynamicProperty(COLORS_KEY);
  if (typeof saved === 'string') {
    const registry = JSON.parse(saved);
    if (Array.isArray(registry)) {
      owners = Array.from({length: GUARD_COLORS.length}, (_, index) => index ? registry[index] ?? null : null);
      colorRegistries.set(world, owners);
      return owners;
    }
  }

  // Older saves allowed shared colors. Resolve each collision once in stable
  // player ID order, including players who are offline.
  owners = Array(GUARD_COLORS.length).fill(null);
  const keys = world.getDynamicPropertyIds?.() ?? [];
  for (const key of keys.filter(key => key.startsWith(LEGACY_COLOR_PREFIX)).sort()) {
    const color = world.getDynamicProperty(key);
    if (validColor(color) && color !== 0 && !owners[color]) owners[color] = key.slice(LEGACY_COLOR_PREFIX.length);
  }
  colorRegistries.set(world, owners);
  return owners;
}

export function playerGuardColor(world, id) {
  return Math.max(0, guardColorOwners(world).indexOf(id));
}

export function setGuardOwner(guard, id) {
  guard.setDynamicProperty(OWNER, id);
}

export function refreshGuardColor(world, guard) {
  const owner = guard.getDynamicProperty(OWNER);
  guard.setProperty(HEADBAND, owner ? playerGuardColor(world, owner) : 0);
}

export function selectGuardColor(world, id, index) {
  if (!validColor(index)) return false;
  const owners = guardColorOwners(world);
  if (index && owners[index] && owners[index] !== id) return false;
  const previous = Math.max(0, owners.indexOf(id));
  if (previous === index) return true;
  const next = owners.slice();
  if (previous) next[previous] = null;
  if (index) next[index] = id;
  world.setDynamicProperty(COLORS_KEY, JSON.stringify(next));
  colorRegistries.set(world, next);
  for (const name of DIMENSIONS) {
    for (const guard of world.getDimension(name).getEntities({families: ['frontier_guard']})) {
      if (guard.isValid && isFrontierGuard(guard) && guard.getDynamicProperty(OWNER) === id) {
        guard.setProperty(HEADBAND, index);
      }
    }
  }
  return true;
}

export function spawnGuard(dimension, type, position, entities) {
  const rider = HORSE_RIDERS.get(type);
  if (!rider) {
    const guard = dimension.spawnEntity(type, position);
    entities.push(guard);
    return guard;
  }
  const mount = dimension.spawnEntity(type, position, {spawnEvent: 'jagsby_frontier:spawn_empty'});
  entities.push(mount);
  const guard = dimension.spawnEntity(rider, position, {spawnEvent: 'mn:spawn_as_rider'});
  entities.push(guard);
  if (!mount.getComponent('minecraft:rideable')?.addRider(guard)) throw Error('Could not seat the Horse Lancer');
  return guard;
}

export function handleGuardEgg(event, schedule, villages) {
  const egg = event.itemStack?.typeId;
  const type = EGGS.get(egg);
  if (!type) return;
  event.cancel = true;
  if (event.isFirstEvent === false) return;
  const offset = OFFSETS[event.blockFace];
  if (!offset) return;
  const {player, block} = event;
  const {dimension, location} = block;
  const feet = {x: location.x + offset[0], y: location.y + offset[1], z: location.z + offset[2]};
  const pos = {x: feet.x + 0.5, y: feet.y, z: feet.z + 0.5};
  const slotIndex = player.selectedSlotIndex;
  schedule(() => {
    if (!player.isValid || player.dimension.id !== dimension.id || player.selectedSlotIndex !== slotIndex) return;
    const mode = player.getGameMode();
    if (mode === 'Spectator') return;
    const inventory = player.getComponent('minecraft:inventory')?.container;
    const item = inventory?.getItem(slotIndex);
    if (item?.typeId !== egg) return;

    const entities = [];
    try {
      let post;
      if (type.startsWith('jagsby_frontier:town_')) {
        post = nearestTownPost(villages(), dimension.id, pos);
        if (!post) {
          player.sendMessage('Place Town Guards within 80 blocks of a Village Charter.');
          return;
        }
      }
      // Find room for the two-block-tall guard or mounted rider.
      const rider = HORSE_RIDERS.get(type);
      const headroom = rider ? 4 : 2;
      for (let dy = 0; dy < headroom; dy++) {
        if (!dimension.getBlock({...feet, y: feet.y + dy})?.isAir) {
          player.sendMessage('Find an open spot for the Frontier guard.');
          return;
        }
      }
      const guard = spawnGuard(dimension, type, pos, entities);
      if (post) for (const entity of entities) bindTownPost(entity, post);
      setGuardOwner(guard, player.id);
      if (mode !== 'Creative') {
        if (item.amount > 1) {
          item.amount--;
          inventory.setItem(slotIndex, item);
        } else inventory.setItem(slotIndex, undefined);
      }
    } catch (error) {
      for (const entity of entities.reverse()) if (entity.isValid) entity.remove();
      console.warn(`Frontier guard egg: ${error}`);
      player.sendMessage('The Frontier guard could not spawn.');
    }
  });
}
