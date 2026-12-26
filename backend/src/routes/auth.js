import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { db } from '../db/index.js';
import { COOKIE_NAME, getClientIp, requireAuth } from '../middleware/security.js';
import { ALL_PERMISSIONS, ROLE_PRESETS } from '../config/permissions.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes.' },
});

const loginSchema = z.object({
  email: z.string().trim().min(3).max(160),
  password: z.string().min(4).max(200),
});

router.post('/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid login ID and password are required.' });
  }

  const email = parsed.data.email.toLowerCase();
  const password = parsed.data.password;
  const ip = getClientIp(req);

  const user = await db.findUserByEmail(email);
  if (!user) {
    await db.addAuditLog({ actor_email: email, action: 'LOGIN_FAILED_UNKNOWN', ip_address: ip });
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  if (!user.is_active) {
    await db.addAuditLog({ actor_id: user.id, actor_email: user.email, action: 'LOGIN_BLOCKED_INACTIVE', ip_address: ip });
    return res.status(403).json({ error: 'This account has been deactivated by the owner.' });
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    return res.status(423).json({ error: 'Account temporarily locked due to repeated failed attempts. Try again later.' });
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    const attempts = (user.failed_attempts || 0) + 1;
    const locked_until = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    await db.updateUser(user.id, { failed_attempts: attempts, locked_until });
    await db.addAuditLog({
      actor_id: user.id,
      actor_email: user.email,
      action: 'LOGIN_FAILED_PASSWORD',
      ip_address: ip,
      details: { attempts },
    });
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  await db.updateUser(user.id, {
    failed_attempts: 0,
    locked_until: null,
    last_login_at: new Date().toISOString(),
  });

  const token = jwt.sign(
    { sub: user.id, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.isProd ? 'strict' : 'lax',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  });

  await db.addAuditLog({
    actor_id: user.id,
    actor_email: user.email,
    action: 'LOGIN_SUCCESS',
    ip_address: ip,
  });

  return res.json({
    user: {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      permissions: user.role === 'owner' ? ALL_PERMISSIONS.map((p) => p.key) : user.permissions,
    },
    meta: {
      allPermissions: ALL_PERMISSIONS,
      rolePresets: ROLE_PRESETS,
    },
  });
});

router.post('/logout', requireAuth, async (req, res) => {
  await db.addAuditLog({
    actor_id: req.user.id,
    actor_email: req.user.email,
    action: 'LOGOUT',
    ip_address: getClientIp(req),
  });
  res.clearCookie(COOKIE_NAME, { path: '/' });
  return res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({
    user: {
      ...req.user,
      permissions: req.user.role === 'owner' ? ALL_PERMISSIONS.map((p) => p.key) : req.user.permissions,
    },
    meta: {
      allPermissions: ALL_PERMISSIONS,
      rolePresets: ROLE_PRESETS,
    },
  });
});

export default router;
