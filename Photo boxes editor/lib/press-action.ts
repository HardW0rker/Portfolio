import {
  type BoxNormalized,
  isPhotoItemEditable,
  type PhotoItemNormalized,
} from '@entities/photo-item';

import { BOX_CORNERS } from '../model/config';
import type {
  BoxCorner,
  BoxedPhotoItemNormalized,
  IBoxDrag,
  IPoint,
  IPressContext,
  PressAction,
} from '../model/types';

const hasBox = (item: PhotoItemNormalized): item is BoxedPhotoItemNormalized => item.box !== null;

const contains = ({ x, y, w, h }: BoxNormalized, point: IPoint): boolean =>
  point.x >= x && point.x <= x + w && point.y >= y && point.y <= y + h;

const area = ({ w, h }: BoxNormalized): number => w * h;

// [Cond] a corner grabs `reach` outside the box but at most a quarter of the box inside it, so a
// small box keeps a middle that moves it
const isNearCorner = (
  box: BoxNormalized,
  corner: BoxCorner,
  point: IPoint,
  reach: IPoint,
): boolean => {
  const isRight = corner.endsWith('e');
  const isBottom = corner.startsWith('s');
  const outX = isRight ? point.x - box.x - box.w : box.x - point.x;
  const outY = isBottom ? point.y - box.y - box.h : box.y - point.y;
  const inX = Math.min(reach.x, box.w / 4);
  const inY = Math.min(reach.y, box.h / 4);
  return outX <= reach.x && outY <= reach.y && outX >= -inX && outY >= -inY;
};

// The selected item wins where boxes overlap, then the smallest box: it lies on top of the others.
const findItemAt = (
  items: readonly PhotoItemNormalized[],
  selectedId: string | null,
  point: IPoint,
): BoxedPhotoItemNormalized | undefined => {
  const under = items.filter(hasBox).filter(({ box }) => contains(box, point));
  const smallest = under.reduce<BoxedPhotoItemNormalized | undefined>(
    (best, item) => (best && area(best.box) <= area(item.box) ? best : item),
    undefined,
  );
  return under.find(({ listingId }) => listingId === selectedId) ?? smallest;
};

const newDraw = (listingId: string | null, point: IPoint): IBoxDrag => ({
  kind: 'draw',
  listingId,
  origin: point,
  start: { ...point, w: 0, h: 0 },
  corner: 'se',
});

/**
 * What a press at the point does: in `merge` mode it ticks an editable item; in `add` mode it
 * draws a new item; else a corner of the selected box resizes it, an editable box moves, a
 * read-only box is selected, and empty space draws the box of a selected item that has none or
 * clears the selection.
 * @example
 * getPressAction(items, { selectedId: null, mode: 'add', canEdit: true, reach }, { x: 5, y: 5 });
 * // { type: 'drag', drag: { kind: 'draw', listingId: null, … } }
 */
const getPressAction = (
  items: readonly PhotoItemNormalized[],
  { selectedId, mode, canEdit, reach }: IPressContext,
  point: IPoint,
): PressAction | null => {
  if (mode === 'add') return canEdit ? { type: 'drag', drag: newDraw(null, point) } : null;
  const isEditable = (item?: PhotoItemNormalized): boolean =>
    canEdit && !!item && isPhotoItemEditable(item);
  const selected = items.find(({ listingId }) => listingId === selectedId);
  const selectedBox = selected && hasBox(selected) ? selected : undefined;
  const corner = BOX_CORNERS.find(
    (each) => selectedBox && isNearCorner(selectedBox.box, each, point, reach),
  );
  const hit = corner ? selectedBox : findItemAt(items, selectedId, point);
  if (mode === 'merge') {
    return hit && isEditable(hit) ? { type: 'toggle', listingId: hit.listingId } : null;
  }
  if (hit && isEditable(hit)) {
    const { listingId, box } = hit;
    const kind = corner ? 'resize' : 'move';
    return {
      type: 'drag',
      drag: { kind, listingId, origin: point, start: box, corner: corner ?? 'se' },
    };
  }
  if (hit) return { type: 'select', listingId: hit.listingId };
  if (selected && isEditable(selected) && !selected.box) {
    return { type: 'drag', drag: newDraw(selected.listingId, point) };
  }
  return { type: 'select', listingId: null };
};

export { getPressAction };
