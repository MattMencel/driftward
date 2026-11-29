import { createGame, type GameView, ownFleets, viewFor } from '@driftward/rules';
import { describe, expect, it } from 'vitest';
import { face, openingView, showChits } from '../src/board/counters';
import { hexTooltip } from '../src/board/tooltip';

const ship = (type: 'scout' | 'transport' | 'frigate' | 'cruiser') => ({
  id: type,
  type,
  loaded: false,
});

describe('face', () => {
  it('shows the biggest ship and the ship count when the ships are known', () => {
    const ships = [ship('scout'), ship('frigate'), ship('transport')];
    expect(face({ ships, size: 'small' })).toEqual({ kind: 'up', icon: 'frigate', count: 3 });
  });

  it('turns face down with the size band when only the band is known', () => {
    expect(face({ ships: null, size: 'medium' })).toEqual({ kind: 'down', band: 'M' });
  });
});

describe('views', () => {
  it('opens a Production turn in System view and other turns in Counter view', () => {
    expect(openingView(true)).toBe('system');
    expect(openingView(false)).toBe('counters');
  });

  it('draws chits only in Counter view once zoomed in', () => {
    expect(showChits('counters', 2)).toBe(true);
    expect(showChits('counters', 1)).toBe(false);
    expect(showChits('system', 4)).toBe(false);
  });
});

describe('hexTooltip', () => {
  const view = viewFor(createGame({ players: 2, seed: 1 }), 0);
  const star = view.map.stars[0]!;
  const own = ownFleets(view)[0]!;

  it('names the star and lists the fleets in its hex', () => {
    const here: GameView = {
      ...view,
      fleets: [
        {
          ...own,
          id: 'f1',
          hex: star.hex,
          ships: [ship('frigate'), ship('frigate')],
          size: 'small',
        },
      ],
    };
    const lines = hexTooltip(here, star.hex)!;
    expect(lines[0]).toBe(`${star.name} · class ${star.spectral}`);
    expect(lines).toContain('f1 · 2 Frigate');
  });

  it('gives an unseen enemy fleet as a size band and a remembered one with its turn', () => {
    const enemy = {
      ...own,
      id: 'e1',
      owner: 1,
      hex: star.hex,
      ships: null,
      size: 'large' as const,
    };
    const ghost = {
      id: 'e2',
      owner: 1,
      hex: star.hex,
      size: 'small' as const,
      ships: null,
      turn: 3,
    };
    const lines = hexTooltip({ ...view, fleets: [enemy], ghosts: [ghost] }, star.hex)!;
    const name = view.players[1]!.name;
    expect(lines).toContain(`${name}'s fleet · large (11+)`);
    expect(lines).toContain(`${name}'s fleet · small (1–3) · seen T3`);
  });

  it('says nothing over an empty hex', () => {
    const empty = { q: -50, r: -50 };
    expect(hexTooltip({ ...view, fleets: [], ghosts: [] }, empty)).toBeNull();
  });
});
