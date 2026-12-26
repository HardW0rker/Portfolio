import type { PhotoItemsNormalized } from '@entities/photo-item';

import type { IPhotoItemsEditorState } from '../../model';

interface IPhotoItemsCanvasProps {
  /** Workspace of the photo. */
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

/** Where the photo's file is: on its way, on screen, or failed to load. */
type PhotoLoadStatus = 'loading' | 'loaded' | 'error';

export type { IPhotoItemsCanvasProps, PhotoLoadStatus };
