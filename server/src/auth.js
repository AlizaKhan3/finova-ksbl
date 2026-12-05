import jwt from 'jsonwebtoken';
import { httpError } from './http.js';
import { User } from './models.js';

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
  let payload;
  try {
    payload = jwt.verify(token, jwtSecret());
  } catch {
    return next(httpError(401, 'Session expired. Sign in again.'));
  }
  // A signed token is not enough: the account must still exist and be active (spec R12),
  // and the role comes from the database, not from the token.
  return User.findById(payload.sub)
    .select('name email role active')
    .lean()
    .then((account) => {
      if (!account) return next(httpError(401, 'Session expired. Sign in again.'));
      if (account.active === false) return next(httpError(403, 'This account is disabled.', 'USER_DISABLED'));
      req.user = { id: String(account._id), role: account.role, name: account.name, email: account.email };
      return next();
    })
    .catch(next);
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return next(httpError(403, 'Your role cannot do that.'));
    }
    return next();
  };
}
