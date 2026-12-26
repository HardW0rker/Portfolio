import { useEffect, useRef } from 'react';

import { useDispatch } from 'react-redux';

import { useLazyGetThreadByIdQuery } from '../../api';
import { changeStatusSendingPoolPost } from '..';

import { useSendingPool } from './use-sending-pool.hook';

/**
 * How long a message waits for its post to be announced before the thread is asked for it.
 * SignalR normally takes a second or two; this covers the events that never arrive.
 */
const RECOVERY_REFETCH_MS = 5000;
/** The bot has to act before its answer exists, so a button press is given longer. */
const BUTTON_RECOVERY_REFETCH_MS = 9000;
/** Past this a message with no post behind it is called failed, with a retry offered. */
const DELIVERY_TIMEOUT_MS = 15000;
/** [Boundary] the button type the chat was tuned to answer slower than the rest. */
const SLOW_BUTTON_TYPE = 2;

/**
 * Watches the messages waiting for the server and settles each one: asks the thread for the
 * post nobody announced, and calls the message failed when no post ever shows up. Dropping a
 * delivered message is not done here — that happens in the slice, the moment a thread
 * response carries its post.
 *
 * Mount once, beside the SignalR connection.
 *
 * @example useSendingPoolReconciler();
 */
const useSendingPoolReconciler = (): void => {
  //#region STORE
  const dispatch = useDispatch();
  //#endregion

  //#region QUERY
  const [triggerGetThreadById] = useLazyGetThreadByIdQuery();
  //#endregion

  //#region HOOKS
  const { pendingPosts } = useSendingPool();
  //#endregion

  //#region REFS
  /** Timers of every message currently waiting, by its queue id. */
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>[]>>({});
  //#endregion

  //#region EFFECTS
  //A message that entered the queue gets its two timers, one that leaves takes them with it
  useEffect(() => {
    const pending = new Set(pendingPosts.map(post => post.id));

    Object.keys(timers.current).forEach(id => {
      if (!pending.has(id)) {
        timers.current[id].forEach(clearTimeout);
        delete timers.current[id];
      }
    });

    pendingPosts.forEach(({ id, threadId, buttonType }) => {
      if (timers.current[id]) {
        return;
      }

      const recoveryDelay =
        buttonType === SLOW_BUTTON_TYPE
          ? BUTTON_RECOVERY_REFETCH_MS
          : RECOVERY_REFETCH_MS;

      timers.current[id] = [
        setTimeout(() => triggerGetThreadById({ threadId }), recoveryDelay),
        setTimeout(async () => {
          // [Guard] one last look before the verdict: a post that is there drops this
          // message in the slice, and the status change below then finds nothing to mark
          await triggerGetThreadById({ threadId })
            .unwrap()
            // a thread that cannot be read says nothing about the message — it stays failed
            .catch(() => undefined);

          dispatch(
            changeStatusSendingPoolPost({ threadId, id, status: 'error' })
          );
        }, DELIVERY_TIMEOUT_MS)
      ];
    });
  }, [pendingPosts]);

  //Timers outlive the render that made them, so leaving the app has to take them down
  useEffect(
    () => () => {
      Object.values(timers.current).forEach(threadTimers =>
        threadTimers.forEach(clearTimeout)
      );
      timers.current = {};
    },
    []
  );
  //#endregion
};

export { useSendingPoolReconciler };
