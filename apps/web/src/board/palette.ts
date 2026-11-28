import type { Habitability, Spectral } from '@driftward/rules';

export const PLAYER_CSS = ['#d6812e', '#908aea', '#f7b9f0', '#9bea6a'];
export const PLAYER_COLOUR = PLAYER_CSS.map((c) => Number.parseInt(c.slice(1), 16));

export const toCss = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;

export const CHIT_INK = '#1d150c';

export type MarkerShape = 'chevron' | 'diamond' | 'square' | 'circle';
export const PLAYER_SHAPE: readonly MarkerShape[] = ['chevron', 'diamond', 'square', 'circle'];

export const playerColour = (id: number): number => PLAYER_COLOUR[id] ?? 0xffffff;
export const playerShape = (id: number): MarkerShape => PLAYER_SHAPE[id] ?? 'circle';

export const SPECTRAL_COLOUR: Record<Spectral, number> = {
  B: 0x8fb4ff,
  A: 0xf2f5ff,
  G: 0xffe27a,
  K: 0xffad5c,
  M: 0xff6b5c,
};

export const SPECTRAL_SCALE: Record<Spectral, number> = { B: 1.25, A: 1.1, G: 1, K: 0.88, M: 0.75 };

export const HABITABILITY_COLOUR: Record<Habitability, number> = {
  prime: 0xf2f6ff,
  marginal: 0xa9bad6,
  hostile: 0x63718d,
  barren: 0x3a4459,
};

export const INK = {
  bg: 0x05070d,
  grid: 0x1d2742,
  gridLit: 0x3a4a70,
  label: 0xc7d2e6,
  labelDim: 0x6f7c96,
  stale: 0x8fa3c4,
  nebula: [0x6a3d9a, 0x4b3b8f, 0x7d4a9e],
  nebulaEdge: 0x7a5aa8,
};

export const fade = (colour: number, amount: number): number => {
  const grey = 0x8a93a6;
  const mix = (shift: number) => {
    const a = (colour >> shift) & 0xff;
    const b = (grey >> shift) & 0xff;
    return Math.round(a + (b - a) * amount) << shift;
  };
  return mix(16) | mix(8) | mix(0);
};
