import type { ReactNode } from 'react';
import { shapePoints } from './board/draw';
import { PLAYER_CSS, playerShape } from './board/palette';

export const Segmented = <T extends string | number>({
  label,
  value,
  options,
  onChange,
  full = false,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, ReactNode])[];
  onChange: (value: T) => void;
  full?: boolean;
}) => (
  <fieldset className={full ? 'seg full' : 'seg'} aria-label={label}>
    {options.map(([v, text]) => (
      <button
        type="button"
        key={String(v)}
        aria-pressed={v === value}
        className={v === value ? 'on' : ''}
        onClick={() => onChange(v)}
      >
        {text}
      </button>
    ))}
  </fieldset>
);

export const Stepper = ({
  label,
  value,
  onChange,
  min = 0,
  max = Number.POSITIVE_INFINITY,
  of,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  of?: number;
}) => {
  const set = (n: number) => onChange(Math.max(min, Math.min(max, n)));
  return (
    <span className="step">
      <button
        type="button"
        aria-label={`Fewer ${label}`}
        disabled={value <= min}
        onClick={() => set(value - 1)}
      >
        −
      </button>
      <input
        aria-label={label}
        inputMode="numeric"
        value={value}
        size={Math.max(2, String(value).length)}
        onChange={(e) => {
          const n = Number.parseInt(e.target.value, 10);
          set(Number.isNaN(n) ? min : n);
        }}
        onFocus={(e) => e.target.select()}
      />
      {of !== undefined && <span className="step-of">/{of}</span>}
      <button
        type="button"
        aria-label={`More ${label}`}
        disabled={value >= max}
        onClick={() => set(value + 1)}
      >
        +
      </button>
    </span>
  );
};

export const PlayerMark = ({ player, size = 16 }: { player: number; size?: number }) => (
  <svg
    className="mark"
    width={size}
    height={size}
    viewBox="-1.1 -1.1 2.2 2.2"
    aria-hidden="true"
    focusable="false"
  >
    <polygon
      points={shapePoints(playerShape(player), 0, 0, 0.85).join(' ')}
      fill={PLAYER_CSS[player]}
      stroke="#000"
      strokeWidth={0.12}
      strokeLinejoin="round"
    />
  </svg>
);
