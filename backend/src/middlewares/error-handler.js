import { env } from '../config/env.js';
import { ApiError } from '../utils/api-error.js';

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  const statusCode =
    error instanceof ApiError
      ? error.statusCode
      : typeof error.statusCode === 'number'
        ? error.statusCode
        : error.message?.includes('CORS')
          ? 403
          : 500;

  if (statusCode >= 500) {
    console.error('[error]', error);
  }

  res.status(statusCode).json({
    error: error.message || 'Internal Server Error',
    ...(env.nodeEnv === 'development' && error.stack ? { stack: error.stack } : {}),
  });
}

