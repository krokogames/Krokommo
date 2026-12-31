import { useEffect, useState, type FormEvent } from 'react';
import { gameEvents, type ChatMessage, type GameState } from '@krokommo/shared';
import type { Socket } from 'socket.io-client';
import { api } from '../api.js';
import { useI18n } from '../i18n.js';

interface GuildChatPanelProps {
  state: GameState;
  socket: Socket | null;
  hidden?: boolean;
}

export function GuildChatPanel({ state, socket, hidden = false }: GuildChatPanelProps) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const guildId = state.player.guildId;

  useEffect(() => {
    if (!guildId) {
      setMessages([]);
      return;
    }
    void api.listGuildChat().then((result) => setMessages(result.messages)).catch(() => undefined);
  }, [guildId]);

  useEffect(() => {
    if (!socket || !guildId) {
      return;
    }
    socket.emit('guildChat:join');
    const handler = ({ message }: { message: ChatMessage }) => {
      if (message.guildId === guildId) {
        setMessages((current) => [...current, message]);
      }
    };
    socket.on(gameEvents.guildChat, handler);
    return () => {
      socket.off(gameEvents.guildChat, handler);
    };
  }, [socket, guildId]);

  const send = (event: FormEvent) => {
    event.preventDefault();
    const cleanText = text.trim();
    if (!cleanText || !socket || !guildId) {
      return;
    }
    socket.emit('guildChat:send', { text: cleanText });
    setText('');
  };

  return (
    <section className="panel chat-panel guild-chat-panel" hidden={hidden}>
      <h2>{t('guildChat')}</h2>
      {!guildId ? (
        <p className="muted">{t('guildChatRequiresGuild')}</p>
      ) : (
        <>
          <div className="chat-messages">
            {messages.length === 0 && <p className="muted">{t('noMessages')}</p>}
            {messages.map((message) => (
              <p key={message.id}><strong>{message.username}:</strong> {message.text}</p>
            ))}
          </div>
          <form onSubmit={send} className="chat-form">
            <input value={text} onChange={(event) => setText(event.target.value)} placeholder={t('guildChatPlaceholder')} maxLength={280} />
            <button type="submit" className="primary" disabled={!socket}>{t('send')}</button>
          </form>
        </>
      )}
    </section>
  );
}
