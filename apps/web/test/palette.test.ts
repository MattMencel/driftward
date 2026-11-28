import { describe, expect, it } from 'vitest';
import { CHIT_INK, PLAYER_COLOUR, PLAYER_SHAPE, SPECTRAL_COLOUR } from '../src/board/palette';

type Vec = readonly [number, number, number];
type Matrix = readonly [Vec, Vec, Vec];

const VISION: Record<string, Matrix> = {
  normal: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

const linear = (colour: number): Vec => {
  const channel = (shift: number) => {
    const c = ((colour >> shift) & 0xff) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(16), channel(8), channel(0)];
};

const simulate = (m: Matrix, v: Vec): Vec =>
  m.map((row) => Math.min(1, Math.max(0, row[0] * v[0] + row[1] * v[1] + row[2] * v[2]))) as [
    number,
    number,
    number,
  ];

const oklab = ([r, g, b]: Vec): Vec => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

const deltaE = (a: number, b: number, m: Matrix) => {
  const x = oklab(simulate(m, linear(a)));
  const y = oklab(simulate(m, linear(b)));
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) * 100;
};

describe('player palette', () => {
  it('has a colour and a distinct shape for each of four players', () => {
    expect(PLAYER_COLOUR).toHaveLength(4);
    expect(new Set(PLAYER_SHAPE).size).toBe(4);
  });

  for (const [vision, m] of Object.entries(VISION)) {
    it(`keeps every pair of players at least ΔE 15 apart under ${vision}`, () => {
      for (let i = 0; i < PLAYER_COLOUR.length; i++) {
        for (let j = i + 1; j < PLAYER_COLOUR.length; j++) {
          expect(deltaE(PLAYER_COLOUR[i]!, PLAYER_COLOUR[j]!, m)).toBeGreaterThanOrEqual(15);
        }
      }
    });
  }

  it('keeps chit ink at 4.5:1 contrast or better on every player colour', () => {
    const luminance = (colour: number) => {
      const [r, g, b] = linear(colour);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ink = luminance(Number.parseInt(CHIT_INK.slice(1), 16));
    for (const player of PLAYER_COLOUR) {
      expect((luminance(player) + 0.05) / (ink + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps every player colour at least ΔE 10 from every star colour', () => {
    for (const player of PLAYER_COLOUR) {
      for (const star of Object.values(SPECTRAL_COLOUR)) {
        expect(deltaE(player, star, VISION.normal!)).toBeGreaterThanOrEqual(10);
      }
    }
  });
});
