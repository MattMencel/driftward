import { type GameView, type Hex, starAt } from '@driftward/rules';

const HABITABILITY_NAME = {
  prime: 'Prime',
  marginal: 'Marginal',
  hostile: 'Hostile',
  barren: 'Barren',
} as const;

export const starTooltip = (view: GameView, hex: Hex): string[] | null => {
  const star = starAt(view.map, hex);
  if (!star) return null;
  const title = `${star.name} · class ${star.spectral}`;
  const planets = view.systems[star.id];
  if (planets) {
    if (planets.length === 0) return [title, 'No planets'];
    return [
      title,
      ...planets.map(
        (p) => `${HABITABILITY_NAME[p.habitability]} · cap ${p.cap}${p.rich ? ' · rich' : ''}`,
      ),
    ];
  }
  const sensed = view.sensed[star.id];
  if (sensed !== undefined) {
    return [
      title,
      sensed === 0 ? 'No planets' : `${sensed} planet${sensed === 1 ? '' : 's'}, unexplored`,
    ];
  }
  return [title, 'Unexplored'];
};
