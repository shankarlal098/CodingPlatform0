const Problem = require("../models/problem");
const Submission = require("../models/submission");
const User = require("../models/user");
const redisClient = require("../config/redis");
const submissionQueue = require("../queues/submissionQueue");
const { getLanguageById, submitBatch, submitToken } = require("../utils/problemUtility");

// ASYNC SUBMIT: Registers submission in DB and pushes job to BullMQ Queue
const submitCode = async (req, res) => {
  try {
    const userId = req.result._id;
    const problemId = req.params.id;

    let { code, language } = req.body;

    if (!userId || !code || !problemId || !language) {
      return res.status(400).send("Some field missing");
    }

    const lockKey = `sub_lock:${userId}:${problemId}`;

    // 0. FAST REDIS CHECK (< 0.2ms): Check if an active submission is already running for this user & problem
    const activeSubmissionId = await redisClient.get(lockKey);
    if (activeSubmissionId) {
      return res.status(200).json({
        success: true,
        message: "A submission is already in progress. Continuing evaluation.",
        submissionId: activeSubmissionId,
        status: 'pending'
      });
    }

    if (language === 'cpp') language = 'c++';

    // 1. Fetch problem from database
    const problem = await Problem.findById(problemId);
    if (!problem) {
      return res.status(404).send("Problem not found in database");
    }

    if (!problem.hiddenTestCases || problem.hiddenTestCases.length === 0) {
      return res.status(400).send("No hidden test cases configured for this problem");
    }

    // 2. Create pending submission record in MongoDB
    const submittedResult = await Submission.create({
      userId,
      problemId,
      code,
      language,
      status: 'pending',
      testCasesTotal: problem.hiddenTestCases.length
    });

    // 3. Store active submission ID in Redis with 120s safety TTL (Atomic SET NX EX)
    // If two requests hit at the exact same millisecond, NX ensures only one wins
    const lockAcquired = await redisClient.set(lockKey, submittedResult._id.toString(), {
      NX: true,
      EX: 120 // 2 minutes safety expiry (worker will delete early when finished)
    });

    if (!lockAcquired) {
      // Another request won the millisecond race; clean up this duplicate and return the active one
      await Submission.findByIdAndDelete(submittedResult._id);
      const existingId = await redisClient.get(lockKey);
      return res.status(200).json({
        success: true,
        message: "A submission is already in progress.",
        submissionId: existingId || submittedResult._id,
        status: 'pending'
      });
    }

    // 4. Push job to Redis BullMQ queue (BullMQ requires a job name as first arg)
    await submissionQueue.add('evaluate', {
      submissionId: submittedResult._id
    });

    console.log(`[Queue] Added Submission ${submittedResult._id} to submissionQueue`);

    // 5. Return immediate response (Fast API response: 20-50ms)
    return res.status(202).json({
      success: true,
      message: "Submission accepted and enqueued for evaluation",
      submissionId: submittedResult._id,
      status: 'pending'
    });

  } catch (err) {
    console.error("submitCode error:", err);
    return res.status(500).send("Internal Server Error " + err.message);
  }
};

// POLLING ENDPOINT: Frontend checks submission status periodically
const getSubmissionStatus = async (req, res) => {
  try {
    const submissionId = req.params.id;
    if (!submissionId) {
      return res.status(400).json({ success: false, message: "Missing submission ID" });
    }

    const submission = await Submission.findById(submissionId);
    if (!submission) {
      return res.status(404).json({ success: false, message: "Submission not found" });
    }

    return res.status(200).json({
      success: true,
      submissionId: submission._id,
      status: submission.status, // 'pending', 'accepted', 'wrong', 'error'
      accepted: submission.status === 'accepted',
      totalTestCases: submission.testCasesTotal,
      passedTestCases: submission.testCasesPassed,
      runtime: submission.runtime,
      memory: submission.memory,
      errorMessage: submission.errorMessage || null,
      createdAt: submission.createdAt,
      updatedAt: submission.updatedAt
    });

  } catch (err) {
    console.error("getSubmissionStatus error:", err);
    return res.status(500).json({ success: false, message: "Internal Server Error " + err.message });
  }
};

// RUN CODE: Synchronous run with visible test cases (for console output)
const runCode = async (req, res) => {
  try {
    const userId = req.result._id;
    const problemId = req.params.id;

    let { code, language } = req.body;

    if (!userId || !code || !problemId || !language) {
      return res.status(400).send("Some field missing");
    }

    const problem = await Problem.findById(problemId);
    if (!problem) {
      return res.status(404).send("Problem not found");
    }

    if (!problem.visibleTestCases || problem.visibleTestCases.length === 0) {
      return res.status(400).send("No visible test cases found for this problem");
    }

    if (language === 'cpp') language = 'c++';

    const languageId = getLanguageById(language);
    if (!languageId) {
      return res.status(400).send(`Unsupported language: ${language}`);
    }

    const submissions = problem.visibleTestCases.map((testcase) => ({
      source_code: code,
      language_id: languageId,
      stdin: testcase.input,
      expected_output: testcase.output
    }));

    const submitResult = await submitBatch(submissions);
    const resultToken = submitResult.map((value) => value.token);
    const testResult = await submitToken(resultToken);

    let testCasesPassed = 0;
    let runtime = 0;
    let memory = 0;
    let status = true;
    let errorMessage = null;

    for (const test of testResult) {
      if (test.status_id === 3) {
        testCasesPassed++;
        runtime = runtime + parseFloat(test.time || 0);
        memory = Math.max(memory, test.memory || 0);
      } else {
        status = false;
        if (test.status_id === 6) {
          errorMessage = test.compile_output || test.stderr || "Compilation Error";
        } else {
          errorMessage = test.stderr || test.compile_output || "Wrong Answer";
        }
      }
    }

    res.status(201).json({
      success: status,
      testCases: testResult,
      runtime: parseFloat(runtime.toFixed(3)),
      memory,
      errorMessage
    });

  } catch (err) {
    console.error("runCode error:", err);
    res.status(500).send("Internal Server Error " + err.message);
  }
};

module.exports = { submitCode, runCode, getSubmissionStatus };
