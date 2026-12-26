import type { PhotoItemsNormalized } from '@entities/photo-item';

import type { BoxDrafts, IBoxDraft, IBoxSaveResult } from '../model/types';
import { isSameBox } from './box-geometry';

/**
 * The drafts without one of them.
 * @example
 * withoutDraft({ a1: draft, b2: other }, 'a1'); // { b2: other }
 */
const withoutDraft = (drafts: BoxDrafts, key: string): BoxDrafts => {
  return Object.fromEntries(Object.entries(drafts).filter(([own]) => own !== key));
};

/**
 * The drafts once the last save of one settled: a refused box goes, a saved one stays shown, now
 * stamped with when it was sent, until a list that holds it lands. A box dragged or typed again
 * since is the newer one and stays as it is.
 * @example
 * const draft = { listingId: 'a1', box, sentAt: null, createdId: null };
 * settleDraft({ a1: draft }, 'a1', { savedId: 'a1', box, sentAt: 5 }); // { a1: { …draft, sentAt: 5 } }
 * settleDraft({ a1: draft }, 'a1', { savedId: null, box, sentAt: 5 }); // {}
 */
const settleDraft = (drafts: BoxDrafts, key: string, result: IBoxSaveResult): BoxDrafts => {
  const draft = drafts[key];
  if (!draft || !isSameBox(draft.box, result.box)) return drafts;
  if (!result.savedId) return withoutDraft(drafts, key);
  const createdId = draft.listingId === null ? result.savedId : null;
  return { ...drafts, [key]: { ...draft, sentAt: result.sentAt, createdId } };
};

// [Cond] a saved box is held by a list requested after its save was sent, or by any list that
// already has it (a new box: has its listing); a box still dragged, typed or saved is never held
const isHeld = (
  photo: PhotoItemsNormalized,
  landedAt: number | null,
  draft: IBoxDraft,
): boolean => {
  if (draft.sentAt === null) return false;
  if (landedAt !== null && landedAt > draft.sentAt) return true;
  const listingId = draft.listingId ?? draft.createdId;
  const item = photo.items.find((own) => own.listingId === listingId);
  return draft.listingId === null ? !!item : !!item && isSameBox(item.box, draft.box);
};

/**
 * The drafts a landed list does not hold yet; the same object when it holds none of them.
 * `landedAt` is when the list's request started (ms since the epoch); null while one is running.
 * @example
 * const saved = { listingId: 'a1', box, sentAt: 5, createdId: null };
 * retireDrafts({ a1: saved }, photo, 9); // {}
 * retireDrafts({ a1: { …saved, sentAt: null } }, photo, 9); // the same drafts
 */
const retireDrafts = (
  drafts: BoxDrafts,
  photo: PhotoItemsNormalized,
  landedAt: number | null,
): BoxDrafts => {
  const kept = Object.entries(drafts).filter(([, draft]) => !isHeld(photo, landedAt, draft));
  return kept.length === Object.keys(drafts).length ? drafts : Object.fromEntries(kept);
};

export { retireDrafts, settleDraft, withoutDraft };
