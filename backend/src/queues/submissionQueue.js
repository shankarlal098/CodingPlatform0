const { Queue } = require('bullmq');

const QUEUE_NAME = 'submissionQueue';

// BullMQ uses ioredis connection options (same host/port/password as before)
// maxRetriesPerRequest: null is required by BullMQ Workers (blocking commands)
const connection = {
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: Number(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASS || process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null,
};

// Initialize BullMQ Queue (producer side only - workers live in src/workers)
const submissionQueue = new Queue(QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000, // 2s, 4s, 8s
    },
    removeOnComplete: true, // Delete successful jobs to save Redis memory
    removeOnFail: 50,       // Keep last 50 failed jobs for debugging
  },
});

submissionQueue.on('error', (err) => {
  console.error('BullMQ submissionQueue error:', err.message);
});

module.exports = submissionQueue;
module.exports.QUEUE_NAME = QUEUE_NAME;
module.exports.connection = connection;
