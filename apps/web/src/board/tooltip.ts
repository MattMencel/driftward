import {
  type FleetSighting,
  type FleetView,
  type GameView,
  type Hex,
  projectColony,
  type Ship,
  starAt,
  starById,
} from '@driftward/rules';
import { SHIP_TYPES } from '../orderList';

const HABITABILITY_NAME = {
  prime: 'Prime',
  marginal: 'Marginal',
  hostile: 'Hostile',
  barren: 'Barren',
} as const;

const starLines = (view: GameView, hex: Hex): string[] => {
  const star = starAt(view.map, hex);
  if (!star) return [];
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

const SHIP_NAME = {
  scout: 'Scout',
  transport: 'Transport',
  frigate: 'Frigate',
  cruiser: 'Cruiser',
  dreadnought: 'Dreadnought',
} as const;

const BAND_TEXT = { small: 'small (1–3)', medium: 'medium (4–10)', large: 'large (11+)' } as const;

const same = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

const ships = (list: readonly Ship[]) =>
  SHIP_TYPES.map((t) => [t, list.filter((s) => s.type === t).length] as const)
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `${n} ${SHIP_NAME[t]}`)
    .join(', ');

const whose = (view: GameView, owner: number) =>
  owner === view.player ? 'Your' : `${view.players[owner]?.name ?? `Player ${owner + 1}`}'s`;

const colonyLines = (view: GameView, hex: Hex): string[] => {
  const star = starAt(view.map, hex);
  if (!star) return [];
  return view.colonies
    .filter((c) => c.star === star.id)
    .map((c) => {
      const parts = [`${whose(view, c.controller)} colony`];
      if (c.population !== null) parts.push(`pop ${c.population}`);
      const planet = view.systems[star.id]?.[c.planet];
      if (c.industry !== null && c.population !== null && planet) {
        parts.push(`Industry ${c.industry}`);
        parts.push(
          `Output ${projectColony({ ...c, population: c.population, industry: c.industry }, planet).output}`,
        );
      }
      const b = c.batteries;
      const defences = b ? b.defense + b.heavy + b.fortress : 0;
      if (defences > 0) parts.push(`${defences} batter${defences === 1 ? 'y' : 'ies'}`);
      if (c.shield) parts.push('shield');
      if (c.lastSeen < view.turn) parts.push(`seen T${c.lastSeen}`);
      return parts.join(' · ');
    });
};

const fleetLine = (view: GameView, f: FleetView) => {
  const what = f.ships ? ships(f.ships) : BAND_TEXT[f.size];
  const head = f.owner === view.player ? f.id : `${whose(view, f.owner)} fleet`;
  const going =
    f.owner === view.player && f.destination
      ? ` · → ${starById(view.map, f.destination).name}`
      : '';
  return `${head} · ${what}${going}`;
};

const ghostLine = (view: GameView, g: FleetSighting) =>
  `${whose(view, g.owner)} fleet · ${g.ships ? ships(g.ships) : BAND_TEXT[g.size]} · seen T${g.turn}`;

export const hexTooltip = (view: GameView, hex: Hex): string[] | null => {
  const lines = [
    ...starLines(view, hex),
    ...colonyLines(view, hex),
    ...view.fleets.filter((f) => same(f.hex, hex)).map((f) => fleetLine(view, f)),
    ...view.ghosts.filter((g) => same(g.hex, hex)).map((g) => ghostLine(view, g)),
  ];
  if (lines.length === 0) return null;
  return starAt(view.map, hex) ? lines : ['Deep space', ...lines];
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
