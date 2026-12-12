const { Worker } = require('bullmq');
const { QUEUE_NAME, connection } = require('../queues/submissionQueue');
const Submission = require('../models/submission');
const Problem = require('../models/problem');
const User = require('../models/user');
const redisClient = require('../config/redis');
const { getLanguageById, submitBatch, submitToken } = require('../utils/problemUtility');

// BullMQ Worker with concurrency = 10 (handles up to 10 jobs concurrently)
const submissionWorker = new Worker(QUEUE_NAME, async (job) => {
  const { submissionId } = job.data;
  console.log(`[Worker] Started processing Job ${job.id} for Submission: ${submissionId}`);

  try {
    const submission = await Submission.findById(submissionId);
    if (!submission) {
      console.warn(`[Worker] Submission ${submissionId} not found in DB`);
      return;
    }

    // If already processed, skip
    if (submission.status !== 'pending') {
      console.log(`[Worker] Submission ${submissionId} already resolved with status: ${submission.status}`);
      return;
    }

    const problem = await Problem.findById(submission.problemId);
    if (!problem || !problem.hiddenTestCases || problem.hiddenTestCases.length === 0) {
      submission.status = 'error';
      submission.errorMessage = 'No hidden test cases found for this problem';
      await submission.save();
      return;
    }

    let language = submission.language;
    if (language === 'cpp') language = 'c++';
    const languageId = getLanguageById(language);

    if (!languageId) {
      submission.status = 'error';
      submission.errorMessage = `Unsupported language: ${submission.language}`;
      await submission.save();
      return;
    }

    // 1. Prepare batch submissions for Judge0
    const submissions = problem.hiddenTestCases.map((testcase) => ({
      source_code: submission.code,
      language_id: languageId,
      stdin: testcase.input,
      expected_output: testcase.output
    }));

    // 2. Submit batch to Judge0
    const submitResult = await submitBatch(submissions);
    const resultTokens = submitResult.map((val) => val.token);

    // 3. Poll Judge0 until all test cases complete
    const testResult = await submitToken(resultTokens);

    // 4. Evaluate verdicts
    let testCasesPassed = 0;
    let runtime = 0;
    let memory = 0;
    let finalStatus = 'accepted';
    let errorMessage = '';

    for (const test of testResult) {
      if (test.status_id === 3) {
        // Status 3 = Accepted
        testCasesPassed++;
        runtime += parseFloat(test.time || 0);
        memory = Math.max(memory, test.memory || 0);
      } else {
        if (test.status_id === 6) {
          // Status 6 = Compilation Error
          finalStatus = 'error';
          errorMessage = test.compile_output || test.stderr || 'Compilation Error';
        } else if (test.status_id === 4) {
          // Status 4 = Wrong Answer
          if (finalStatus !== 'error') finalStatus = 'wrong';
          if (!errorMessage) errorMessage = test.stderr || 'Wrong Answer';
        } else if (test.status_id === 5) {
          // Status 5 = Time Limit Exceeded
          finalStatus = 'error';
          errorMessage = 'Time Limit Exceeded';
        } else {
          // Status 7-12 = Runtime Errors (SIGSEGV, NZEC, etc.)
          finalStatus = 'error';
          errorMessage = test.stderr || test.compile_output || test.message || 'Runtime Error';
        }
      }
    }

    // 5. Update Submission record in MongoDB
    submission.status = finalStatus;
    submission.testCasesPassed = testCasesPassed;
    submission.testCasesTotal = problem.hiddenTestCases.length;
    submission.errorMessage = errorMessage;
    submission.runtime = parseFloat(runtime.toFixed(3));
    submission.memory = memory;
    await submission.save();

    // 6. If accepted, add problemId to user's problemSolved list
    if (finalStatus === 'accepted') {
      const user = await User.findById(submission.userId);
      if (user) {
        if (!user.problemSolved) user.problemSolved = [];
        const alreadySolved = user.problemSolved.some(
          (id) => id.toString() === submission.problemId.toString()
        );
        if (!alreadySolved) {
          user.problemSolved.push(submission.problemId);
          await user.save();
        }
      }
    }

    // 7. Release Redis Mutex Lock so user can submit again
    try {
      await redisClient.del(`sub_lock:${submission.userId}:${submission.problemId}`);
    } catch (lockErr) {
      console.error('[Worker] Failed to release Redis lock:', lockErr.message);
    }

    console.log(`[Worker] Finished Job ${job.id} for Submission: ${submissionId} -> Status: ${finalStatus}`);
    return { success: true, submissionId, status: finalStatus };

  } catch (error) {
    console.error(`[Worker] Error processing Job ${job.id}:`, error.message);

    // If max retry attempts reached, update submission to error so frontend doesn't hang & release lock
    if (job.attemptsMade + 1 >= (job.opts?.attempts || 3)) {
      try {
        const sub = await Submission.findByIdAndUpdate(submissionId, {
          status: 'error',
          errorMessage: error.message || 'Execution failed after retries'
        });
        if (sub) {
          await redisClient.del(`sub_lock:${sub.userId}:${sub.problemId}`);
        }
      } catch (dbErr) {
        console.error('[Worker] Failed to update submission error status in DB:', dbErr.message);
      }
    }

    throw error; // Rethrow to trigger BullMQ retry & exponential backoff
  }
}, {
  connection,
  concurrency: 10,
});

// Event listeners for debugging & monitoring
submissionWorker.on('completed', (job) => {
  console.log(`[Worker Queue] Job ${job.id} has completed successfully.`);
});

submissionWorker.on('failed', (job, err) => {
  // In BullMQ, job can be undefined in rare cases (e.g. job already removed)
  console.error(`[Worker Queue] Job ${job?.id} failed with reason: ${err.message}. Attempt ${job?.attemptsMade}/${job?.opts?.attempts}`);
});

submissionWorker.on('error', (err) => {
  console.error('[Worker Queue] BullMQ worker error:', err.message);
});

console.log('[Worker] Submission worker initialized and listening on submissionQueue (Concurrency: 10)');
