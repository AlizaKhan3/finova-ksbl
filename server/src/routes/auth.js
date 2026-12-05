import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { User, publicUser } from '../models.js';
import { requireAuth, signToken } from '../auth.js';
import { httpError, wrap } from '../http.js';

const router = Router();
const signInAttempts = new Map();

function limitSignIn(req, res, next) {
  const key = req.ip || 'local';
  const now = Date.now();
  const recent = (signInAttempts.get(key) || []).filter((at) => now - at < 60_000);
  if (recent.length >= 20) {
    res.status(429).json({ error: 'Too many sign-in attempts. Wait a minute and try again.' });
    return;
  }
  recent.push(now);
  signInAttempts.set(key, recent);
  next();
}

router.post('/register', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const phone = String(req.body.phone || '').trim();
  const city = String(req.body.city || '').trim();
  if (name.length < 2) throw httpError(400, 'Enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, 'Enter a valid email.');
  if (password.length < 8) throw httpError(400, 'Use at least 8 characters for the password.');
  const existing = await User.findOne({ email });
  if (existing) throw httpError(409, 'An account with that email already exists.');
  const user = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 10),
    role: 'borrower',
    phone,
    city,
  });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

router.post('/login', limitSignIn, wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw httpError(401, 'Email or password is incorrect.');
  }
  res.json({ token: signToken(user), user: publicUser(user) });
}));

router.get('/me', requireAuth, wrap(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw httpError(401, 'Account not found.');
  res.json({ user: publicUser(user) });
}));

export default router;
