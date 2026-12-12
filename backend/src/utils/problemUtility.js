const axios = require('axios');

const getLanguageById = (lang) => {
  const language = {
    "c++": 54,
    "cpp": 54,
    "java": 62,
    "javascript": 63,
    "python": 71,
    "py": 71
  };

  return language[lang?.toLowerCase()];
};

const submitBatch = async (submissions) => {
  if (!submissions || submissions.length === 0) {
    throw new Error("No submissions provided for batch execution");
  }

  const options = {
    method: 'POST',
    url: 'https://judge0-ce.p.rapidapi.com/submissions/batch',
    params: {
      base64_encoded: 'false'
    },
    headers: {
      'x-rapidapi-key': process.env.JUDGE0_KEY,
      'x-rapidapi-host': 'judge0-ce.p.rapidapi.com',
      'Content-Type': 'application/json'
    },
    data: {
      submissions
    }
  };

  try {
    const response = await axios.request(options);
    return response.data;
  } catch (error) {
    console.error("Judge0 submitBatch Error:", error?.response?.data || error?.message || error);
    throw error;
  }
};

const waiting = (timer) => {
  return new Promise((resolve) => setTimeout(resolve, timer));
};

const submitToken = async (resultToken) => {
  if (!resultToken || resultToken.length === 0) {
    throw new Error("No tokens provided to poll");
  }

  const options = {
    method: 'GET',
    url: 'https://judge0-ce.p.rapidapi.com/submissions/batch',
    params: {
      tokens: resultToken.join(","),
      base64_encoded: 'false',
      fields: '*'
    },
    headers: {
      'x-rapidapi-key': process.env.JUDGE0_KEY,
      'x-rapidapi-host': 'judge0-ce.p.rapidapi.com'
    }
  };

  const MAX_RETRIES = 20; // Max 20 tries (~20-25 seconds)
  let attempts = 0;

  while (attempts < MAX_RETRIES) {
    attempts++;
    try {
      const response = await axios.request(options);
      const result = response.data;

      if (!result || !result.submissions) {
        throw new Error("Invalid response received from Judge0");
      }

      // Check if all submissions have finished processing (status_id > 2)
      // 1: In Queue, 2: Processing, 3+: Finished (Accepted, Wrong Answer, etc.)
      const isResultObtained = result.submissions.every((r) => r.status_id > 2);

      if (isResultObtained) {
        return result.submissions;
      }
    } catch (error) {
      console.error(`Judge0 polling attempt ${attempts} error:`, error?.response?.data || error?.message || error);
      // If rate limited (429), wait longer before retrying
      if (error?.response?.status === 429) {
        await waiting(2000);
        continue;
      }
      throw error;
    }

    await waiting(1000);
  }

  throw new Error("Judge0 submission timed out after maximum retries");
};

module.exports = { getLanguageById, submitBatch, submitToken, waiting };
