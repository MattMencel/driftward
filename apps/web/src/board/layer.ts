import type { Container } from 'pixi.js';

export interface Layer {
  readonly node: Container;
  readonly tick?: (seconds: number) => void;
}
