import { describe, expect, it } from 'vitest';
import { clampCamera, fitCamera, MAX_SCALE, zoomAt } from '../src/board/camera';

const bounds = { x: -10, y: -20, width: 1000, height: 500 };
const screen = { width: 532, height: 532 };

describe('fitCamera', () => {
  it('fits the map inside the padding and centres it', () => {
    const cam = fitCamera(bounds, screen);
    expect(cam.scale).toBe(0.5);
    expect(cam.x + bounds.x * cam.scale).toBe(16);
    expect(cam.y + bounds.y * cam.scale + (bounds.height * cam.scale) / 2).toBe(266);
  });
});

describe('zoomAt', () => {
  it('keeps the world point under the pointer still', () => {
    const cam = fitCamera(bounds, screen);
    const point = { x: 200, y: 266 };
    const before = { x: (point.x - cam.x) / cam.scale, y: (point.y - cam.y) / cam.scale };
    const next = zoomAt(cam, point, 2, bounds, screen);
    expect(next.scale).toBe(1);
    expect((point.x - next.x) / next.scale).toBeCloseTo(before.x);
    expect((point.y - next.y) / next.scale).toBeCloseTo(before.y);
  });

  it('never zooms out past the fitted view', () => {
    const cam = fitCamera(bounds, screen);
    expect(zoomAt(cam, { x: 100, y: 100 }, 0.1, bounds, screen)).toEqual(cam);
  });

  it('stops at the maximum scale', () => {
    const cam = fitCamera(bounds, screen);
    expect(zoomAt(cam, { x: 100, y: 100 }, 100, bounds, screen).scale).toBe(MAX_SCALE);
  });
});

describe('clampCamera', () => {
  it('stops the map from being dragged past its edges', () => {
    const cam = clampCamera({ scale: 2, x: 5000, y: -5000 }, bounds, screen);
    expect(cam.x + bounds.x * 2).toBe(0);
    expect(cam.y + (bounds.y + bounds.height) * 2).toBe(screen.height);
  });

  it('centres an axis the map does not fill', () => {
    const cam = clampCamera({ scale: 0.5, x: 999, y: 999 }, bounds, screen);
    expect(cam.y + bounds.y * 0.5).toBe((screen.height - 250) / 2);
  });
});
