import type { ChatsSendingPoolPost } from '../lib';
import type { ThreadPostDto } from '../model';

interface QueuedMessage {
  /** GUID the message was queued under and sent to the server as `predeterminedPostId`. */
  id: string;
  /** Text the message was sent with. */
  content: string;
}

/**
 * Tells whether a post the thread returned is a message still waiting in the sending pool.
 *
 * @param post - a post as the thread returned it
 * @param queued - the message waiting in the pool
 * @returns whether the two are the same message
 *
 * @example if (posts.some(post => isDeliveredMessage(post, queued))) dropItFromThePool();
 */
const isDeliveredMessage = (
  post: ThreadPostDto,
  queued: QueuedMessage
): boolean =>
  // [Cond] the id we sent comes back on the post and settles it outright; a post without one
  // was answered by a server that does not carry the id, and then the text is all there is
  post.predeterminedId
    ? // the server round-trips it as a GUID, whose casing it is free to choose
      post.predeterminedId.toLowerCase() === queued.id.toLowerCase()
    : (post.content || '').trim() === queued.content.trim();

interface SendingPostAuthor {
  /** Profile the message is sent from — the avatar is looked up by it. */
  profileId?: number;
  /** Author's full name as the account stores it, "Фамилия Имя". */
  fullName?: string;
}

/**
 * Gives a queued message the shape of a post the server would have returned, so the thread
 * renders it with the same bubble as the messages that already arrived.
 *
 * @param post - the queued message
 * @param author - the current user, who is always the one sending
 * @returns a post with no `postedAt`: the queued one shows a status in place of the time
 *
 * @example toThreadPost({ content: 'Здравствуйте', status: 'pending', attachmentsNames: [] }, author)
 */
const toThreadPost = (
  post: ChatsSendingPoolPost,
  author: SendingPostAuthor
): ThreadPostDto => {
  const [lastName, firstName] = author.fullName?.split(' ') || [];

  return {
    content: post.content,
    isByThreadAuthor: true,
    isAddedByAgent: false,
    postedAt: undefined,
    postedBy: {
      profileId: author.profileId,
      firstName,
      lastName
    },
    attachments: post.attachmentsNames.map(name => ({ name }))
  };
};

export { isDeliveredMessage, toThreadPost };
