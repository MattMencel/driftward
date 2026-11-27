import type { Planet } from './cards';
import type { Colony } from './state';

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

export const projectColony = (colony: Colony, planet: Planet): ColonyProjection => {
  const population = colony.population + growth(colony.population, planet);
  return { population, output: (population + colony.industry) * (planet.rich ? 2 : 1) };
};
