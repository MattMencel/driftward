export interface Hex {
  readonly q: number;
  readonly r: number;
}

const DIRECTIONS: readonly Hex[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export const hex = (q: number, r: number): Hex => ({ q, r });

export const hexKey = (h: Hex): string => `${h.q},${h.r}`;

export const neighbors = (h: Hex): Hex[] => DIRECTIONS.map((d) => hex(h.q + d.q, h.r + d.r));

export const distance = (a: Hex, b: Hex): number => {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
};

export const fromOffset = (col: number, row: number): Hex => hex(col - (row - (row & 1)) / 2, row);

export const toOffset = (h: Hex): { col: number; row: number } => ({
  col: h.q + (h.r - (h.r & 1)) / 2,
  row: h.r,
});

export const rectangle = (cols: number, rows: number): Hex[] => {
  const out: Hex[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) out.push(fromOffset(col, row));
  }
  return out;
};
