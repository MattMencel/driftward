import {
  type GameEvent,
  type GameView,
  type Hex,
  type Order,
  starById,
  TECHS,
  type TechId,
} from '@driftward/rules';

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
      if (e.cargo === 'industry') return `Landed ${e.count} Industry at ${where}`;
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
    case 'battle': {
      const sides = e.forces
        .map(
          (f) =>
            `${view.players[f.owner]!.name} (${Object.entries(f.ships)
              .map(([t, n]) => `${n} ${t}`)
              .join(', ')})`,
        )
        .join(' vs ');
      return `Battle at ${star(e.star)}: ${sides}, ${e.rounds} round${e.rounds === 1 ? '' : 's'}`;
    }
    case 'battleWitnessed':
      return `Your scanners picked up a battle at ${star(e.star)}`;
    case 'destroyed':
      return `${view.players[e.owner]!.name} lost a ${e.unit} at ${star(e.star)}`;
    case 'retreated':
      return `${view.players[e.owner]!.name}'s fleet ${e.fleet} retreated from ${star(e.star)}`;
    case 'colonyAttacked': {
      const colony = view.colonies.find((c) => c.id === e.colony);
      const where = colony ? star(colony.star) : e.colony;
      return `${view.players[e.attacker]!.name} attacked the colony at ${where}${e.conquered ? ' and conquered it' : ' but it held'}`;
    }
    case 'attackFailed':
      return `Attack by ${e.fleet} failed: ${e.reason}`;
    case 'reverted': {
      const colony = view.colonies.find((c) => c.id === e.colony);
      return `The colony at ${colony ? star(colony.star) : e.colony} is free again`;
    }
    case 'researched':
      return `Researched ${TECHS[e.tech].name}`;
    case 'eliminated':
      return `${view.players[e.player]!.name} was eliminated`;
    case 'gameOver':
      return 'The game is over';
  }
};

export const orderText = (view: GameView, o: Order): string => {
  const star = (id: string) => starById(view.map, id).name;
  const colonyStar = (id: string) => {
    const colony = view.colonies.find((c) => c.id === id);
    return colony ? star(colony.star) : id;
  };
  switch (o.type) {
    case 'move':
      return `${o.fleet} → ${star(o.destination)}${o.ships ? ` (${o.ships.length} ships)` : ''}`;
    case 'unload':
      return `${o.fleet} unload ${o.count}${o.cargo === 'industry' ? ' Industry' : ''} at ${star(o.target.star)}`;
    case 'hold':
      return `${o.fleet} hold`;
    case 'build': {
      const items = Object.entries(o.items)
        .filter(([, n]) => n! > 0)
        .map(([k, n]) => `${n} ${k === 'freight' ? 'industry transport' : k}`);
      const research = Object.entries(o.research ?? {})
        .filter(([, n]) => n! > 0)
        .map(([k, n]) => `${n} to ${TECHS[k as TechId].name}`);
      return `${colonyStar(o.colony)}: ${[...items, ...research].join(', ') || 'nothing'}`;
    }
    case 'merge':
      return `merge ${o.fleets.join(', ')}`;
    case 'split':
      return `${o.fleet} split off ${o.as} (${o.ships.length} ships)`;
    case 'attack':
      return `${o.fleet} attack colony at ${colonyStar(o.colony)}`;
    case 'stance':
      return `${o.fleet} stance: ${[o.target, o.retreat].filter(Boolean).join(', ')}`;
  }
};
