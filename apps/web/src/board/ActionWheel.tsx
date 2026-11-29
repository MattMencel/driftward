import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Effect, WheelItem } from '../wheels';

const RADIUS = 96;
const EDGE = RADIUS + 70;

export interface WheelProps {
  readonly at: { readonly x: number; readonly y: number };
  readonly title: string;
  readonly items: readonly WheelItem[];
  readonly empty: string;
  readonly onPick: (effect: Effect) => void;
  readonly onClose: () => void;
}

const clamp = (v: number, room: number) => Math.min(Math.max(v, EDGE), Math.max(EDGE, room - EDGE));

export const ActionWheel = ({ at, title, items, empty, onPick, onClose }: WheelProps) => {
  const [path, setPath] = useState<number[]>([]);
  const host = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = host.current;
    if (el) setRoom({ width: el.clientWidth, height: el.clientHeight });
  }, []);
  const ring = path.reduce<readonly WheelItem[]>((list, i) => {
    const g = list[i];
    return g?.kind === 'group' ? g.children : list;
  }, items);
  const label = path.length > 0 ? findLabel(items, path) : title;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (path.length > 0) setPath(path.slice(0, -1));
      else onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [path, onClose]);

  const x = clamp(at.x, room.width);
  const y = clamp(at.y, room.height);

  return (
    <div
      ref={host}
      className="wheel-backdrop"
      role="dialog"
      aria-label={title}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {items.length === 0 ? (
        <div className="wheel-empty" role="status" style={{ left: x, top: y }}>
          {empty}
        </div>
      ) : (
        <>
          <button
            type="button"
            className="wheel-hub"
            style={{ left: x, top: y }}
            onClick={() => (path.length > 0 ? setPath(path.slice(0, -1)) : onClose())}
            aria-label={path.length > 0 ? `Back from ${label}` : `Close ${title}`}
          >
            {path.length > 0 && <span className="wheel-back">‹</span>}
            {label}
          </button>
          {ring.map((item, i) => {
            const a = (i / ring.length) * Math.PI * 2 - Math.PI / 2;
            const disabled = item.disabled;
            return (
              <button
                type="button"
                key={item.label}
                className={['wheel-item', item.kind === 'action' && item.active ? 'on' : '']
                  .join(' ')
                  .trim()}
                style={{ left: x + RADIUS * Math.cos(a), top: y + RADIUS * Math.sin(a) }}
                disabled={!!disabled}
                title={disabled || undefined}
                onClick={() => {
                  if (item.kind === 'group') setPath([...path, i]);
                  else onPick(item.effect);
                }}
              >
                {item.label}
                {item.kind === 'group' && ' ›'}
                {disabled && <small>{disabled}</small>}
              </button>
            );
          })}
        </>
      )}
    </div>
  );
};

const findLabel = (items: readonly WheelItem[], path: readonly number[]): string => {
  let list = items;
  let name = '';
  for (const i of path) {
    const item = list[i];
    if (!item) break;
    name = item.label;
    list = item.kind === 'group' ? item.children : [];
  }
  return name;
};
