import type { Planet } from './cards';
import type { BuildItem, ShipType } from './state';

export type Track = 'drives' | 'arms' | 'industry';

export type TechId =
  | 'ionDrive'
  | 'supplyRelays'
  | 'courierDrives'
  | 'fusionDrive'
  | 'deepSpaceLogistics'
  | 'warpDrive'
  | 'subspaceComms'
  | 'defenseBattery'
  | 'cruiser'
  | 'heavyBattery'
  | 'dreadnought'
  | 'fortress'
  | 'fireControl'
  | 'hardenedHulls'
  | 'planetaryShield'
  | 'pressureDomes'
  | 'hydroponics'
  | 'heavyIndustry'
  | 'arcologies'
  | 'automatedIndustry';

export interface Tech {
  readonly id: TechId;
  readonly name: string;
  readonly track: Track;
  readonly level: number;
  readonly cost: number;
  readonly summary: string;
  readonly requires?: TechId;
  readonly discount?: { readonly after: TechId; readonly cost: number };
}

const tech = (t: Tech): Tech => t;

export const TECHS: Readonly<Record<TechId, Tech>> = {
  ionDrive: tech({
    id: 'ionDrive',
    name: 'Ion Drive',
    track: 'drives',
    level: 1,
    cost: 30,
    summary: 'Speed 3',
  }),
  supplyRelays: tech({
    id: 'supplyRelays',
    name: 'Supply Relays',
    track: 'drives',
    level: 1,
    cost: 15,
    summary: 'Supply range 12',
  }),
  courierDrives: tech({
    id: 'courierDrives',
    name: 'Courier Drives',
    track: 'drives',
    level: 1,
    cost: 10,
    summary: 'Scout-only fleets +1 speed',
  }),
  fusionDrive: tech({
    id: 'fusionDrive',
    name: 'Fusion Drive',
    track: 'drives',
    level: 2,
    cost: 60,
    summary: 'Speed 4',
    discount: { after: 'ionDrive', cost: 45 },
  }),
  deepSpaceLogistics: tech({
    id: 'deepSpaceLogistics',
    name: 'Deep Space Logistics',
    track: 'drives',
    level: 2,
    cost: 40,
    summary: 'Unlimited supply range',
    requires: 'ionDrive',
  }),
  warpDrive: tech({
    id: 'warpDrive',
    name: 'Warp Drive',
    track: 'drives',
    level: 3,
    cost: 100,
    summary: 'Speed 6',
    discount: { after: 'fusionDrive', cost: 75 },
  }),
  subspaceComms: tech({
    id: 'subspaceComms',
    name: 'Subspace Comms',
    track: 'drives',
    level: 3,
    cost: 50,
    summary: 'Fleets in deep space take orders',
  }),
  defenseBattery: tech({
    id: 'defenseBattery',
    name: 'Defense Battery',
    track: 'arms',
    level: 1,
    cost: 15,
    summary: 'Build light colony defenses',
  }),
  cruiser: tech({
    id: 'cruiser',
    name: 'Cruiser',
    track: 'arms',
    level: 1,
    cost: 30,
    summary: 'Build medium warships',
  }),
  heavyBattery: tech({
    id: 'heavyBattery',
    name: 'Heavy Battery',
    track: 'arms',
    level: 2,
    cost: 40,
    summary: 'Build medium colony defenses',
    discount: { after: 'defenseBattery', cost: 30 },
  }),
  dreadnought: tech({
    id: 'dreadnought',
    name: 'Dreadnought',
    track: 'arms',
    level: 2,
    cost: 70,
    summary: 'Build heavy warships',
    requires: 'heavyIndustry',
    discount: { after: 'cruiser', cost: 55 },
  }),
  fortress: tech({
    id: 'fortress',
    name: 'Fortress',
    track: 'arms',
    level: 3,
    cost: 80,
    summary: 'Build heavy colony defenses',
    requires: 'heavyIndustry',
  }),
  fireControl: tech({
    id: 'fireControl',
    name: 'Fire Control',
    track: 'arms',
    level: 3,
    cost: 60,
    summary: 'Warships fire again after a miss',
  }),
  hardenedHulls: tech({
    id: 'hardenedHulls',
    name: 'Hardened Hulls',
    track: 'arms',
    level: 4,
    cost: 80,
    summary: 'Half of hits on your ships fail, unless the shooter has Fire Control',
  }),
  planetaryShield: tech({
    id: 'planetaryShield',
    name: 'Planetary Shield',
    track: 'arms',
    level: 4,
    cost: 100,
    summary: 'Build colony shields',
  }),
  pressureDomes: tech({
    id: 'pressureDomes',
    name: 'Pressure Domes',
    track: 'industry',
    level: 1,
    cost: 20,
    summary: 'Settle Barren worlds',
  }),
  hydroponics: tech({
    id: 'hydroponics',
    name: 'Hydroponics',
    track: 'industry',
    level: 1,
    cost: 40,
    summary: 'Population caps +25%',
  }),
  heavyIndustry: tech({
    id: 'heavyIndustry',
    name: 'Heavy Industry',
    track: 'industry',
    level: 2,
    cost: 50,
    summary: '2 Industry per population',
  }),
  arcologies: tech({
    id: 'arcologies',
    name: 'Arcologies',
    track: 'industry',
    level: 2,
    cost: 60,
    summary: 'Population caps +50%',
    discount: { after: 'hydroponics', cost: 45 },
  }),
  automatedIndustry: tech({
    id: 'automatedIndustry',
    name: 'Automated Industry',
    track: 'industry',
    level: 3,
    cost: 80,
    summary: 'No Industry cap',
  }),
};

export const TECH_IDS = Object.keys(TECHS) as TechId[];

export type Payments = Readonly<Partial<Record<TechId, number>>>;

export interface Research {
  readonly owned: readonly TechId[];
  readonly progress: Payments;
}

export const NO_RESEARCH: Research = { owned: [], progress: {} };

export const has = (research: Research, id: TechId): boolean => research.owned.includes(id);

export const techCost = (research: Research, id: TechId): number => {
  const { cost, discount } = TECHS[id];
  return discount && has(research, discount.after) ? discount.cost : cost;
};

export const remainingCost = (research: Research, id: TechId): number =>
  Math.max(0, techCost(research, id) - (research.progress[id] ?? 0));

export const researchBlocker = (research: Research, id: TechId): string | null => {
  const t = TECHS[id];
  if (has(research, id)) return `${t.name} is already researched`;
  if (
    t.level > 1 &&
    !research.owned.some((o) => TECHS[o].track === t.track && TECHS[o].level === t.level - 1)
  ) {
    return `${t.name} needs a level ${t.level - 1} ${t.track} technology first`;
  }
  if (t.requires && !has(research, t.requires))
    return `${t.name} needs ${TECHS[t.requires].name} first`;
  return null;
};

export const payResearch = (
  research: Research,
  payments: readonly Payments[],
): { research: Research; completed: TechId[] } => {
  const progress: Partial<Record<TechId, number>> = { ...research.progress };
  for (const paid of payments) {
    for (const id of Object.keys(paid) as TechId[])
      progress[id] = (progress[id] ?? 0) + (paid[id] ?? 0);
  }
  const completed = TECH_IDS.filter(
    (id) => !has(research, id) && (progress[id] ?? 0) >= techCost(research, id),
  );
  for (const id of completed) delete progress[id];
  return { research: { owned: [...research.owned, ...completed], progress }, completed };
};

export const BASE_SPEED = 2;
export const SUPPLY_RANGE = 8;

export const fleetSpeed = (
  research: Research,
  ships: readonly { readonly type: ShipType }[],
): number => {
  const base = has(research, 'warpDrive')
    ? 6
    : has(research, 'fusionDrive')
      ? 4
      : has(research, 'ionDrive')
        ? 3
        : BASE_SPEED;
  const scouts = ships.length > 0 && ships.every((s) => s.type === 'scout');
  return base + (scouts && has(research, 'courierDrives') ? 1 : 0);
};

export const supplyRange = (research: Research): number =>
  has(research, 'deepSpaceLogistics')
    ? Infinity
    : has(research, 'supplyRelays')
      ? 12
      : SUPPLY_RANGE;

export const populationCap = (research: Research, planet: Planet): number =>
  Math.floor(
    planet.cap * (has(research, 'arcologies') ? 1.5 : has(research, 'hydroponics') ? 1.25 : 1),
  );

export const industryCap = (research: Research, population: number): number =>
  has(research, 'automatedIndustry')
    ? Infinity
    : population * (has(research, 'heavyIndustry') ? 2 : 1);

export const UNIT_TECH: Readonly<Partial<Record<BuildItem, TechId>>> = {
  cruiser: 'cruiser',
  dreadnought: 'dreadnought',
  defense: 'defenseBattery',
  heavy: 'heavyBattery',
  fortress: 'fortress',
  shield: 'planetaryShield',
};
