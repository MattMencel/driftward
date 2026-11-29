import { describe, expect, it } from 'vitest';
import { placeTip } from '../src/board/tooltip';

const room = { width: 800, height: 600 };
const tip = { width: 200, height: 80 };

describe('placeTip', () => {
  it('sits below-right of the cursor when it fits', () => {
    expect(placeTip({ x: 100, y: 100 }, tip, room)).toEqual({ left: 114, top: 114 });
  });

  it('flips left of the cursor near the right edge', () => {
    expect(placeTip({ x: 700, y: 100 }, tip, room)).toEqual({ left: 486, top: 114 });
  });

  it('flips above the cursor near the bottom edge', () => {
    expect(placeTip({ x: 100, y: 580 }, tip, room)).toEqual({ left: 114, top: 486 });
  });

  it('stays inside the board when it fits on neither side', () => {
    expect(placeTip({ x: 150, y: 50 }, { width: 700, height: 80 }, room)).toEqual({
      left: 0,
      top: 64,
    });
  });
});
