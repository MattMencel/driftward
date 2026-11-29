import type { GameView, Hex } from '@driftward/rules';
import { Application, Assets, Container, type Texture } from 'pixi.js';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Segmented } from '../controls';
import { centre, pixelToHex } from '../hexmath';
import { ICONS } from '../icons/Icon';
import { backdrop, mapBounds } from './backdrop';
import { type Camera, clampCamera, fitCamera, zoomAt } from './camera';
import { DETAIL_SCALE, type View } from './counters';
import { LABEL_FONT } from './draw';
import { fleets, type Icons, routeLine } from './fleets';
import { focusRing } from './focus';
import { grid, supplyContour } from './grid';
import type { Layer } from './layer';
import { INK } from './palette';
import { stars } from './stars';
import { hexTooltip, placeTip } from './tooltip';

export interface BoardProps {
  view: GameView;
  selectedFleet: string | null;
  focusStar: string | null;
  idle: readonly string[];
  route: readonly Hex[];
  supply: readonly Hex[];
  onHex: (hex: Hex, shift: boolean) => void;
  mode: View;
  onMode: (mode: View) => void;
  onContext: (hex: Hex, at: { x: number; y: number }) => void;
  onDragCounter: (from: Hex, over: Hex | null) => void;
  onDropCounter: (from: Hex, to: Hex) => void;
  onNext: () => void;
  centre: { readonly hex: Hex; readonly seq: number } | null;
  notice: string | null;
  tools?: ReactNode;
  children?: ReactNode;
}

interface Tip {
  readonly x: number;
  readonly y: number;
  readonly lines: readonly string[];
}

const DRAG = 4;
const ZOOM_SPEED = 0.0015;

const SHIPS = ['scout', 'transport', 'frigate', 'cruiser', 'dreadnought'] as const;

const loadIcons = async (): Promise<Icons> => {
  const textures = await Promise.all(SHIPS.map((s) => Assets.load<Texture>(ICONS[s])));
  return Object.fromEntries(SHIPS.map((s, i) => [s, textures[i]!])) as unknown as Icons;
};

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const Board = (props: BoardProps) => {
  const host = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [app, setApp] = useState<Application | null>(null);
  const [root, setRoot] = useState<Container | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const fitRef = useRef<() => void>(() => {});
  const [icons, setIcons] = useState<Icons | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [peek, setPeek] = useState(false);
  const modeRef = useRef(props.mode);
  modeRef.current = props.mode;
  const cb = useRef(props);
  cb.current = props;
  const centreRef = useRef<(hex: Hex) => void>(() => {});
  const viewRef = useRef(props.view);
  viewRef.current = props.view;
  const { view, selectedFleet, focusStar, idle, route, supply, mode } = props;
  const { map } = view;

  useEffect(() => {
    let destroyed = false;
    let ready = false;
    const pixi = new Application();
    (async () => {
      await document.fonts.load(`28px ${LABEL_FONT}`).catch(() => []);
      const loaded = await loadIcons().catch(() => null);
      if (!destroyed) setIcons(loaded);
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
    const bounds = mapBounds(map);
    let cam: Camera = fitCamera(bounds, app.screen);
    let fitted = true;
    const apply = (next: Camera) => {
      cam = next;
      world.scale.set(cam.scale);
      world.position.set(cam.x, cam.y);
      setZoomed(cam.scale >= DETAIL_SCALE);
    };
    const fit = () => {
      fitted = true;
      apply(fitCamera(bounds, app.screen));
    };
    fitRef.current = fit;
    centreRef.current = (hex: Hex) => {
      fitted = false;
      const p = centre(hex);
      const scale = Math.max(cam.scale, DETAIL_SCALE);
      apply(
        clampCamera(
          { scale, x: app.screen.width / 2 - p.x * scale, y: app.screen.height / 2 - p.y * scale },
          bounds,
          app.screen,
        ),
      );
    };
    let press: { x: number; y: number; cam: Camera; counter: Hex | null } | null = null;
    let dragged = false;
    let over: string | null = null;
    const ownCounterAt = (hex: Hex) => {
      const v = viewRef.current;
      return (
        modeRef.current === 'counters' &&
        v.fleets.some((f) => f.owner === v.player && f.hex.q === hex.q && f.hex.r === hex.r)
      );
    };
    const down = (e: { button: number; global: { x: number; y: number } }) => {
      if (e.button !== 0) return;
      const hex = hexAt(e);
      press = { x: e.global.x, y: e.global.y, cam, counter: ownCounterAt(hex) ? hex : null };
      dragged = false;
      over = null;
    };
    const up = (e: { global: { x: number; y: number } }) => {
      if (press?.counter && dragged) cb.current.onDropCounter(press.counter, hexAt(e));
      press = null;
      app.canvas.style.cursor = '';
    };
    const tap = (e: { global: { x: number; y: number }; shiftKey?: boolean }) => {
      if (!dragged) cb.current.onHex(hexAt(e), !!e.shiftKey);
    };
    const move = (e: { global: { x: number; y: number } }) => {
      if (press) {
        const dx = e.global.x - press.x;
        const dy = e.global.y - press.y;
        if (!dragged && Math.hypot(dx, dy) > DRAG) dragged = true;
        if (dragged && press.counter) {
          app.canvas.style.cursor = 'grabbing';
          setTip(null);
          const hex = hexAt(e);
          const key = `${hex.q},${hex.r}`;
          if (key !== over) {
            over = key;
            cb.current.onDragCounter(press.counter, hex);
          }
          return;
        }
        if (dragged) {
          fitted = false;
          app.canvas.style.cursor = 'grabbing';
          apply(
            clampCamera(
              { scale: press.cam.scale, x: press.cam.x + dx, y: press.cam.y + dy },
              bounds,
              app.screen,
            ),
          );
          setTip(null);
          return;
        }
      }
      const lines = hexTooltip(viewRef.current, hexAt(e));
      setTip(lines ? { x: e.global.x, y: e.global.y, lines } : null);
    };
    const leave = () => setTip(null);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      fitted = false;
      apply(
        zoomAt(
          cam,
          { x: e.offsetX, y: e.offsetY },
          Math.exp(-e.deltaY * ZOOM_SPEED),
          bounds,
          app.screen,
        ),
      );
      setTip(null);
    };
    const context = (e: MouseEvent) => {
      e.preventDefault();
      const local = world.toLocal({ x: e.offsetX, y: e.offsetY });
      setTip(null);
      cb.current.onContext(pixelToHex(local.x, local.y), { x: e.offsetX, y: e.offsetY });
    };
    const resize = () => (fitted ? fit() : apply(clampCamera(cam, bounds, app.screen)));
    app.stage.on('pointerdown', down);
    app.stage.on('pointerup', up);
    app.stage.on('pointerupoutside', up);
    app.stage.on('pointertap', tap);
    app.stage.on('pointermove', move);
    app.stage.on('pointerleave', leave);
    app.canvas.addEventListener('wheel', wheel, { passive: false });
    app.canvas.addEventListener('contextmenu', context);
    fit();
    app.renderer.on('resize', resize);
    const tick = () => sky.tick?.(performance.now() / 1000);
    if (!reducedMotion()) app.ticker.add(tick);
    setRoot(world);
    return () => {
      setRoot(null);
      if (!app.renderer) return;
      app.ticker.remove(tick);
      fitRef.current = () => {};
      centreRef.current = () => {};
      app.canvas.removeEventListener('contextmenu', context);
      app.stage.off('pointerdown', down);
      app.stage.off('pointerup', up);
      app.stage.off('pointerupoutside', up);
      app.stage.off('pointertap', tap);
      app.stage.off('pointermove', move);
      app.stage.off('pointerleave', leave);
      app.canvas.removeEventListener('wheel', wheel);
      app.renderer.off('resize', resize);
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
      fleets(view, selectedFleet, idle, mode === 'counters' && zoomed ? icons : null),
    ];
    layers[layers.length - 1]!.node.visible = !peek;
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
  }, [app, root, view, selectedFleet, focusStar, idle, route, supply, mode, zoomed, icons, peek]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (e.key === 'f') fitRef.current();
      if (e.key === 'n') cb.current.onNext();
      if (e.key === 'v') cb.current.onMode(modeRef.current === 'system' ? 'counters' : 'system');
      if (e.key === 't') setPeek(true);
    };
    const release = (e: KeyboardEvent) => {
      if (e.key === 't') setPeek(false);
    };
    const blur = () => setPeek(false);
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', blur);
    };
  }, []);

  useEffect(() => {
    if (props.centre) centreRef.current(props.centre.hex);
  }, [props.centre]);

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
      {props.notice && (
        <div className="board-notice" role="status">
          {props.notice}
        </div>
      )}
      {props.children}
      <div className="board-tools">
        <Segmented
          label="View (V)"
          value={mode}
          options={[
            ['system', 'System'],
            ['counters', 'Counters'],
          ]}
          onChange={props.onMode}
        />
        {props.tools}
        <button
          type="button"
          onClick={() => fitRef.current()}
          title="Fit the map to the screen (F)"
        >
          Fit
        </button>
      </div>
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
