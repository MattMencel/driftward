import {
  createGame,
  distance,
  neighbors,
  revealSystem,
  systemPlanets,
  type Fleet,
  type GameState,
  type Hex,
  type Star,
} from '../src';

export const game = (seed = 42, lastTurn = 44) => createGame({ players: 2, seed, lastTurn });

export const withFleet = (
  state: GameState,
  fleetId: string,
  changes: Partial<Fleet>,
): GameState => ({
  ...state,
  fleets: state.fleets.map((f) => (f.id === fleetId ? { ...f, ...changes } : f)),
});

export const explored = (state: GameState, player: number, star: Star): GameState => ({
  ...state,
  decks: revealSystem(state.decks, star),
  players: state.players.map((p) =>
    p.id === player ? { ...p, explored: [...p.explored, star.id] } : p,
  ),
});

export const nearStar = (state: GameState, player: number, minDistance = 0): Star =>
  state.map.stars.find((s) => {
    const d = distance(s.hex, state.players[player]!.entry);
    return d >= minDistance && d <= 6;
  })!;

export const fleetOf = (state: GameState, player: number): Fleet =>
  state.fleets.find((f) => f.owner === player)!;

export const settleableStar = (state: GameState): { star: Star; planet: number } => {
  for (const star of state.map.stars) {
    const planets = systemPlanets(revealSystem(state.decks, star), star.id)!;
    const planet = planets.findIndex(
      (p) => p.habitability === 'prime' || p.habitability === 'marginal',
    );
    if (planet >= 0) return { star, planet };
  }
  throw new Error('no settleable star');
};

export const offStarNeighbour = (state: GameState, hex: Hex): Hex =>
  neighbors(hex).find(
    (n) =>
      n.q + n.r / 2 >= 0 &&
      !state.map.stars.some((s) => s.hex.q === n.q && s.hex.r === n.r) &&
      !state.map.nebulae.flat().some((h) => h.q === n.q && h.r === n.r),
  )!;
