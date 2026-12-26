import type { BoxNormalized } from '@entities/photo-item';
import { useRef } from 'react';

import type { IBoxSaveResult, IBoxSaves, IPhotoItemsEditorState } from './types';

/**
 * Box saves of the photo's items: one request in flight per item, then only the latest box saved
 * meanwhile; each new item is created at once. Calls back with the shown box's key once the last
 * save for it settles.
 * @example
 * const saves = useBoxSaves(editor.commitBox, (key, result) => settle(key, result));
 * saves.save({ key: 'a1', listingId: 'a1' }, { x: 10, y: 10, w: 30, h: 40 });
 */
const useBoxSaves = (
  commitBox: IPhotoItemsEditorState['commitBox'],
  onSettled: (key: string, result: IBoxSaveResult) => void,
): IBoxSaves => {
  // Per item with a save in flight, the box waiting for it; null while none waits.
  const queueRef = useRef(new Map<string, BoxNormalized | null>());

  const send = (listingId: string, box: BoxNormalized): void => {
    queueRef.current.set(listingId, null);
    const sentAt = Date.now();
    void commitBox(listingId, box).then((savedId) => {
      const waiting = queueRef.current.get(listingId);
      // [Cond] a refused save drops the box waiting for it as well
      if (savedId && waiting) {
        send(listingId, waiting);
        return;
      }
      queueRef.current.delete(listingId);
      onSettled(listingId, { savedId, box: waiting ?? box, sentAt });
    });
  };

  const save: IBoxSaves['save'] = ({ key, listingId }, box) => {
    // [Cond] each new item is a request of its own: two boxes drawn are two items
    if (listingId === null) {
      const sentAt = Date.now();
      void commitBox(null, box).then((savedId) => onSettled(key, { savedId, box, sentAt }));
      return;
    }
    if (queueRef.current.has(listingId)) queueRef.current.set(listingId, box);
    else send(listingId, box);
  };

  return { save };
};

export { useBoxSaves };
