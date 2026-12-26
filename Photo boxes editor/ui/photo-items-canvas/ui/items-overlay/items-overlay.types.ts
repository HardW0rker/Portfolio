import type { PhotoItemsNormalized } from '@entities/photo-item';

import type { IPhotoItemsEditorState } from '../../../../model';

interface IItemsOverlayProps {
  /** The photo's workspace. */
  workspaceId: number;
  /** The photo and its items. */
  photo: PhotoItemsNormalized;
  /** The editor's state. */
  editor: Pick<
    IPhotoItemsEditorState,
    'selectedId' | 'mode' | 'checkedIds' | 'select' | 'toggle' | 'commitBox'
  >;
  /** The viewer may change boxes; otherwise a press only selects. */
  canEdit: boolean;
}

export type { IItemsOverlayProps };
