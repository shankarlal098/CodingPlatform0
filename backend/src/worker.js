// Ye file backend/src/worker.js me jayegi
// Ye sirf BullMQ worker chalati hai: API (app.listen) nahi.
require('dotenv').config();
const main = require('./config/db');
const redisClient = require('./config/redis');

const start = async () => {
  try {
    // 1. Mongo connect (worker Submission, Problem, User models use karta hai)
    await main();
    console.log('[Worker] Mongo Connected');

    // 2. Redis client connect (worker job ke end me redisClient.del se lock release karta hai)
    await redisClient.connect();
    console.log('[Worker] Redis Connected');

    // 3. Ab worker start karo (connections ready hone ke BAAD)
    require('./workers/submissionWorker');
  } catch (err) {
    console.error('[Worker] Startup failed:', err);
    process.exit(1); // container band ho, restart policy / logs se pata chale
  }
};

start();