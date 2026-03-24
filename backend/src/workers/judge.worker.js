import fs from 'node:fs/promises';
import os from 'node:os';

import { env } from '../config/env.js';
import { pool } from '../db/pool.js';
import { listTestsByProblemId } from '../modules/problems/problems.repository.js';
import {
  claimNextJudgeJob,
  finishSubmissionAndJudgeJob,
  getSubmissionForJudge,
  markJudgeJobFailed,
  markSubmissionStarted,
} from '../modules/submissions/submissions.repository.js';
import { judgeCppSubmission, judgePythonSubmission, judgeJavascriptSubmission, truncateText } from './judge.runtime.js';

let isShuttingDown = false;

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function toSafeErrorMessage(error) {
  return truncateText(error?.stack || error?.message || String(error));
}

async function processJudgeJob(job, workerId) {
  const submission = await getSubmissionForJudge(job.submissionId);

  if (!submission) {
    throw new Error(`Submission ${job.submissionId} was not found`);
  }

  await markSubmissionStarted(submission.id);

  const tests = await listTestsByProblemId(submission.problemId, { includeHiddenTests: true });
  let result;

  if (submission.language === 'cpp') {
    result = !tests.length
      ? {
        status: 'RE',
        errorMessage: 'Problem has no tests configured',
      }
      : await judgeCppSubmission(submission, tests);
  } else if (submission.language === 'python') {
    result = !tests.length
      ? {
        status: 'RE',
        errorMessage: 'Problem has no tests configured',
      }
      : await judgePythonSubmission(submission, tests);
  } else if (submission.language === 'javascript') {
    result = !tests.length
      ? {
        status: 'RE',
        errorMessage: 'Problem has no tests configured',
      }
      : await judgeJavascriptSubmission(submission, tests);
  } else {
    result = {
      status: 'CE',
      errorMessage: `Language "${submission.language}" is not configured in the judge worker yet`,
    };
  }

  await finishSubmissionAndJudgeJob(job.id, submission.id, result);
  console.log(
    `[worker] finished job=${job.id} submission=${submission.id} status=${result.status} worker=${workerId}`,
  );
  if (result.status !== 'OK' && result.errorMessage) {
    console.log(`[worker] error: ${result.errorMessage}`);
  }
}

async function runWorkerLoop(slot) {
  const workerId = `${os.hostname()}-${process.pid}-${slot}`;

  while (!isShuttingDown) {
    let job = null;

    try {
      job = await claimNextJudgeJob(workerId, env.judgeJobLockTimeoutMs);

      if (!job) {
        await delay(env.judgePollIntervalMs);
        continue;
      }

      await processJudgeJob(job, workerId);
    } catch (error) {
      const errorMessage = toSafeErrorMessage(error);
      console.error(`[worker] worker=${workerId} failed`, error);

      if (job?.id) {
        try {
          await markJudgeJobFailed(job.id, errorMessage, env.judgeRetryDelayMs);
        } catch (markError) {
          console.error(`[worker] failed to update job=${job.id} after error`, markError);
        }
      }

      await delay(env.judgePollIntervalMs);
    }
  }
}

async function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`[worker] received ${signal}, shutting down`);
}

async function main() {
  await fs.mkdir(env.judgeWorkDir, { recursive: true });

  console.log(
    `[worker] started concurrency=${env.judgeConcurrency} compiler=${env.judgeCppCompiler}`,
  );

  const heartbeat = setInterval(() => {
    console.log(`[worker] heartbeat ${new Date().toISOString()}`);
  }, 60_000);

  process.on('SIGINT', () => {
    shutdown('SIGINT').catch((error) => {
      console.error('[worker] shutdown error', error);
    });
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM').catch((error) => {
      console.error('[worker] shutdown error', error);
    });
  });

  try {
    await Promise.all(
      Array.from({ length: env.judgeConcurrency }, (_, index) => runWorkerLoop(index + 1)),
    );
  } finally {
    clearInterval(heartbeat);
    await pool.end();
    console.log('[worker] shutdown complete');
  }
}

main().catch((error) => {
  console.error('[worker] fatal error', error);
  process.exitCode = 1;
});
