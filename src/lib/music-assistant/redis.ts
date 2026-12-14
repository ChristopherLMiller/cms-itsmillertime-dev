import Redis from 'ioredis';

/**
 * Redis for Music Assistant's live state: one command connection and one
 * subscriber per process. Updates are published on a channel so every
 * container's SSE clients hear them, whichever container got the webhook.
 */

const globalForRedis = globalThis as unknown as {
  maRedis?: Redis;
  maSubscriber?: Redis;
  maListeners?: Set<(message: string) => void>;
};

export const NOW_PLAYING_CHANNEL = 'music-assistant:v1:now-playing:updates';

function redisUrl(): string {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error('REDIS_URL is not set');
  return url;
}

/** Command connection (state reads and writes, publishing). */
export function redis(): Redis {
  globalForRedis.maRedis ??= new Redis(redisUrl(), { maxRetriesPerRequest: 3 });
  return globalForRedis.maRedis;
}

function listeners(): Set<(message: string) => void> {
  globalForRedis.maListeners ??= new Set();
  return globalForRedis.maListeners;
}

function subscriber(): Redis {
  if (globalForRedis.maSubscriber) return globalForRedis.maSubscriber;
  const sub = new Redis(redisUrl(), { maxRetriesPerRequest: null });
  sub.on('message', (channel: string, message: string) => {
    if (channel !== NOW_PLAYING_CHANNEL) return;
    for (const listener of listeners()) {
      try {
        listener(message);
      } catch (error) {
        console.error('Music Assistant: now-playing listener failed:', error);
      }
    }
  });
  sub.on('error', (error) => console.error('Music Assistant: Redis subscriber error:', error));
  // ioredis resubscribes on reconnect by itself.
  void sub.subscribe(NOW_PLAYING_CHANNEL).catch((error) => {
    console.error('Music Assistant: Redis subscribe failed:', error);
  });
  globalForRedis.maSubscriber = sub;
  return sub;
}

/** Calls `listener` with each published update until the returned function is called. */
export function onNowPlayingUpdate(listener: (message: string) => void): () => void {
  subscriber();
  listeners().add(listener);
  return () => {
    listeners().delete(listener);
  };
}
