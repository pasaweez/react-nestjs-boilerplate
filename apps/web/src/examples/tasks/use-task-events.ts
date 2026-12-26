import type { TaskReminderSignal } from '@repo/schemas';
import { useEffect, useEffectEvent } from 'react';
import { io } from 'socket.io-client';
import { API_URL, BASE_PATH } from '../../config.ts';

/**
 * Example E4: says when the list on the server may differ from the one on screen. `change` also
 * runs on every connect, because events are lost while there is no connection. Without a socket
 * the page still works: it shows changes from elsewhere after a reload.
 */
export function useTaskEvents(on: {
  change: () => void;
  reminder: (reminder: TaskReminderSignal) => void;
}) {
  const change = useEffectEvent(on.change);
  const reminder = useEffectEvent(on.reminder);
  useEffect(() => {
    // The server refuses long polling.
    // `path`, not the URL: a path in the URL is a Socket.IO namespace.
    const socket = io(API_URL, {
      path: `${BASE_PATH}/socket.io`,
      transports: ['websocket'],
    });
    socket.on('connect', () => change());
    // The server closed it: the session ended. Another tab may have a new one, with a new cookie.
    // Without one the server refuses, and that ends it.
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') socket.connect();
    });
    socket.on('task.changed', () => change());
    socket.on('task.reminder', (data: TaskReminderSignal) => reminder(data));
    return () => void socket.disconnect();
  }, []);
}
