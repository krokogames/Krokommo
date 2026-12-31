import { useEffect, useState, type FormEvent } from 'react';
import { gameEvents, type ChatMessage } from '@krokommo/shared';
import type { Socket } from 'socket.io-client';
import { api } from '../api.js';
import { useI18n } from '../i18n.js';

export function Chat({ socket, hidden = false }: { socket: Socket | null; hidden?: boolean }) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');

  useEffect(() => {
    void api.listChat().then((result) => setMessages(result.messages)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!socket) {
      return;
    }
    const handler = ({ message }: { message: ChatMessage }) => {
      setMessages((current) => [...current, message]);
    };
    socket.on(gameEvents.chat, handler);
    return () => {
      socket.off(gameEvents.chat, handler);
    };
  }, [socket]);

  const send = (event: FormEvent) => {
    event.preventDefault();
    const cleanText = text.trim();
    if (!cleanText || !socket) {
      return;
    }
    socket.emit('chat:send', { text: cleanText });
    setText('');
  };

  return (
    <section className="panel chat-panel" hidden={hidden}>
      <h2>{t('chat')}</h2>
      <div className="chat-messages">
        {messages.length === 0 && <p className="muted">{t('noMessages')}</p>}
        {messages.map((message) => (
          <p key={message.id}><strong>{message.username}:</strong> {message.text}</p>
        ))}
      </div>
      <form onSubmit={send} className="chat-form">
        <input value={text} onChange={(event) => setText(event.target.value)} placeholder={t('chatPlaceholder')} maxLength={280} />
        <button type="submit" className="primary" disabled={!socket}>{t('send')}</button>
      </form>
    </section>
  );
}
