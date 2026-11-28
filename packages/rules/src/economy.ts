import type { Planet } from './cards';
import type { Colony } from './state';

export type ColonyCore = Pick<Colony, 'population' | 'industry' | 'owner' | 'controller'>;

const GROWTH_DIVISOR: Readonly<Record<Planet['habitability'], number>> = {
  prime: 4,
  marginal: 8,
  hostile: 0,
  barren: 0,
};

export const growth = (population: number, planet: Planet): number => {
  const divisor = GROWTH_DIVISOR[planet.habitability];
  return divisor === 0 ? 0 : Math.floor(population / divisor);
};

export interface ColonyProjection {
  readonly population: number;
  readonly output: number;
}

export const isConquered = (colony: Pick<Colony, 'owner' | 'controller'>): boolean =>
  colony.owner !== colony.controller;

export const projectColony = (colony: ColonyCore, planet: Planet): ColonyProjection => {
  const population =
    colony.population + (isConquered(colony) ? 0 : growth(colony.population, planet));
  return { population, output: (population + colony.industry) * (planet.rich ? 2 : 1) };
};
