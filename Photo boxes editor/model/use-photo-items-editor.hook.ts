import type { BoxNormalized, PhotoItemsNormalized } from '@entities/photo-item';
import { toggleListItem } from '@shared/lib/utils';
import { useState } from 'react';

import { unionBox } from '../lib/box-geometry';
import type { IPhotoItemsEditorState, PhotoItemsMode } from './types';
import { usePhotoItemActions } from './use-photo-item-actions.hook';

/**
 * State of the items editor on one photo: the selected item, the mode, the ticks for a merge, and
 * the requests that change them.
 * @example
 * const editor = usePhotoItemsEditor(1, photo);
 * editor.changeMode('add');
 */
const usePhotoItemsEditor = (
  workspaceId: number,
  photo: PhotoItemsNormalized,
): IPhotoItemsEditorState => {
  const [selectedId, select] = useState<string | null>(null);
  const [mode, setMode] = useState<PhotoItemsMode>('select');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const {
    createItem,
    setBox,
    merge: mergeItems,
    ...actions
  } = usePhotoItemActions(workspaceId, photo.mediaId);

  const changeMode = (next: PhotoItemsMode): void => {
    setMode(next);
    setCheckedIds([]);
  };

  const toggle = (listingId: string): void =>
    setCheckedIds((ids) => toggleListItem(ids, listingId));

  const commitBox = async (
    listingId: string | null,
    box: BoxNormalized | null,
  ): Promise<string | null> => {
    if (listingId) return (await setBox(listingId, box)) ? listingId : null;
    const createdId = box && (await createItem(box));
    if (createdId) select(createdId);
    if (createdId) changeMode('select');
    return createdId;
  };

  const merge = async (): Promise<void> => {
    const boxes = photo.items.flatMap(({ listingId, box }) =>
      box && checkedIds.includes(listingId) ? [box] : [],
    );
    if (!(await mergeItems(checkedIds, unionBox(boxes)))) return;
    select(checkedIds[0] ?? null);
    changeMode('select');
  };

  return { ...actions, selectedId, mode, checkedIds, select, changeMode, toggle, commitBox, merge };
};

export { usePhotoItemsEditor };
