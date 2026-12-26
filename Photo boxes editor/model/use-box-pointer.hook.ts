import type { MouseEvent } from 'react';

import { toPhotoPoint } from '../lib/box-geometry';
import { getPressAction } from '../lib/press-action';
import { withDraft } from '../lib/shown-boxes';
import { CORNER_REACH_PX } from './config';
import type { IBoxInputArgs, IBoxPointerHandlers } from './types';
import { useBoxDrag } from './use-box-drag.hook';

/**
 * Pointer handlers of the photo's overlay, for a mouse, a finger or a pen: a press selects an item
 * or starts a box drag, a click ticks an item for a merge.
 * @example
 * const handlers = useBoxPointer({ workspaceId, photo, editor, canEdit, showBox, commit, clear, drafts });
 * <svg {...handlers} />;
 */
const useBoxPointer = (args: IBoxInputArgs): IBoxPointerHandlers => {
  const { photo, editor, canEdit, drafts } = args;
  const { start, drop, ...dragHandlers } = useBoxDrag(args);

  // [Guard] the press hits the boxes as drawn: a draft stands in place of its item's saved box
  const getAction = (event: MouseEvent<SVGSVGElement>): ReturnType<typeof getPressAction> => {
    const rect = event.currentTarget.getBoundingClientRect();
    const reach = {
      x: (CORNER_REACH_PX / rect.width) * 100,
      y: (CORNER_REACH_PX / rect.height) * 100,
    };
    const context = { selectedId: editor.selectedId, mode: editor.mode, canEdit, reach };
    const point = toPhotoPoint(event.clientX, event.clientY, rect);
    return getPressAction(withDraft(photo.items, drafts), context, point);
  };

  const onPointerDown: IBoxPointerHandlers['onPointerDown'] = (event) => {
    // [Guard] a second finger makes the gesture a pinch or a pan: the drag gives way to it
    if (drop()) return;
    if (!event.isPrimary || event.button !== 0 || editor.mode === 'merge') return;
    const action = getAction(event);
    if (action?.type === 'select') editor.select(action.listingId);
    if (action?.type !== 'drag') return;
    start(event, action.drag);
    if (action.drag.listingId) editor.select(action.drag.listingId);
  };

  const onClick: IBoxPointerHandlers['onClick'] = (event) => {
    // [Cond] a tick waits for the click, which the browser skips after a pan or a drag past slop
    const action = editor.mode === 'merge' ? getAction(event) : null;
    if (action?.type === 'toggle') editor.toggle(action.listingId);
  };

  return { onPointerDown, onClick, ...dragHandlers };
};

export { useBoxPointer };
