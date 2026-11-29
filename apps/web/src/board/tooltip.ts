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

const TIP_GAP = 14;

const placeAxis = (cursor: number, size: number, room: number): number => {
  const after = cursor + TIP_GAP;
  if (after + size <= room) return after;
  return Math.max(0, Math.min(cursor - TIP_GAP - size, room - size));
};

export const placeTip = (
  cursor: { readonly x: number; readonly y: number },
  tip: { readonly width: number; readonly height: number },
  room: { readonly width: number; readonly height: number },
): { left: number; top: number } => ({
  left: placeAxis(cursor.x, tip.width, room.width),
  top: placeAxis(cursor.y, tip.height, room.height),
});
