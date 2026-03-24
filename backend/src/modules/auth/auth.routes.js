import { Router } from 'express';

import { requireAuth } from '../../middlewares/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { ApiError } from '../../utils/api-error.js';
import { signJwt } from '../../utils/jwt.js';
import { notImplemented } from '../../utils/not-implemented.js';
import { verifyPassword } from '../../utils/password.js';
import { findUserByEmail, normalizeEmail, serializeUser } from './auth.repository.js';

const authRouter = Router();

function logAuthEvent(eventName, details) {
  const serializedDetails = Object.entries(details)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
    .join(' ');

  console.log(`[auth] ${eventName}${serializedDetails ? ` ${serializedDetails}` : ''}`);
}

function getRequiredString(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiError(400, `${fieldName} is required`);
  }

  return value.trim();
}

authRouter.post('/register', notImplemented('POST /auth/register'));
authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(getRequiredString(req.body?.email ?? req.body?.login, 'Login'));
    const password = getRequiredString(req.body?.password, 'Password');
    const userRecord = await findUserByEmail(email);

    if (!userRecord?.password_hash) {
      logAuthEvent('login failed', {
        email,
        reason: 'user_not_found_or_no_password',
      });
      throw new ApiError(401, 'Invalid email or password');
    }

    const isValidPassword = await verifyPassword(password, userRecord.password_hash);

    if (!isValidPassword) {
      logAuthEvent('login failed', {
        email,
        reason: 'invalid_password',
      });
      throw new ApiError(401, 'Invalid email or password');
    }

    const user = serializeUser(userRecord);
    const token = signJwt({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    logAuthEvent('login success', {
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    res.status(200).json({ token, user });
  }),
);
authRouter.post('/google', notImplemented('POST /auth/google'));
authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    logAuthEvent('me success', {
      userId: req.user.id,
      email: req.user.email,
      role: req.user.role,
    });
    res.status(200).json(req.user);
  }),
);

export { authRouter };
