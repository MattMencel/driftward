import { starById, type GameEvent, type GameView, type Hex } from '@driftward/rules';

const place = (view: GameView, hex: Hex) =>
  view.map.stars.find((s) => s.hex.q === hex.q && s.hex.r === hex.r)?.name ?? 'deep space';

export const describe = (view: GameView, e: GameEvent): string => {
  const star = (id: string) => starById(view.map, id).name;
  switch (e.type) {
    case 'moved': {
      const where = place(view, e.to);
      if (e.stoppedEarly) return `Fleet ${e.fleet} was stopped by enemy ships at ${where}`;
      if (e.arrived) return `Fleet ${e.fleet} arrived at ${where}`;
      return where === 'deep space'
        ? `Fleet ${e.fleet} is travelling`
        : `Fleet ${e.fleet} passed ${where}`;
    }
    case 'lost':
      return `A ${e.ship} was lost exploring ${star(e.star)}`;
    case 'explored':
      return `Explored ${star(e.star)}`;
    case 'unloaded': {
      const colony = view.colonies.find((c) => c.id === e.colony);
      const where = colony ? star(colony.star) : e.colony;
      return e.founded
        ? `Founded a colony at ${where} with ${e.count} population`
        : `Landed ${e.count} population at ${where}`;
    }
    case 'unloadFailed':
      return `Unloading from ${e.fleet} failed: ${e.reason}`;
    case 'produced': {
      const colony = view.colonies.find((c) => c.id === e.colony);
      return `${colony ? star(colony.star) : e.colony}: +${e.growth} population, ${e.output} Output`;
    }
    case 'eliminated':
      return `${view.players[e.player]!.name} was eliminated`;
    case 'gameOver':
      return 'The game is over';
  }
};
