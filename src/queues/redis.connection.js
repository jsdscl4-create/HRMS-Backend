import IORedis from "ioredis";

/**
 * New ioredis client for BullMQ Queue / Worker.
 * Call once per Queue and once per Worker (do not share the same instance).
 * maxRetriesPerRequest must be null for BullMQ blocking commands.
 */
export const createRedisConnection = () =>
  new IORedis(process.env.REDIS_URL || "redis://127.0.0.1:6379", {
    maxRetriesPerRequest: null,
  });
