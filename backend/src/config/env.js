import 'dotenv/config';
import os from 'node:os';
import path from 'node:path';

function parseNumber(name, fallback) {
  const rawValue = process.env[name];

  if (rawValue === undefined || rawValue === '') {
    return fallback;
  }

  const parsedValue = Number(rawValue);

  if (Number.isNaN(parsedValue)) {
    throw new Error(`Environment variable ${name} must be a number`);
  }

  return parsedValue;
}

function parseBoolean(name, fallback = false) {
  const rawValue = process.env[name];

  if (rawValue === undefined || rawValue === '') {
    return fallback;
  }

  return ['true', '1', 'yes', 'on'].includes(rawValue.toLowerCase());
}

function parseList(name, fallback = []) {
  const rawValue = process.env[name];

  if (!rawValue) {
    return fallback;
  }

  return rawValue
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  host: process.env.HOST ?? '0.0.0.0',
  port: parseNumber('PORT', 3000),
  apiPrefix: process.env.API_PREFIX ?? '/api',
  appBaseUrl: process.env.APP_BASE_URL ?? 'http://localhost:8080',
  corsOrigins: parseList('CORS_ORIGIN', ['http://localhost:5173']),
  bodyLimit: process.env.BODY_LIMIT ?? '10mb',
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/codelearn',
  databaseSsl: parseBoolean('DATABASE_SSL', false),
  databasePoolMax: parseNumber('DATABASE_POOL_MAX', 10),
  jwtSecret: process.env.JWT_SECRET ?? 'change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  judgeConcurrency: parseNumber('JUDGE_CONCURRENCY', 2),
  judgePollIntervalMs: parseNumber('JUDGE_POLL_INTERVAL_MS', 1000),
  judgeJobLockTimeoutMs: parseNumber('JUDGE_JOB_LOCK_TIMEOUT_MS', 300000),
  judgeRetryDelayMs: parseNumber('JUDGE_RETRY_DELAY_MS', 5000),
  judgeCompileTimeoutMs: parseNumber('JUDGE_COMPILE_TIMEOUT_MS', 10000),
  judgeOutputLimitBytes: parseNumber('JUDGE_OUTPUT_LIMIT_BYTES', 262144),
  judgeWorkDir:
    process.env.JUDGE_WORK_DIR && process.env.JUDGE_WORK_DIR.trim() !== ''
      ? process.env.JUDGE_WORK_DIR.trim()
      : path.join(os.tmpdir(), 'codelearn-judge'),
  judgeCppCompiler: process.env.JUDGE_CPP_COMPILER ?? 'g++',
  judgeCppFlags: parseList('JUDGE_CPP_FLAGS', ['-std=c++20', '-O2', '-pipe']),
  judgePythonCommand: process.env.JUDGE_PYTHON_COMMAND ?? 'python',
  judgePythonArgs: parseList('JUDGE_PYTHON_ARGS', ['-I', '-B']),
  judgeNodeCommand: process.env.JUDGE_NODE_COMMAND ?? 'node',
  judgeNodeArgs: parseList('JUDGE_NODE_ARGS', ['--no-warnings']),
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'change-me') {
  throw new Error('JWT_SECRET must be changed in production');
}
