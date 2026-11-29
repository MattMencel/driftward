export interface Camera {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export const MAX_SCALE = 4;
const PAD = 16;

const axis = (start: number, size: number, room: number) =>
  size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, start));

export const fitScale = (bounds: Rect, screen: Size): number =>
  Math.min((screen.width - PAD * 2) / bounds.width, (screen.height - PAD * 2) / bounds.height);

export const clampCamera = (cam: Camera, bounds: Rect, screen: Size): Camera => {
  const { scale } = cam;
  const left = axis(cam.x + bounds.x * scale, bounds.width * scale, screen.width);
  const top = axis(cam.y + bounds.y * scale, bounds.height * scale, screen.height);
  return { scale, x: left - bounds.x * scale, y: top - bounds.y * scale };
};

export const fitCamera = (bounds: Rect, screen: Size): Camera =>
  clampCamera({ scale: fitScale(bounds, screen), x: 0, y: 0 }, bounds, screen);

export const zoomAt = (
  cam: Camera,
  point: { readonly x: number; readonly y: number },
  factor: number,
  bounds: Rect,
  screen: Size,
): Camera => {
  const min = fitScale(bounds, screen);
  const scale = Math.min(Math.max(min, MAX_SCALE), Math.max(min, cam.scale * factor));
  const k = scale / cam.scale;
  return clampCamera(
    { scale, x: point.x - (point.x - cam.x) * k, y: point.y - (point.y - cam.y) * k },
    bounds,
    screen,
  );
};
