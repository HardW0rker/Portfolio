import { useListPhotoItemsQuery } from '@entities/photo-item';
import { useEffect, useState } from 'react';

import { retireDrafts, settleDraft, withoutDraft } from '../lib/box-drafts';
import { fitBox } from '../lib/box-geometry';
import type { BoxDrafts, IBoxCanvasArgs, IBoxCanvasState, IBoxInputArgs } from './types';
import { useBoxKeys } from './use-box-keys.hook';
import { useBoxPointer } from './use-box-pointer.hook';
import { useBoxSaves } from './use-box-saves.hook';

/**
 * The photo's overlay: the boxes being dragged, moved with the arrows or drawn, shown in place of
 * the saved ones while they are saved and until a list that holds them lands, and the handlers that
 * change them.
 * @example
 * const { drafts, handlers } = useBoxCanvas({ workspaceId, photo, editor, canEdit });
 * <svg {...handlers} />;
 */
const useBoxCanvas = (args: IBoxCanvasArgs): IBoxCanvasState => {
  const { workspaceId, photo, editor } = args;
  const [drafts, setDrafts] = useState<BoxDrafts>({});
  // [Boundary] RTK writes a list only from the request started last, so a list on screen with no
  // request running comes from the request started at `startedTimeStamp`
  const { landedAt } = useListPhotoItemsQuery(
    { workspaceId, mediaId: photo.mediaId },
    {
      selectFromResult: ({ startedTimeStamp, isFetching, isError }) => ({
        landedAt: isFetching || isError ? null : (startedTimeStamp ?? null),
      }),
    },
  );

  // A landed list retires the saved boxes it holds; the boxes still dragged, typed or saved stay.
  useEffect(() => {
    setDrafts((current) => retireDrafts(current, photo, landedAt));
  }, [photo, landedAt]);

  const saves = useBoxSaves(editor.commitBox, (key, result) =>
    setDrafts((current) => settleDraft(current, key, result)),
  );

  const showBox: IBoxInputArgs['showBox'] = ({ key, listingId }, box) =>
    setDrafts((current) => ({
      ...current,
      [key]: { listingId, box, sentAt: null, createdId: null },
    }));

  const clear: IBoxInputArgs['clear'] = (key) => setDrafts((current) => withoutDraft(current, key));

  const commit: IBoxInputArgs['commit'] = (target, box) => {
    const fitted = fitBox(box);
    showBox(target, fitted);
    saves.save(target, fitted);
  };

  const inputArgs = { ...args, showBox, commit, clear, drafts };
  const handlers = useBoxPointer(inputArgs);
  useBoxKeys(inputArgs);

  return { drafts, handlers };
};

export { useBoxCanvas };
