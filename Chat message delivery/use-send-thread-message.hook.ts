import { useDispatch } from 'react-redux';

import { useDraftCookie } from '@hooks';
import { v4 as uuidv4 } from 'uuid';

import {
  useCreatePostsMutation,
  usePostAttachmentsMutation
} from '../../api/chatsApiSlice';
import type { PostAttachmentsReturn } from '../../api/types';
import type { TSelectedChat } from '../../lib';
import { addSendingPoolPost, changeStatusSendingPoolPost } from '..';
import type { CreatePostDto } from '../types';

interface SendThreadMessageArgs {
  /** Thread the message belongs to. */
  threadId: number;
  /** Chat the thread belongs to — its number travels with the blocked-thread record. */
  chat: TSelectedChat;
  /** Text the thread will show: a typed message with its mentions flattened, or a button's own label. */
  content: string;
  /** Files attached to the message, if any. */
  documents?: File[];
  /** Mention ids parsed out of the typed message. */
  mentionIds?: number[];
  /** Roles mentioned in the typed message, if any. */
  roles?: string[];
  /** Set when the message is a bot button being pressed — the button's own type. */
  buttonType?: number;
}

/**
 * Sends a message to a thread — typed by the user or carried by a bot button: uploads the
 * attachments, registers the thread as waiting,
 * puts the message into the sending pool so it shows up at once, and marks it failed if the
 * request does not go through. What happens to it afterwards is useSendingPoolReconciler's.
 *
 * @returns `true` when the server accepted the message
 *
 * @example const sendMessage = useSendThreadMessage();
 * @example await sendMessage({ threadId, chat, content, documents, mentionIds, roles });
 * @example await sendMessage({ threadId, chat, content: button.content, buttonType: button.type });
 */
const useSendThreadMessage = (): ((
  _args: SendThreadMessageArgs
) => Promise<boolean>) => {
  //#region STORE
  const dispatch = useDispatch();
  //#endregion

  //#region QUERY
  const [createPosts] = useCreatePostsMutation();
  const [postAttachments] = usePostAttachmentsMutation();
  //#endregion

  //#region HOOKS
  const { deleteCookie } = useDraftCookie();
  //#endregion

  //#region HANDLERS
  const sendMessage = async ({
    threadId,
    chat,
    content,
    documents = [],
    mentionIds,
    roles,
    buttonType
  }: SendThreadMessageArgs): Promise<boolean> => {
    if (!threadId || !chat) {
      return false;
    }

    const postId = uuidv4();

    try {
      // The message shows up in the thread straight away — ahead of the files' upload, which
      // takes its time — and holds it until an answer comes back: a pending entry is what
      // tells the input the thread is busy. It leaves the pool when a thread response carries
      // its real post.
      dispatch(
        addSendingPoolPost({
          threadId,
          id: postId,
          content,
          status: 'pending',
          attachmentsNames: documents.map(file => file.name),
          businessTripNumber: chat.businessTripNumber,
          buttonType
        })
      );

      let attachments: PostAttachmentsReturn | null = null;

      if (documents.length) {
        const attachmentsData = await postAttachments({ files: documents });

        // [Guard] the message names its files already — it is not sent without them
        if (!attachmentsData.data) {
          dispatch(
            changeStatusSendingPoolPost({
              threadId,
              id: postId,
              status: 'error'
            })
          );
          return false;
        }
        attachments = attachmentsData.data;
      }

      const threadRequest: CreatePostDto = {
        content,
        contentKind: buttonType ? 'button' : 'user',
        buttonType,
        threadId,
        summonedProfileIds: mentionIds,
        summonedRoles: roles || undefined,
        attachments,
        // The post comes back carrying this id, which is the only way to recognise it: the
        // response to this request is a status code and nothing else
        predeterminedPostId: postId
      };

      const { data } = await createPosts({
        post: threadRequest
      });

      if (data) {
        // [Cond] a button press must not throw away a draft the user has been typing
        if (!buttonType) {
          deleteCookie(threadId);
        }

        // The message is now the reconciler's: it holds the thread until its post arrives,
        // and is called failed there if none ever does
        return true;
      }

      //A failed message no longer holds the thread — its entry stops being pending
      dispatch(
        changeStatusSendingPoolPost({ threadId, id: postId, status: 'error' })
      );

      return false;
    } catch {
      dispatch(
        changeStatusSendingPoolPost({ threadId, id: postId, status: 'error' })
      );
      return false;
    }
  };
  //#endregion

  return sendMessage;
};

export { useSendThreadMessage };
