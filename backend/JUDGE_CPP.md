# Judge Worker

The backend worker now does the full `judge_jobs` flow for supported submissions:

1. Claims a queued job from `judge_jobs`
2. Loads the submission and hidden tests from PostgreSQL
3. Compiles the source with the configured C++ compiler
4. Runs the binary against every test case
5. Writes `OK`, `WA`, `TLE`, `RE`, or `CE` back to `submissions`
6. Marks the job as `done` or retries it on infrastructure failures

## Required setup

You need the language runtimes you want to execute on the machine where the worker runs.

Default configuration expects:

```env
JUDGE_CPP_COMPILER=g++
JUDGE_CPP_FLAGS=-std=c++20,-O2,-pipe
JUDGE_PYTHON_COMMAND=python
JUDGE_PYTHON_ARGS=-I,-B
```

If a required compiler or interpreter is not installed or is missing from `PATH`, the worker will still dequeue the job, but the submission will finish with a clear error message in `errorMessage`.

## Useful environment variables

```env
JUDGE_CONCURRENCY=2
JUDGE_POLL_INTERVAL_MS=1000
JUDGE_JOB_LOCK_TIMEOUT_MS=300000
JUDGE_RETRY_DELAY_MS=5000
JUDGE_COMPILE_TIMEOUT_MS=10000
JUDGE_OUTPUT_LIMIT_BYTES=262144
JUDGE_WORK_DIR=
JUDGE_CPP_COMPILER=g++
JUDGE_CPP_FLAGS=-std=c++20,-O2,-pipe
JUDGE_PYTHON_COMMAND=python
JUDGE_PYTHON_ARGS=-I,-B
```

Notes:

- `JUDGE_CPP_FLAGS` is a comma-separated list.
- `JUDGE_WORK_DIR` is optional. If empty, the worker uses the OS temp directory.
- `JUDGE_JOB_LOCK_TIMEOUT_MS` controls when a stuck `running` job can be reclaimed.

## Run

```bash
cd backend
npm run worker
```

Run the API separately:

```bash
cd backend
npm run dev
```

## Current scope

- Full execution support is implemented for `cpp` and `python`.
- `javascript` submissions are still accepted by the API contract, but the worker currently finalizes them with `CE` and a clear configuration message.
- Timeout is enforced per test case.
- Memory limiting is not enforced yet; `memoryUsedKb` is currently left empty by the worker.
