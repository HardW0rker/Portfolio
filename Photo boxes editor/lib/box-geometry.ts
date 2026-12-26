import type { BoxNormalized } from '@entities/photo-item';

import { ARROW_STEPS, MIN_BOX_SIDE, OPPOSITE_CORNERS, TAP_SLOP_PX } from '../model/config';
import type { BoxCorner, IActiveDrag, IBoxDrag, IPoint } from '../model/types';

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * A pointer position as a point on the photo, kept inside it.
 * @example
 * toPhotoPoint(150, 50, { left: 100, top: 0, width: 200, height: 100 }); // { x: 25, y: 50 }
 */
const toPhotoPoint = (
  clientX: number,
  clientY: number,
  { left, top, width, height }: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): IPoint => ({
  x: clamp(((clientX - left) / width) * 100, 0, 100),
  y: clamp(((clientY - top) / height) * 100, 0, 100),
});

/**
 * Whether the pointer went further than a tap's jitter from where it pressed, in screen pixels.
 * @example
 * isPastTap({ pressX: 10, pressY: 10 }, { clientX: 20, clientY: 10 }); // true
 */
const isPastTap = (
  { pressX, pressY }: Pick<IActiveDrag, 'pressX' | 'pressY'>,
  { clientX, clientY }: Pick<PointerEvent, 'clientX' | 'clientY'>,
): boolean => {
  return Math.hypot(clientX - pressX, clientY - pressY) >= TAP_SLOP_PX;
};

/**
 * The box with two opposite corners at these points.
 * @example
 * boxBetween({ x: 30, y: 10 }, { x: 10, y: 40 }); // { x: 10, y: 10, w: 20, h: 30 }
 */
const boxBetween = (a: IPoint, b: IPoint): BoxNormalized => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(a.x - b.x),
  h: Math.abs(a.y - b.y),
});

/**
 * The box shifted by the offset, stopped at the photo's edges.
 * @example
 * moveBox({ x: 80, y: 0, w: 20, h: 10 }, 5, 5); // { x: 80, y: 5, w: 20, h: 10 }
 */
const moveBox = (box: BoxNormalized, dx: number, dy: number): BoxNormalized => ({
  ...box,
  x: clamp(box.x + dx, 0, 100 - box.w),
  y: clamp(box.y + dy, 0, 100 - box.h),
});

/**
 * Where a corner of the box is.
 * @example
 * getCornerPoint({ x: 10, y: 20, w: 30, h: 40 }, 'se'); // { x: 40, y: 60 }
 */
const getCornerPoint = ({ x, y, w, h }: BoxNormalized, corner: BoxCorner): IPoint => ({
  x: corner.endsWith('e') ? x + w : x,
  y: corner.startsWith('s') ? y + h : y,
});

// The value kept at least `MIN_BOX_SIDE` away from the fixed one, on its side of it; on the other
// side where the photo's edge leaves no room there.
const apart = (fixed: number, value: number): number => {
  const isAfter = value >= fixed ? fixed + MIN_BOX_SIDE <= 100 : fixed - MIN_BOX_SIDE < 0;
  return isAfter ? Math.max(value, fixed + MIN_BOX_SIDE) : Math.min(value, fixed - MIN_BOX_SIDE);
};

/**
 * The box with one corner dragged to the point and the opposite corner fixed, each side at least
 * `MIN_BOX_SIDE`; it flips when the corner crosses that one.
 * @example
 * resizeBox({ x: 10, y: 10, w: 20, h: 20 }, 'se', { x: 50, y: 40 }); // { x: 10, y: 10, w: 40, h: 30 }
 * resizeBox({ x: 10, y: 10, w: 20, h: 20 }, 'se', { x: 10.5, y: 40 }); // { x: 10, y: 10, w: 2, h: 30 }
 */
const resizeBox = (box: BoxNormalized, corner: BoxCorner, point: IPoint): BoxNormalized => {
  const fixed = getCornerPoint(box, OPPOSITE_CORNERS[corner]);
  return boxBetween(fixed, { x: apart(fixed.x, point.x), y: apart(fixed.y, point.y) });
};

/**
 * The box a drag gives at the pointer's point.
 * @example
 * dragBox({ kind: 'move', origin: { x: 0, y: 0 }, start: box, … }, { x: 5, y: 0 }); // box 5% right
 */
const dragBox = ({ kind, origin, start, corner }: IBoxDrag, point: IPoint): BoxNormalized => {
  if (kind === 'draw') return boxBetween(origin, point);
  if (kind === 'resize') return resizeBox(start, corner, point);
  return moveBox(start, point.x - origin.x, point.y - origin.y);
};

/**
 * The box as it is saved: each side at least `MIN_BOX_SIDE`, inside the photo, to 2 decimals as
 * the server keeps it.
 * @example
 * fitBox({ x: 99.5, y: 10, w: 0.5, h: 33.3333 }); // { x: 98, y: 10, w: 2, h: 33.33 }
 */
const fitBox = (box: BoxNormalized): BoxNormalized => {
  const w = clamp(box.w, MIN_BOX_SIDE, 100);
  const h = clamp(box.h, MIN_BOX_SIDE, 100);
  return {
    x: round(clamp(box.x, 0, 100 - w)),
    y: round(clamp(box.y, 0, 100 - h)),
    w: round(w),
    h: round(h),
  };
};

/**
 * The box after an arrow key: moved by 1%, or with Shift resized by 1% from its top-left corner;
 * null for any other key.
 * @example
 * nudgeBox({ x: 10, y: 10, w: 20, h: 20 }, 'ArrowRight', true); // { x: 10, y: 10, w: 21, h: 20 }
 */
const nudgeBox = (box: BoxNormalized, key: string, isResize: boolean): BoxNormalized | null => {
  const step = ARROW_STEPS[key];
  if (!step) return null;
  if (!isResize) return moveBox(box, step.x, step.y);
  return {
    ...box,
    w: clamp(box.w + step.x, MIN_BOX_SIDE, 100 - box.x),
    h: clamp(box.h + step.y, MIN_BOX_SIDE, 100 - box.y),
  };
};

/**
 * The smallest box holding all the boxes; null when there are none.
 * @example
 * unionBox([{ x: 10, y: 10, w: 10, h: 10 }, { x: 30, y: 0, w: 10, h: 5 }]); // { x: 10, y: 0, w: 30, h: 20 }
 */
const unionBox = (boxes: readonly BoxNormalized[]): BoxNormalized | null => {
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map(({ x }) => x));
  const top = Math.min(...boxes.map(({ y }) => y));
  const right = Math.max(...boxes.map(({ x, w }) => x + w));
  const bottom = Math.max(...boxes.map(({ y, h }) => y + h));
  return fitBox({ x: left, y: top, w: right - left, h: bottom - top });
};

/**
 * Whether two boxes are the same.
 * @example
 * isSameBox({ x: 1, y: 2, w: 3, h: 4 }, { x: 1, y: 2, w: 3, h: 4 }); // true
 */
const isSameBox = (a: BoxNormalized | null, b: BoxNormalized | null): boolean =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);

export {
  boxBetween,
  dragBox,
  fitBox,
  getCornerPoint,
  isPastTap,
  isSameBox,
  moveBox,
  nudgeBox,
  resizeBox,
  toPhotoPoint,
  unionBox,
};
