import { fetchWithRefresh } from './client';

export interface SseEvent {
  id?: string;
  event: string;
  data: unknown;
}

/**
 * Reads a fetch-based SSE stream (cookie auth, unlike native EventSource with API keys).
 * Resolves when the server closes the stream; throws on HTTP errors (ApiError-like Error) and network failures (TypeError).
 */
export async function readSse(
  endpoint: string,
  onEvent: (event: SseEvent) => void,
  options: RequestInit = {}
): Promise<void> {
  const response = await fetchWithRefresh(endpoint, {
    ...options,
    headers: { Accept: 'text/event-stream', ...options.headers },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw Object.assign(new Error(errorData.error?.message || `Stream request failed (${response.status})`), {
      status: response.status,
      code: errorData.error?.code || 'STREAM_ERROR',
    });
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error('No response body reader');

  const decoder = new TextDecoder();
  let buffer = '';
  // Fields of the event being read - dispatched on the blank line that ends it
  let id: string | undefined;
  let event = '';
  let data: string[] = [];

  const dispatch = () => {
    if (data.length) {
      try {
        onEvent({ id, event: event || 'message', data: JSON.parse(data.join('\n')) });
      } catch (e) {
        console.error('readSse', e);
      }
    }
    id = undefined;
    event = '';
    data = [];
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const raw of lines) {
        const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
        if (line === '') dispatch();
        else if (line.startsWith('id:')) id = line.slice(3).trim();
        else if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).trim());
      }
    }
    dispatch();
  } finally {
    reader.releaseLock();
  }
}
