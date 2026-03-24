import { findUserById, serializeUser } from '../modules/auth/auth.repository.js';
import { ApiError } from '../utils/api-error.js';
import { verifyJwt } from '../utils/jwt.js';

function extractBearerToken(authorizationHeader) {
  if (typeof authorizationHeader !== 'string' || authorizationHeader.trim() === '') {
    return null;
  }

  const [scheme, token, extra] = authorizationHeader.trim().split(/\s+/);

  if (scheme !== 'Bearer' || !token || extra) {
    return null;
  }

  return token;
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req.headers.authorization);

    if (!token) {
      throw new ApiError(401, 'Authorization token is required');
    }

    const payload = verifyJwt(token);

    if (!payload?.id) {
      throw new ApiError(401, 'Invalid or expired authorization token');
    }

    const userRecord = await findUserById(payload.id);

    if (!userRecord) {
      throw new ApiError(401, 'User for this token was not found');
    }

    req.auth = payload;
    req.userRecord = userRecord;
    req.user = serializeUser(userRecord);
    next();
  } catch (error) {
    next(
      error instanceof ApiError
        ? error
        : new ApiError(401, 'Invalid or expired authorization token'),
    );
  }
}

export function requireRole(...allowedRoles) {
  return function roleGuard(req, res, next) {
    if (!req.user) {
      next(new ApiError(401, 'Authorization token is required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new ApiError(403, 'You do not have permission to perform this action'));
      return;
    }

    next();
  };
}
