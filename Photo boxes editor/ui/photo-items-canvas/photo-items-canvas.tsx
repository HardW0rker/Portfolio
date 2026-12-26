import { getMediaFileUrl } from '@entities/media';
import { ErrorBlock } from '@shared/ui/error-block';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { IPhotoItemsCanvasProps, PhotoLoadStatus } from './photo-items-canvas.types';
import { ItemsOverlay } from './ui';

import './photo-items-canvas.scss';

const PhotoItemsCanvas = (props: IPhotoItemsCanvasProps): ReactElement => {
  const { workspaceId, photo, editor, canEdit } = props;
  //#region TRANSLATION
  const { t } = useTranslation();
  //#endregion

  //#region STATE
  const [status, setStatus] = useState<PhotoLoadStatus>('loading');
  //#endregion

  //#region COMPUTED
  // [Guard] boxes are drawn, and the arrows move them, only over a photo that is on screen
  const overlay = status === 'loaded' && (
    <ItemsOverlay workspaceId={workspaceId} photo={photo} editor={editor} canEdit={canEdit} />
  );
  //#endregion

  //#region HANDLER
  const handleLoad = (): void => setStatus('loaded');

  const handleError = (): void => setStatus('error');
  //#endregion

  if (status === 'error') return <ErrorBlock message={t('photo-items:page.photoError')} />;

  return (
    <div className="photo-items-canvas">
      <img
        className="photo-items-canvas__photo"
        src={getMediaFileUrl(workspaceId, photo.mediaId, photo.createdAt)}
        alt={t('photo-items:page.photoAlt')}
        width={photo.width}
        height={photo.height}
        onLoad={handleLoad}
        onError={handleError}
      />
      {overlay}
    </div>
  );
};

export { PhotoItemsCanvas };
