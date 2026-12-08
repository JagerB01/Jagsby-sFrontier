import { development } from './settlement-economy.js';
import { settlementName } from './settlement-overview.js';
import { ECONOMY_CONFIG } from './economy-config.js';
import { researchComparison, researchPercent } from './local-research.js';

export const PROVINCE_SIZE = 2048;
export const CAPITAL_DEVELOPMENT = 10;
const STANDARD_PROVINCE_NAMES = [
  'Alderwatch', 'Greyford', 'Flintmarch', 'Bracken Vale',
  'Foxmere', 'Stonecross', 'Westreach', 'Iron Hollow',
];
const TRAVEL_THRESHOLDS = [0, 25, 50];
const PATROL_TIERS = [
  {threshold: 15, swordsman: 3},
  {threshold: 20, swordsman: 3, arbalist: 1},
  {threshold: 30, swordsman: 2, juggernaut: 1, arbalist: 1},
  {threshold: 40, swordsman: 1, juggernaut: 2, arbalist: 1},
  {threshold: 50, horse_lancer: 1, juggernaut: 2, arbalist: 1},
];
const PATROL_ROLE_NAMES = {
  swordsman: ['Swordsman', 'Swordsmen'], arbalist: ['Arbalist', 'Arbalists'],
  juggernaut: ['Juggernaut', 'Juggernauts'], horse_lancer: ['Horse Lancer', 'Horse Lancers'],
};
const TIER_NAMES = ['I', 'II', 'III', 'IV', 'V'];

export function provinceAt(location, dimension) {
  if (dimension !== 'minecraft:overworld' || !Number.isFinite(location?.x) || !Number.isFinite(location?.z)) return null;
  const column = Math.floor(location.x / PROVINCE_SIZE);
  const row = Math.floor(location.z / PROVINCE_SIZE);
  const west = column * PROVINCE_SIZE;
  const north = row * PROVINCE_SIZE;
  return {key: `${column},${row}`, west, north, x: west + PROVINCE_SIZE / 2, z: north + PROVINCE_SIZE / 2};
}

export function provinceInfo(state, province) {
  const record = state.provinces?.[province.key];
  const capital = record?.capitalId ? state.villages[record.capitalId] : null;
  const capitalId = provinceAt(capital?.location, capital?.dimension)?.key === province.key ? record.capitalId : null;
  // Stagger the name sequence across rows so adjacent provinces use different names.
  const offset = (province.west + 3 * province.north) / PROVINCE_SIZE;
  const count = STANDARD_PROVINCE_NAMES.length;
  const index = ((offset % count) + count) % count;
  const name = record?.name || STANDARD_PROVINCE_NAMES[index];
  return {...province, name, capitalId, capital: capitalId ? capital : null};
}

export function provinceDevelopment(villages) {
  const totals = new Map();
  for (const village of Object.values(villages)) {
    const province = provinceAt(village?.location, village?.dimension);
    if (province) totals.set(province.key, (totals.get(province.key) ?? 0) + development(village));
  }
  return totals;
}

export function browseProvinces(state, villageId, player, selectedKey) {
  const charter = state.villages[villageId];
  const options = new Map();
  const add = province => {
    if (province && !options.has(province.key)) options.set(province.key, provinceInfo(state, province));
  };
  add(provinceAt(charter?.location, charter?.dimension));
  add(provinceAt(player.location, player.dimension?.id));
  const settlements = Object.values(state.villages);
  for (const village of settlements) {
    if (village.owner?.id === player.id) add(provinceAt(village.location, village.dimension));
  }
  const province = options.get(selectedKey) ?? options.values().next().value;
  const rows = province ? settlements.filter(village =>
    provinceAt(village.location, village.dimension)?.key === province.key
  ).map(village => ({
    village,
    development: development(village),
    capital: village === province.capital,
  })).sort((a, b) => Number(b.capital) - Number(a.capital) ||
    b.development - a.development || a.village.name.localeCompare(b.village.name)) : [];
  return {
    province,
    options: [...options.values()],
    settlements: rows,
    combinedDevelopment: rows.reduce((sum, row) => sum + row.development, 0),
  };
}

export function provincialPatrolTier(province, combinedDevelopment) {
  return province.capital ? PATROL_TIERS.filter(({threshold}) => combinedDevelopment >= threshold).length : 0;
}

export function provincialPatrolRoles(tier) {
  const {threshold, ...roles} = PATROL_TIERS[tier - 1];
  return Object.entries(roles);
}

export function provincialTravelTier(province, combinedDevelopment) {
  return province.capital ? TRAVEL_THRESHOLDS.filter(n => combinedDevelopment >= n).length : 0;
}

export function provincePerkText(province, combinedDevelopment) {
  const travelTier = provincialTravelTier(province, combinedDevelopment);
  const patrolTier = provincialPatrolTier(province, combinedDevelopment);
  const tierName = tier => tier ? `Tier ${TIER_NAMES[tier - 1]}` : 'Locked';
  const travelNext = TRAVEL_THRESHOLDS[travelTier];
  const patrolNext = PATROL_TIERS[patrolTier]?.threshold;
  const compareTiers = (tier, threshold) => {
    const next = threshold === undefined ? null : tierName(tier + 1) + (threshold ? ` · Dev ${threshold}` : '');
    return researchComparison(tierName(tier), next, next !== null);
  };
  const discount = tier => researchPercent((1 - ECONOMY_CONFIG.roads.foodCostMultipliers[tier]) * 100);
  const capitalRequirement = 'Requires a capital';
  const describeRole = (role, count) => `${count} ${PATROL_ROLE_NAMES[role][Number(count > 1)]}`;
  const current = patrolTier ? provincialPatrolRoles(patrolTier) : [];
  const next = patrolNext === undefined ? [] : provincialPatrolRoles(patrolTier + 1);
  const currentCounts = Object.fromEntries(current), nextCounts = Object.fromEntries(next);
  const changes = next.length ? Object.keys(PATROL_ROLE_NAMES).flatMap(role => {
    const change = (nextCounts[role] ?? 0) - (currentCounts[role] ?? 0);
    return change ? [`${change > 0 ? '+' : '−'}${describeRole(role, Math.abs(change))}`] : [];
  }) : [];
  const roster = current.map(([role, count]) => describeRole(role, count));
  const rosterLines = roster.length > 2 ? [roster.slice(0, 2).join(', '), roster[2]] : [roster.join(', ')];
  return {
    travel: [
      compareTiers(travelTier, travelNext),
      travelTier
        ? `Food discount ${researchComparison(discount(travelTier), travelNext === undefined ? null : discount(travelTier + 1), travelNext !== undefined)}`
        : capitalRequirement,
      'Capital Map Table → POIs',
    ].join('\n'),
    patrols: [
      compareTiers(patrolTier, patrolNext),
      ...rosterLines.filter(Boolean).map(line => `§b${line}§r`),
      !province.capital ? capitalRequirement : '',
      changes.length ? `§a${changes.join(', ')}§r` : '',
    ].filter(Boolean).join('\n'),
  };
}

export function capitalStatus(state, villageId, playerId) {
  const village = state.villages[villageId];
  const province = provinceAt(village?.location, village?.dimension);
  if (!province) return {reason: 'Provinces are in the Overworld.'};
  const info = provinceInfo(state, province);
  const ownsSettlement = Boolean(village.owner && village.owner.id === playerId);
  const isCapital = info.capitalId === villageId;
  const level = development(village);
  let reason = '';
  if (isCapital) reason = ownsSettlement ? 'This settlement is the capital.' : 'Only the capital owner can rename the province.';
  else if (info.capital) reason = 'This province already has a capital.';
  else if (!ownsSettlement) reason = 'Only the settlement owner can designate it as capital.';
  else if (level < CAPITAL_DEVELOPMENT) reason = `Requires Development ${CAPITAL_DEVELOPMENT} (currently ${level}).`;
  return {province: info, reason, canDesignate: !reason, canRename: isCapital && ownsSettlement};
}

export function designateCapital(state, villageId, playerId) {
  const status = capitalStatus(state, villageId, playerId);
  if (!status.canDesignate) return status.reason;
  const key = status.province.key;
  state.provinces ??= {};
  state.provinces[key] = {...state.provinces[key], capitalId: villageId};
  return '';
}

export function renameProvince(state, villageId, playerId, value) {
  const {province, canRename} = capitalStatus(state, villageId, playerId);
  if (!canRename) return 'Only the capital owner can rename the province.';
  const name = settlementName(value);
  if (!name) return 'Use 1–24 characters, without line breaks or formatting codes.';
  state.provinces[province.key].name = name;
  return '';
}

export function updateProvinceCapitalId(state, villageId, replacementId) {
  const village = state.villages[villageId];
  const province = provinceAt(village?.location, village?.dimension);
  const record = province && state.provinces?.[province.key];
  if (record?.capitalId !== villageId) return;
  if (replacementId) record.capitalId = replacementId;
  else delete record.capitalId;
}
