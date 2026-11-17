import IORedis from "ioredis";

/**
 * New ioredis client for BullMQ Queue / Worker.
 * Call once per Queue and once per Worker (do not share the same instance).
 * maxRetriesPerRequest must be null for BullMQ blocking commands.
 *
 * blocking=true  — worker: keep retrying until Redis is back.
 * blocking=false — API enqueue: fail fast so Realize submit does not hang.
 */
export const createRedisConnection = ({ blocking = false } = {}) => {
  const client = new IORedis(process.env.REDIS_URL || "redis://127.0.0.1:6379", {
    maxRetriesPerRequest: null,
    enableOfflineQueue: blocking,
    connectTimeout: blocking ? 10000 : 1500,
    retryStrategy(times) {
      if (!blocking && times > 2) return null;
      return Math.min(times * 300, 2000);
    },
  });

  client.on("error", () => {
    // ioredis emits this while reconnecting. Swallow it so a down Redis
    // does not crash the API; callers handle the failed command.
  });

  return client;
};
