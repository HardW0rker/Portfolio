import { isPhotoItemEditable } from '@entities/photo-item';
import { useEffect, useRef } from 'react';

import { isSameBox, nudgeBox } from '../lib/box-geometry';
import { KEY_OWNERS_SELECTOR } from './config';
import type { IBoxInputArgs } from './types';

// [Guard] a shortcut with a modifier, and keys typed into a field, a dialog or a menu, are not the
// photo's
const isIgnored = ({ altKey, ctrlKey, metaKey, target }: KeyboardEvent): boolean => {
  const isOwned =
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest(KEY_OWNERS_SELECTOR) !== null);
  return altKey || ctrlKey || metaKey || isOwned;
};

/**
 * Arrow keys for the selected editable box: an arrow moves it by 1%, Shift with an arrow resizes
 * it, and the release of the keys saves it.
 * @example
 * useBoxKeys({ workspaceId, photo, editor, canEdit, showBox, commit, clear, drafts });
 */
const useBoxKeys = (args: IBoxInputArgs): void => {
  const { photo, editor, canEdit, showBox, commit, drafts } = args;
  // The item whose box the arrows moved and nothing has saved yet.
  const keyDraftRef = useRef<string | null>(null);
  const selected = photo.items.find(({ listingId }) => listingId === editor.selectedId);
  const isEditable =
    canEdit && editor.mode === 'select' && !!selected && isPhotoItemEditable(selected);
  const target = isEditable && selected.box ? selected.listingId : null;
  const shown = target && (drafts[target]?.box ?? selected?.box);

  const handleKeyDown = (event: KeyboardEvent): void => {
    const box = target && shown && nudgeBox(shown, event.key, event.shiftKey);
    if (!target || !box || event.defaultPrevented || isIgnored(event)) return;
    // [Guard] the arrows would scroll the page
    event.preventDefault();
    showBox({ key: target, listingId: target }, box);
    keyDraftRef.current = target;
  };

  // [Cond] any key's release saves (a modifier can outlast the arrow), and so does leaving the
  // window or the tab, where the release is never heard
  const flush = (): void => {
    const listingId = keyDraftRef.current;
    keyDraftRef.current = null;
    const box = listingId && drafts[listingId]?.box;
    const saved = photo.items.find((item) => item.listingId === listingId)?.box ?? null;
    if (listingId && box && !isSameBox(box, saved)) commit({ key: listingId, listingId }, box);
  };

  const handleVisibilityChange = (): void => {
    if (document.hidden) flush();
  };

  // The photo takes no focus (its boxes are reached through the list), so the keys are heard on the
  // page while a box is selected; the handlers read this render's boxes, hence each render.
  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', flush);
    window.addEventListener('blur', flush);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', flush);
      window.removeEventListener('blur', flush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  });
};

export { useBoxKeys };
