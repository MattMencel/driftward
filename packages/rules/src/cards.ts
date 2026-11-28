import type { Spectral } from './map';

export type Habitability = 'prime' | 'marginal' | 'hostile' | 'barren';

export interface Planet {
  readonly habitability: Habitability;
  readonly cap: number;
  readonly rich: boolean;
}

export interface SystemCard {
  readonly id: string;
  readonly spectral: Spectral;
  readonly planets: readonly Planet[];
}

const HABITABILITY: Record<string, Habitability> = {
  P: 'prime',
  M: 'marginal',
  H: 'hostile',
  B: 'barren',
};

const parsePlanet = (token: string): Planet => {
  const match = /^([PMHB])(\d+)(r?)$/.exec(token);
  if (!match) throw new Error(`Bad planet token: ${token}`);
  return { habitability: HABITABILITY[match[1]!]!, cap: Number(match[2]), rich: match[3] === 'r' };
};

const deck = (spectral: Spectral, cards: readonly string[]): SystemCard[] =>
  cards.map((text, i) => ({
    id: `${spectral}${String(i + 1).padStart(2, '0')}`,
    spectral,
    planets: text === '' ? [] : text.split(' ').map(parsePlanet),
  }));

export const SYSTEM_CARDS: Readonly<Record<Spectral, readonly SystemCard[]>> = {
  M: deck('M', [
    'M30',
    'H15 B10',
    'M40 B5',
    'H10',
    'M20 H15',
    'B10r H20',
    'M50',
    'H20 B10',
    'P50',
    'M30 B15',
    'H15',
    'M20 B10 H10',
    'B15',
    'M40',
    'H10 B5r',
    'M25 H15',
    '',
    'H20',
    'M35 B10',
    'P60 B10',
    'H15 B15',
    'M20',
    'H10 M30',
    'B10 H10',
  ]),
  G: deck('G', [
    'P70',
    'P60 H15',
    'P50 M30',
    'M40',
    'P80',
    'P60 B10',
    'M30 H20',
    'P50',
    'P70 B10r',
    'M45 B5',
    'P60',
    'H20 P50',
    'M35',
    'P80 H10',
    'P50 M20 B10',
    'M40 H15',
    'P60',
    'B15r M25',
    'P70',
    'H15',
    'P50 B5',
    'M50',
  ]),
  K: deck('K', [
    'M40',
    'M30 H15',
    'P60',
    '',
    'M50 B10',
    'M20 B15r',
    'H20 M35',
    '',
    'M45',
    'P50 H10',
    'M25 H10r',
    'B10 M30',
  ]),
  A: deck('A', [
    'P60 B10r',
    'M30 H15r',
    '',
    'H20 B15',
    'M40',
    'B10r',
    'P50 M20',
    '',
    'H15r M25',
    'M35 B5',
    'H20',
    'P70 B15r',
  ]),
  B: deck('B', [
    'B15r',
    'H20r B10',
    '',
    'B10r H15',
    'H15',
    'B15r B5r',
    'M20 B10r',
    '',
    'H20r',
    'B10 H10',
    'H15r B15',
    'M30 B10r',
  ]),
};

export const CAP_RANGE: Readonly<Record<Habitability, readonly [number, number]>> = {
  prime: [50, 80],
  marginal: [20, 50],
  hostile: [10, 20],
  barren: [5, 15],
};
