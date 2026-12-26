import {
  isPhotoItemEditable,
  type PhotoItemNormalized,
  type PhotoItemsNormalized,
} from '@entities/photo-item';

import type { BoxDrafts, IPhotoItemsEditorState, IShownBox } from '../model/types';

/**
 * The items as the overlay draws them: each draft's box in place of its item's saved one.
 * @example
 * withDraft(photo.items, { a1: { listingId: 'a1', box, sentAt: null, createdId: null } }); // [{ listingId: 'a1', box, … }, …]
 */
const withDraft = (
  items: readonly PhotoItemNormalized[],
  drafts: BoxDrafts,
): PhotoItemNormalized[] => {
  return items.map((item) => {
    const draft = drafts[item.listingId];
    return draft ? { ...item, box: draft.box } : item;
  });
};

/**
 * The new items' boxes, drawn or being created, each under its draw's own token.
 * @example
 * getNewBoxes({ 'draw-1': { listingId: null, box, sentAt: null, createdId: null } }); // [{ key: 'draw-1', number: 0, box, … }]
 */
const getNewBoxes = (drafts: BoxDrafts): IShownBox[] => {
  return Object.entries(drafts).flatMap(([key, { listingId, box }]): IShownBox[] => {
    if (listingId !== null) return [];
    const flags = { isSelected: true, isLocked: false, isChecked: false, hasHandles: false };
    return [{ key, listingId, number: 0, box, ...flags }];
  });
};

/**
 * The boxes the overlay draws, the drafts in place of their items' saved boxes: the items that have
 * one, the selected last so that it lies on top, then the new items' boxes.
 * @example
 * getShownBoxes(photo, {}, editor, true); // [{ key: 'a1', listingId: 'a1', number: 1, box, isSelected: false, … }]
 */
const getShownBoxes = (
  photo: PhotoItemsNormalized,
  drafts: BoxDrafts,
  {
    selectedId,
    checkedIds,
    mode,
  }: Pick<IPhotoItemsEditorState, 'selectedId' | 'checkedIds' | 'mode'>,
  canEdit: boolean,
): IShownBox[] => {
  const shown = withDraft(photo.items, drafts).flatMap((item, index): IShownBox[] => {
    const { box, listingId } = item;
    if (!box) return [];
    const isSelected = listingId === selectedId;
    const isLocked = !isPhotoItemEditable(item);
    const isChecked = checkedIds.includes(listingId);
    const hasHandles = isSelected && !isLocked && canEdit && mode === 'select';
    return [
      {
        key: listingId,
        listingId,
        number: index + 1,
        box,
        isSelected,
        isLocked,
        isChecked,
        hasHandles,
      },
    ];
  });
  return [
    ...shown.sort((a, b) => Number(a.isSelected) - Number(b.isSelected)),
    ...getNewBoxes(drafts),
  ];
};

export { getShownBoxes, withDraft };
