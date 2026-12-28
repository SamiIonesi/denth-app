import { useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/auth/useAuth';
import { connectRealtime, disconnectRealtime } from '@/lib/realtime';
import type { NotificationItem } from '@/types/domain';

/**
 * Keeps the socket open while someone is signed in and turns server events into cache refreshes
 * (so the bell, the unread badges and an open conversation update without a reload).
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const client = useQueryClient();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const socket = connectRealtime();
    const refresh = (prefix: string) =>
      void client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith(prefix) });

    const onNotification = (n: NotificationItem) => {
      refresh('/notifications');
      toast(n.message);
    };
    const onMessage = () => {
      refresh('/chat');
      if (!window.location.pathname.startsWith('/chat')) toast(t('chat.newMessage'));
    };
    const onRead = () => refresh('/chat');

    socket.on('notification:new', onNotification);
    socket.on('chat:message', onMessage);
    socket.on('chat:read', onRead);
    return () => {
      socket.off('notification:new', onNotification);
      socket.off('chat:message', onMessage);
      socket.off('chat:read', onRead);
      disconnectRealtime();
    };
  }, [userId, client, t]);

  return <>{children}</>;
}
