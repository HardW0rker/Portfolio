import { useRef } from 'react';

import { dragBox, isPastTap, toPhotoPoint } from '../lib/box-geometry';
import { MIN_BOX_SIDE } from './config';
import type { IActiveDrag, IBoxDragHandlers, IBoxInputArgs } from './types';

/**
 * A box drag on the photo's overlay: started by a press, the box follows the pointer once it goes
 * past a tap's jitter, and the release saves it. Only the pointer that pressed drives it.
 * @example
 * const { start, onPointerMove, onPointerUp, onPointerCancel } = useBoxDrag(args);
 */
const useBoxDrag = ({ showBox, commit, clear }: IBoxInputArgs): IBoxDragHandlers => {
  // Refs, not state: a release can come before React renders the last move; each draw's own token.
  const dragRef = useRef<IActiveDrag | null>(null);
  const drawsRef = useRef(0);

  // [Guard] a second finger on the photo is not the drag's: it neither moves nor saves the box
  const getOwnDrag = (pointerId: number): IActiveDrag | null =>
    dragRef.current?.pointerId === pointerId ? dragRef.current : null;

  const start: IBoxDragHandlers['start'] = (event, drag) => {
    // [Guard] the moves and the release keep coming to the overlay when the pointer leaves it
    event.currentTarget.setPointerCapture(event.pointerId);
    const { clientX: pressX, clientY: pressY, pointerId } = event;
    drawsRef.current += 1;
    const target = { key: drag.listingId ?? `draw-${drawsRef.current}`, listingId: drag.listingId };
    dragRef.current = { drag, box: drag.start, pressX, pressY, isMoved: false, pointerId, target };
  };

  const onPointerMove: IBoxDragHandlers['onPointerMove'] = (event) => {
    const current = getOwnDrag(event.pointerId);
    if (!current || (!current.isMoved && !isPastTap(current, event))) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const box = dragBox(current.drag, toPhotoPoint(event.clientX, event.clientY, rect));
    dragRef.current = { ...current, box, isMoved: true };
    showBox(current.target, box);
  };

  const onPointerUp: IBoxDragHandlers['onPointerUp'] = (event) => {
    const current = getOwnDrag(event.pointerId);
    if (current) dragRef.current = null;
    if (!current?.isMoved) return;
    const { drag, box, target } = current;
    // [Cond] a box too small to draw is dropped; a press that did not move only selected
    if (drag.kind === 'draw' && Math.min(box.w, box.h) < MIN_BOX_SIDE) clear(target.key);
    else commit(target, box);
  };

  const drop: IBoxDragHandlers['drop'] = () => {
    const current = dragRef.current;
    if (current?.isMoved) clear(current.target.key);
    dragRef.current = null;
    return current !== null;
  };

  const onPointerCancel: IBoxDragHandlers['onPointerCancel'] = (event) => {
    if (getOwnDrag(event.pointerId)) drop();
  };

  return { start, onPointerMove, onPointerUp, onPointerCancel, drop };
};

export { useBoxDrag };
