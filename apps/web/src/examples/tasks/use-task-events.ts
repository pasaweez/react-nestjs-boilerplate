import type { TaskReminderSignal } from '@repo/schemas';
import { useEffect, useEffectEvent } from 'react';
import { io } from 'socket.io-client';
import { API_URL } from '../../config.ts';

/**
 * Example E4: says when the list on the server may differ from the one on screen. `onChange` also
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
    const socket = io(API_URL, { transports: ['websocket'] });
    socket.on('connect', () => change());
    socket.on('task.changed', () => change());
    socket.on('task.reminder', (data: TaskReminderSignal) => reminder(data));
    return () => void socket.disconnect();
  }, []);
}
