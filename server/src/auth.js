import jwt from 'jsonwebtoken';
import { httpError } from './http.js';

export function jwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (!jwtSecret.warned) {
    console.warn('JWT_SECRET is not set. Using a development secret. Set JWT_SECRET before a shared deployment.');
    jwtSecret.warned = true;
  }
  return 'dev-only-finova-change-me';
}

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, name: user.name, email: user.email },
    jwtSecret(),
    { expiresIn: '7d' },
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return next(httpError(401, 'Sign in required'));
  try {
    const payload = jwt.verify(token, jwtSecret());
    req.user = { id: payload.sub, role: payload.role, name: payload.name, email: payload.email };
    return next();
  } catch {
    return next(httpError(401, 'Session expired. Sign in again.'));
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return next(httpError(403, 'Your role cannot do that.'));
    }
    return next();
  };
}
