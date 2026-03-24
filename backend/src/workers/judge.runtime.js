import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

import { env } from '../config/env.js';

// Directory of the C++ compiler — added to PATH so runtime DLLs (MSYS2 etc.) are found.
const CPP_COMPILER_DIR = path.dirname(env.judgeCppCompiler);

const CPP_SOURCE_FILE = 'main.cpp';
const CPP_BINARY_FILE = process.platform === 'win32' ? 'main.exe' : 'main';
const PYTHON_SOURCE_FILE = 'main.py';
const JS_SOURCE_FILE = 'main.js';
const MAX_ERROR_MESSAGE_LENGTH = 4000;

function normalizeOutput(value) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/u, ''))
    .join('\n')
    .trimEnd();
}

function truncateText(value, maxLength = MAX_ERROR_MESSAGE_LENGTH) {
  const normalizedValue = String(value ?? '').trim();

  if (normalizedValue.length <= maxLength) {
    return normalizedValue;
  }

  return `${normalizedValue.slice(0, maxLength - 3)}...`;
}

function createResult({
  status,
  errorMessage = null,
  executionTimeMs = null,
  memoryUsedKb = null,
}) {
  return {
    status,
    errorMessage,
    executionTimeMs,
    memoryUsedKb,
  };
}

function formatProcessStartError(stage, command, error) {
  if (error?.code === 'ENOENT') {
    return `${stage} command not found: ${command}`;
  }

  return `${stage} failed to start: ${error?.message ?? 'unknown error'}`;
}

function buildEnvWithExtraPath(extraPath) {
  if (!extraPath) {
    return undefined;
  }

  const separator = process.platform === 'win32' ? ';' : ':';
  const currentPath = process.env.PATH ?? '';

  // Only add if not already present.
  if (currentPath.split(separator).includes(extraPath)) {
    return undefined;
  }

  return { ...process.env, PATH: `${extraPath}${separator}${currentPath}` };
}

function runProcess(
  command,
  args,
  {
    cwd,
    input = '',
    timeoutMs,
    outputLimitBytes = env.judgeOutputLimitBytes,
    extraPath = null,
  },
) {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const stdoutChunks = [];
    const stderrChunks = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let timedOut = false;
    let outputLimitExceeded = false;
    let settled = false;

    const spawnEnv = buildEnvWithExtraPath(extraPath);
    const child = spawn(command, args, {
      cwd,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      ...(spawnEnv ? { env: spawnEnv } : {}),
    });

    const clearTimer = (timer) => {
      if (timer) {
        clearTimeout(timer);
      }
    };

    const killChild = () => {
      if (!child.killed && child.exitCode === null) {
        try {
          child.kill('SIGKILL');
        } catch {
          // Ignore kill failures. The process is already exiting or unavailable.
        }
      }
    };

    const finish = (callback, payload, timer) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimer(timer);
      callback(payload);
    };

    const appendChunk = (chunks, chunk, currentBytes) => {
      const nextBytes = currentBytes + chunk.length;

      if (nextBytes <= outputLimitBytes) {
        chunks.push(chunk);
      }

      if (nextBytes > outputLimitBytes && !outputLimitExceeded) {
        outputLimitExceeded = true;
        killChild();
      }

      return nextBytes;
    };

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
          timedOut = true;
          killChild();
        }, timeoutMs)
        : null;

    child.stdout.on('data', (chunk) => {
      stdoutBytes = appendChunk(stdoutChunks, chunk, stdoutBytes);
    });

    child.stderr.on('data', (chunk) => {
      stderrBytes = appendChunk(stderrChunks, chunk, stderrBytes);
    });

    child.on('error', (error) => {
      finish(reject, error, timer);
    });

    child.on('close', (code, signal) => {
      finish(
        resolve,
        {
          code,
          signal,
          timedOut,
          outputLimitExceeded,
          stdout: Buffer.concat(stdoutChunks).toString('utf8'),
          stderr: Buffer.concat(stderrChunks).toString('utf8'),
          durationMs: Date.now() - startedAt,
        },
        timer,
      );
    });

    child.stdin.on('error', () => {
      // The child may exit before consuming stdin. That is not fatal for judging.
    });
    child.stdin.end(input);
  });
}

async function compileCpp(sourcePath, binaryPath, workingDirectory) {
  return runProcess(
    env.judgeCppCompiler,
    [...env.judgeCppFlags, sourcePath, '-o', binaryPath],
    {
      cwd: workingDirectory,
      timeoutMs: env.judgeCompileTimeoutMs,
      extraPath: CPP_COMPILER_DIR,
    },
  );
}

async function runCompiledBinary(binaryPath, workingDirectory, input, timeLimitMs) {
  return runProcess(binaryPath, [], {
    cwd: workingDirectory,
    input,
    timeoutMs: timeLimitMs,
    extraPath: CPP_COMPILER_DIR,
  });
}

async function runPythonScript(sourcePath, workingDirectory, input, timeLimitMs) {
  return runProcess(
    env.judgePythonCommand,
    [...env.judgePythonArgs, sourcePath],
    {
      cwd: workingDirectory,
      input,
      timeoutMs: timeLimitMs,
    },
  );
}

async function runNodeScript(sourcePath, workingDirectory, input, timeLimitMs) {
  return runProcess(
    env.judgeNodeCommand,
    [...env.judgeNodeArgs, sourcePath],
    {
      cwd: workingDirectory,
      input,
      timeoutMs: timeLimitMs,
    },
  );
}

export async function judgeCppSubmission(submission, tests) {
  await fs.mkdir(env.judgeWorkDir, { recursive: true });

  const workingDirectory = await fs.mkdtemp(path.join(env.judgeWorkDir, 'job-'));
  const sourcePath = path.join(workingDirectory, CPP_SOURCE_FILE);
  const binaryPath = path.join(workingDirectory, CPP_BINARY_FILE);

  try {
    await fs.writeFile(sourcePath, submission.code, 'utf8');

    let compilation;

    try {
      compilation = await compileCpp(sourcePath, binaryPath, workingDirectory);
    } catch (error) {
      return createResult({
        status: 'CE',
        errorMessage: truncateText(
          formatProcessStartError('Compilation', env.judgeCppCompiler, error),
        ),
      });
    }

    if (compilation.timedOut) {
      return createResult({
        status: 'CE',
        errorMessage: `Compilation timed out after ${env.judgeCompileTimeoutMs} ms`,
      });
    }

    if (compilation.outputLimitExceeded) {
      return createResult({
        status: 'CE',
        errorMessage: 'Compilation output exceeded the configured limit',
      });
    }

    if (compilation.code !== 0) {
      return createResult({
        status: 'CE',
        errorMessage: truncateText(compilation.stderr || compilation.stdout || 'Compilation failed'),
      });
    }

    let maxExecutionTimeMs = 0;

    for (const [index, test] of tests.entries()) {
      let execution;

      try {
        execution = await runCompiledBinary(
          binaryPath,
          workingDirectory,
          test.input,
          submission.timeLimitMs,
        );
      } catch (error) {
        return createResult({
          status: 'RE',
          errorMessage: truncateText(
            formatProcessStartError('Execution', binaryPath, error),
          ),
          executionTimeMs: maxExecutionTimeMs || null,
        });
      }

      maxExecutionTimeMs = Math.max(maxExecutionTimeMs, execution.durationMs);

      if (execution.timedOut) {
        return createResult({
          status: 'TLE',
          errorMessage: `Time limit exceeded on test #${index + 1}`,
          executionTimeMs: submission.timeLimitMs,
        });
      }

      if (execution.outputLimitExceeded) {
        return createResult({
          status: 'RE',
          errorMessage: `Program produced too much output on test #${index + 1}`,
          executionTimeMs: maxExecutionTimeMs,
        });
      }

      if (execution.code !== 0) {
        return createResult({
          status: 'RE',
          errorMessage: truncateText(
            execution.stderr || `Process exited with code ${execution.code ?? 'unknown'}`,
          ),
          executionTimeMs: maxExecutionTimeMs,
        });
      }

      if (normalizeOutput(execution.stdout) !== normalizeOutput(test.output)) {
        return createResult({
          status: 'WA',
          errorMessage: `Wrong answer on test #${index + 1}`,
          executionTimeMs: maxExecutionTimeMs,
        });
      }
    }

    return createResult({
      status: 'OK',
      executionTimeMs: maxExecutionTimeMs,
    });
  } finally {
    await fs.rm(workingDirectory, { recursive: true, force: true });
  }
}

export async function judgePythonSubmission(submission, tests) {
  await fs.mkdir(env.judgeWorkDir, { recursive: true });

  const workingDirectory = await fs.mkdtemp(path.join(env.judgeWorkDir, 'job-'));
  const sourcePath = path.join(workingDirectory, PYTHON_SOURCE_FILE);

  try {
    await fs.writeFile(sourcePath, submission.code, 'utf8');

    let maxExecutionTimeMs = 0;

    for (const [index, test] of tests.entries()) {
      let execution;

      try {
        execution = await runPythonScript(
          sourcePath,
          workingDirectory,
          test.input,
          submission.timeLimitMs,
        );
      } catch (error) {
        return createResult({
          status: 'RE',
          errorMessage: truncateText(
            formatProcessStartError('Execution', env.judgePythonCommand, error),
          ),
          executionTimeMs: maxExecutionTimeMs || null,
        });
      }

      maxExecutionTimeMs = Math.max(maxExecutionTimeMs, execution.durationMs);

      if (execution.timedOut) {
        return createResult({
          status: 'TLE',
          errorMessage: `Time limit exceeded on test #${index + 1}`,
          executionTimeMs: submission.timeLimitMs,
        });
      }

      if (execution.outputLimitExceeded) {
        return createResult({
          status: 'RE',
          errorMessage: `Program produced too much output on test #${index + 1}`,
          executionTimeMs: maxExecutionTimeMs,
        });
      }

      if (execution.code !== 0) {
        return createResult({
          status: 'RE',
          errorMessage: truncateText(
            execution.stderr || `Process exited with code ${execution.code ?? 'unknown'}`,
          ),
          executionTimeMs: maxExecutionTimeMs,
        });
      }

      if (normalizeOutput(execution.stdout) !== normalizeOutput(test.output)) {
        return createResult({
          status: 'WA',
          errorMessage: `Wrong answer on test #${index + 1}`,
          executionTimeMs: maxExecutionTimeMs,
        });
      }
    }

    return createResult({
      status: 'OK',
      executionTimeMs: maxExecutionTimeMs,
    });
  } finally {
    await fs.rm(workingDirectory, { recursive: true, force: true });
  }
}

export async function judgeJavascriptSubmission(submission, tests) {
  await fs.mkdir(env.judgeWorkDir, { recursive: true });

  const workingDirectory = await fs.mkdtemp(path.join(env.judgeWorkDir, 'job-'));
  const sourcePath = path.join(workingDirectory, JS_SOURCE_FILE);

  try {
    await fs.writeFile(sourcePath, submission.code, 'utf8');

    let maxExecutionTimeMs = 0;

    for (const [index, test] of tests.entries()) {
      let execution;

      try {
        execution = await runNodeScript(
          sourcePath,
          workingDirectory,
          test.input,
          submission.timeLimitMs,
        );
      } catch (error) {
        return createResult({
          status: 'RE',
          errorMessage: truncateText(
            formatProcessStartError('Execution', env.judgeNodeCommand, error),
          ),
          executionTimeMs: maxExecutionTimeMs || null,
        });
      }

      maxExecutionTimeMs = Math.max(maxExecutionTimeMs, execution.durationMs);

      if (execution.timedOut) {
        return createResult({
          status: 'TLE',
          errorMessage: `Time limit exceeded on test #${index + 1}`,
          executionTimeMs: submission.timeLimitMs,
        });
      }

      if (execution.outputLimitExceeded) {
        return createResult({
          status: 'RE',
          errorMessage: `Program produced too much output on test #${index + 1}`,
          executionTimeMs: maxExecutionTimeMs,
        });
      }

      if (execution.code !== 0) {
        return createResult({
          status: 'RE',
          errorMessage: truncateText(
            execution.stderr || `Process exited with code ${execution.code ?? 'unknown'}`,
          ),
          executionTimeMs: maxExecutionTimeMs,
        });
      }

      if (normalizeOutput(execution.stdout) !== normalizeOutput(test.output)) {
        return createResult({
          status: 'WA',
          errorMessage: `Wrong answer on test #${index + 1}`,
          executionTimeMs: maxExecutionTimeMs,
        });
      }
    }

    return createResult({
      status: 'OK',
      executionTimeMs: maxExecutionTimeMs,
    });
  } finally {
    await fs.rm(workingDirectory, { recursive: true, force: true });
  }
}

export { truncateText };
