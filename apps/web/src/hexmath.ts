import type { Hex } from '@driftward/rules';

export const SIZE = 18;
const SQRT3 = Math.sqrt(3);

export const centre = (h: Hex) => ({ x: SIZE * SQRT3 * (h.q + h.r / 2), y: SIZE * 1.5 * h.r });

export const corners = (h: Hex): number[] => {
  const c = centre(h);
  const points: number[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    points.push(c.x + SIZE * Math.cos(angle), c.y + SIZE * Math.sin(angle));
  }
  return points;
};

export const pixelToHex = (x: number, y: number): Hex => {
  const fq = ((SQRT3 / 3) * x - y / 3) / SIZE;
  const fr = ((2 / 3) * y) / SIZE;
  const fs = -fq - fr;
  let q = Math.round(fq);
  let r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq);
  const dr = Math.abs(r - fr);
  const ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q, r };
};

export const PLAYER_COLOUR = [0x4fc3f7, 0xef5350, 0x66bb6a, 0xffca28];
export const PLAYER_CSS = ['#4fc3f7', '#ef5350', '#66bb6a', '#ffca28'];
