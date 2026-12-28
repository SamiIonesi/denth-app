import { ArrowLeft, Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useApiMutation, useApiQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';
import type { ChatContact, ChatConversation, ChatMessage } from '@/types/domain';

const MAX_LENGTH = 2000;

type Entry = ChatContact & { unread: number; lastAt?: string; preview?: string };

function Thread({ contact, onBack }: { contact: Entry; onBack: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const messages = useApiQuery<ChatMessage[]>(`/chat/messages/${contact.userId}`, { limit: 100 });

  const markRead = useApiMutation({
    request: () => api(`/chat/messages/${contact.userId}/read`, { method: 'PATCH' }),
    invalidate: ['/chat/conversations'],
  });
  const send = useApiMutation<string, ChatMessage>({
    request: (content) =>
      api('/chat/messages', { method: 'POST', body: { receiverId: contact.userId, content } }),
    invalidate: ['/chat'],
    onSuccess: () => setText(''),
  });

  const lastId = messages.data?.at(-1)?.id;
  const hasUnread = messages.data?.some((m) => m.receiverId === user?.id && !m.read) ?? false;

  useEffect(() => {
    if (hasUnread && !markRead.isPending) markRead.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasUnread, lastId]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [lastId]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if (content) send.mutate(content);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-line p-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={onBack}
          aria-label={t('common.back')}
          className="lg:hidden"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Button>
        <h2 className="truncate text-lg font-semibold">{contact.name}</h2>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
        <QueryState query={messages}>
          {(rows) =>
            rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-soft">{t('chat.emptyThread')}</p>
            ) : (
              rows.map((m) => {
                const mine = m.senderId === user?.id;
                return (
                  <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                    <div
                      className={cn(
                        'max-w-[85%] rounded-panel px-3 py-2 text-sm sm:max-w-[70%]',
                        mine ? 'bg-spruce text-enamel' : 'bg-mist text-ink',
                      )}
                    >
                      <p className="whitespace-pre-wrap break-words">{m.content}</p>
                      <p className={cn('mt-1 text-xs', mine ? 'text-enamel/70' : 'text-ink-soft')}>
                        {formatDateTime(m.sentAt)}
                        {mine && ` · ${m.read ? t('chat.seen') : t('chat.sent')}`}
                      </p>
                    </div>
                  </div>
                );
              })
            )
          }
        </QueryState>
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="flex items-end gap-2 border-t border-line p-3">
        <div className="min-w-0 flex-1">
          <Textarea
            rows={2}
            value={text}
            maxLength={MAX_LENGTH}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            aria-label={t('chat.messageLabel')}
            placeholder={t('chat.placeholder')}
          />
        </div>
        <Button
          type="submit"
          size="icon"
          loading={send.isPending}
          disabled={!text.trim()}
          aria-label={t('chat.send')}
        >
          <Send className="h-4 w-4" aria-hidden />
        </Button>
      </form>
    </div>
  );
}

export default function ChatPage() {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const contacts = useApiQuery<ChatContact[]>('/chat/contacts');
  const conversations = useApiQuery<ChatConversation[]>('/chat/conversations');

  const entries = useMemo<Entry[]>(() => {
    const byUser = new Map((conversations.data ?? []).map((c) => [c.otherUserId, c]));
    return (contacts.data ?? [])
      .map((c) => {
        const conv = byUser.get(c.userId);
        return {
          ...c,
          unread: conv?.unread ?? 0,
          lastAt: conv?.lastMessage.sentAt,
          preview: conv?.lastMessage.content,
        };
      })
      .sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? '') || a.name.localeCompare(b.name));
  }, [contacts.data, conversations.data]);

  const selected = entries.find((e) => e.userId === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <PageHeader title={t('chat.title')} />
      <QueryState query={contacts}>
        {() =>
          entries.length === 0 ? (
            <p className="rounded-panel border border-line bg-paper p-6 text-sm text-ink-soft">
              {t('chat.noContacts')}
            </p>
          ) : (
            <div className="grid h-[calc(100dvh-14rem)] min-h-96 overflow-hidden rounded-panel border border-line bg-paper lg:grid-cols-[18rem_minmax(0,1fr)]">
              <ul
                className={cn('overflow-y-auto border-line lg:border-r', selected && 'hidden lg:block')}
                aria-label={t('chat.contacts')}
              >
                {entries.map((e) => (
                  <li key={e.userId}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(e.userId)}
                      aria-current={e.userId === selectedId}
                      className={cn(
                        'flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left hover:bg-spruce-soft',
                        e.userId === selectedId && 'bg-spruce-soft',
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{e.name}</span>
                        <span className="block truncate text-xs text-ink-soft">
                          {e.preview ?? t('chat.startConversation')}
                        </span>
                      </span>
                      {e.unread > 0 && (
                        <span
                          className="flex h-5 min-w-5 items-center justify-center rounded-full bg-signal px-1.5 text-xs font-semibold text-white"
                          aria-label={t('chat.unread', { count: e.unread })}
                        >
                          {e.unread}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
              <div className={cn('min-h-0', !selected && 'hidden lg:flex lg:items-center lg:justify-center')}>
                {selected ? (
                  <Thread key={selected.userId} contact={selected} onBack={() => setSelectedId(null)} />
                ) : (
                  <p className="text-sm text-ink-soft">{t('chat.pick')}</p>
                )}
              </div>
            </div>
          )
        }
      </QueryState>
    </div>
  );
}
