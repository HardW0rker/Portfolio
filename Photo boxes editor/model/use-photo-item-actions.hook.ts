import { useDeleteListingMutation, useUpdateListingMutation } from '@entities/listing';
import {
  type BoxNormalized,
  useCreatePhotoItemMutation,
  useMergePhotoItemsMutation,
  useSetPhotoItemBoxMutation,
} from '@entities/photo-item';
import { useApiErrorSnackbar, useSnackbar } from '@shared/ui/snackbar';
import { useTranslation } from 'react-i18next';

import type { IMutationOutcome, IPhotoItemActions } from './types';

/**
 * The requests of the items editor on one photo; a refusal goes to the snackbar.
 * @example
 * const { createItem, setBox, isPending } = usePhotoItemActions(1, 42);
 * const listingId = await createItem({ x: 10, y: 10, w: 30, h: 40 }); // null when refused
 */
const usePhotoItemActions = (workspaceId: number, mediaId: number): IPhotoItemActions => {
  const { t } = useTranslation();
  const [create, createState] = useCreatePhotoItemMutation();
  const [setItemBox, setBoxState] = useSetPhotoItemBoxMutation();
  const [mergeItems, mergeState] = useMergePhotoItemsMutation();
  const [updateListing, updateState] = useUpdateListingMutation();
  const [deleteListingRequest, deleteState] = useDeleteListingMutation();
  const { showMessage } = useSnackbar();
  const showApiError = useApiErrorSnackbar();
  const ids = { workspaceId, mediaId };

  const isDone = ({ error }: IMutationOutcome, message?: string): boolean => {
    if (error) showApiError(error);
    else if (message) showMessage(message, 'success');
    return !error;
  };

  const createItem = async (box: BoxNormalized): Promise<string | null> => {
    const result = await create({ ...ids, box });
    return isDone(result, t('photo-items:messages.created')) ? (result.data ?? null) : null;
  };

  const setBox = async (listingId: string, box: BoxNormalized | null): Promise<boolean> =>
    isDone(await setItemBox({ ...ids, listingId, box }));

  const merge = async (listingIds: string[], box: BoxNormalized | null): Promise<boolean> =>
    isDone(await mergeItems({ ...ids, listingIds, box }), t('photo-items:messages.merged'));

  const markAwaiting = async (listingId: string): Promise<boolean> =>
    isDone(await updateListing({ workspaceId, listingId, awaitingPhoto: true }));

  const deleteListing = async (listingId: string): Promise<boolean> =>
    isDone(
      await deleteListingRequest({ workspaceId, listingId }),
      t('photo-items:messages.deleted'),
    );

  const isPending = [createState, setBoxState, mergeState, updateState, deleteState].some(
    ({ isLoading }) => isLoading,
  );

  return { createItem, setBox, merge, markAwaiting, deleteListing, isPending };
};

export { usePhotoItemActions };
