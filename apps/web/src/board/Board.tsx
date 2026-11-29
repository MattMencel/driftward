import type { GameView, Hex } from '@driftward/rules';
import { Application, Container } from 'pixi.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { pixelToHex } from '../hexmath';
import { backdrop, mapBounds } from './backdrop';
import { LABEL_FONT } from './draw';
import { fleets, routeLine } from './fleets';
import { focusRing } from './focus';
import { grid, supplyContour } from './grid';
import type { Layer } from './layer';
import { INK } from './palette';
import { stars } from './stars';
import { placeTip, starTooltip } from './tooltip';

export interface BoardProps {
  view: GameView;
  selectedFleet: string | null;
  focusStar: string | null;
  idle: readonly string[];
  route: readonly Hex[];
  supply: readonly Hex[];
  onHex: (hex: Hex) => void;
}

interface Tip {
  readonly x: number;
  readonly y: number;
  readonly lines: readonly string[];
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const Board = (props: BoardProps) => {
  const host = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [app, setApp] = useState<Application | null>(null);
  const [root, setRoot] = useState<Container | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const onHex = useRef(props.onHex);
  onHex.current = props.onHex;
  const viewRef = useRef(props.view);
  viewRef.current = props.view;
  const { view, selectedFleet, focusStar, idle, route, supply } = props;
  const { map } = view;

  useEffect(() => {
    let destroyed = false;
    let ready = false;
    const pixi = new Application();
    (async () => {
      await document.fonts.load(`28px ${LABEL_FONT}`).catch(() => []);
      if (destroyed) return;
      await pixi.init({
        resizeTo: host.current!,
        background: INK.bg,
        antialias: true,
        autoDensity: true,
        resolution: window.devicePixelRatio,
      });
      ready = true;
      if (destroyed) {
        pixi.destroy(true);
        return;
      }
      host.current!.appendChild(pixi.canvas);
      setApp(pixi);
    })();
    return () => {
      destroyed = true;
      setApp(null);
      if (ready) pixi.destroy(true, { children: true });
    };
  }, []);

  useEffect(() => {
    if (!app) return;
    const world = new Container();
    const sky = backdrop(map);
    world.addChild(sky.node);
    app.stage.addChild(world);
    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    const hexAt = (e: { global: { x: number; y: number } }) => {
      const local = world.toLocal(e.global);
      return pixelToHex(local.x, local.y);
    };
    const tap = (e: { global: { x: number; y: number } }) => onHex.current(hexAt(e));
    const move = (e: { global: { x: number; y: number } }) => {
      const lines = starTooltip(viewRef.current, hexAt(e));
      setTip(lines ? { x: e.global.x, y: e.global.y, lines } : null);
    };
    const leave = () => setTip(null);
    app.stage.on('pointertap', tap);
    app.stage.on('pointermove', move);
    app.stage.on('pointerleave', leave);
    const bounds = mapBounds(map);
    const fit = () => {
      const pad = 16;
      const scale = Math.min(
        (app.screen.width - pad * 2) / bounds.width,
        (app.screen.height - pad * 2) / bounds.height,
      );
      world.scale.set(scale);
      world.position.set(
        (app.screen.width - bounds.width * scale) / 2 - bounds.x * scale,
        (app.screen.height - bounds.height * scale) / 2 - bounds.y * scale,
      );
    };
    fit();
    app.renderer.on('resize', fit);
    const tick = () => sky.tick?.(performance.now() / 1000);
    if (!reducedMotion()) app.ticker.add(tick);
    setRoot(world);
    return () => {
      setRoot(null);
      if (!app.renderer) return;
      app.ticker.remove(tick);
      app.stage.off('pointertap', tap);
      app.stage.off('pointermove', move);
      app.stage.off('pointerleave', leave);
      app.renderer.off('resize', fit);
      world.destroy({ children: true });
    };
  }, [app, map]);

  useEffect(() => {
    if (!app || !root) return;
    const owner = view.fleets.find((f) => f.id === selectedFleet)?.owner ?? view.player;
    const layers: Layer[] = [
      grid(view, route),
      supplyContour(view, supply, owner),
      stars(view),
      focusRing(view, focusStar),
      routeLine(view, selectedFleet, route),
      fleets(view, selectedFleet, idle),
    ];
    for (const l of layers) root.addChild(l.node);
    const tick = () => {
      const t = performance.now() / 1000;
      for (const l of layers) l.tick?.(t);
    };
    if (!reducedMotion()) app.ticker.add(tick);
    return () => {
      if (!app.renderer) return;
      app.ticker.remove(tick);
      for (const l of layers) l.node.destroy({ children: true });
    };
  }, [app, root, view, selectedFleet, focusStar, idle, route, supply]);

  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!tip || !el || !host.current) return;
    const { left, top } = placeTip(
      tip,
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: host.current.clientWidth, height: host.current.clientHeight },
    );
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [tip]);

  return (
    <div className="board" ref={host}>
      {tip && (
        <div className="board-tip" ref={tipRef}>
          {tip.lines.map((line, i) => (
            <div key={i} className={i === 0 ? 'board-tip-title' : undefined}>
              {line}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
