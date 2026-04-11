import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import { env } from './config/env.js';
import { errorHandler } from './middlewares/error-handler.js';
import { notFoundHandler } from './middlewares/not-found.js';
import { apiRouter } from './routes/index.js';

function buildCorsOptions() {
  return {
    credentials: true,
    origin(origin, callback) {
      // Normalize origin and allowed origins by removing trailing slashes for comparison
      const normalizedOrigin = origin ? origin.replace(/\/$/, '') : null;
      const allowedOrigins = env.corsOrigins.map(o => o.replace(/\/$/, ''));

      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(normalizedOrigin)) {
        callback(null, true);
        return;
      }

      console.error(`[CORS Error] Origin "${origin}" is not allowed. Allowed origins: ${env.corsOrigins.join(', ')}`);
      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
  };
}

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: env.bodyLimit }));
  app.use(express.urlencoded({ extended: false }));

  app.get('/health', (req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'codelearn-backend',
      timestamp: new Date().toISOString(),
      env: env.nodeEnv,
    });
  });

  app.use(env.apiPrefix, apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

