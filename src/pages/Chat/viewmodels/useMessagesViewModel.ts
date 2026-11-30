import { useState, useCallback, useEffect } from 'react';
import { sessionsApi } from '../../../api';
import type { ChatMessage } from '../types';
import { mapApiMessageToChatMessage } from '../models/messageParser';

const MESSAGES_PER_PAGE = 50;

export interface UseMessagesViewModelReturn {
  // State
  messages: ChatMessage[];
  loading: boolean;
  hasMore: boolean;
  loadingMore: boolean;

  // Actions
  loadMore: () => Promise<void>;
  // Session whose first page is loaded (null until then) - set once per load
  loadedSessionId: string | null;
  addMessage: (message: ChatMessage) => void;
  // Replaces the message of the same run (waiting -> final reply), appends otherwise
  upsertRunMessage: (message: ChatMessage) => void;
  removeLastMessage: () => void;
  clearMessages: () => void;
}

export function useMessagesViewModel(sessionId: string | null): UseMessagesViewModelReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadedSessionId, setLoadedSessionId] = useState<string | null>(null);

  // Load messages when session changes
  useEffect(() => {
    setLoadedSessionId(null);
    if (!sessionId || sessionId.startsWith('incognito_')) {
      if (!sessionId) {
        setMessages([]);
        setHasMore(false);
      }
      return;
    }

    const loadMessages = async () => {
      try {
        setLoading(true);
        const data = await sessionsApi.getMessages(sessionId, MESSAGES_PER_PAGE, 0);
        setMessages(data.map(mapApiMessageToChatMessage).reverse());
        setHasMore(data.length === MESSAGES_PER_PAGE);
        setLoadedSessionId(sessionId);
      } catch (err) {
        console.error('Failed to load messages:', err);
      } finally {
        setLoading(false);
      }
    };

    loadMessages();
  }, [sessionId]);

  const loadMore = useCallback(async () => {
    if (!sessionId || loadingMore || !hasMore) return;

    try {
      setLoadingMore(true);
      const data = await sessionsApi.getMessages(sessionId, MESSAGES_PER_PAGE, messages.length);
      // Prepend older messages
      setMessages((prev) => [...data.map(mapApiMessageToChatMessage), ...prev]);
      setHasMore(data.length === MESSAGES_PER_PAGE);
    } catch (err) {
      console.error('Failed to load more messages:', err);
    } finally {
      setLoadingMore(false);
    }
  }, [sessionId, loadingMore, hasMore, messages.length]);

  const addMessage = useCallback((message: ChatMessage) => {
    setMessages((prev) => [...prev, message]);
  }, []);

  const upsertRunMessage = useCallback((message: ChatMessage) => {
    setMessages((prev) => {
      const index = message.runId ? prev.findIndex((m) => m.role === 'assistant' && m.runId === message.runId) : -1;
      if (index === -1) return [...prev, message];
      // Keep the stored id / date so the bubble stays in place
      const next = [...prev];
      next[index] = { ...message, id: prev[index].id, createdAt: prev[index].createdAt };
      return next;
    });
  }, []);

  const removeLastMessage = useCallback(() => {
    setMessages((prev) => prev.slice(0, -1));
  }, []);

  const clearMessages = useCallback(() => {
    setMessages([]);
    setHasMore(false);
  }, []);

  return {
    messages,
    loading,
    hasMore,
    loadingMore,
    loadedSessionId,
    loadMore,
    addMessage,
    upsertRunMessage,
    removeLastMessage,
    clearMessages,
  };
}
