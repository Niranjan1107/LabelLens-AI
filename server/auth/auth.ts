import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from '../db/database.ts';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
let warnedEphemeralSecret = false;

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production' && !warnedEphemeralSecret) {
    warnedEphemeralSecret = true;
    console.warn(
      '[LabelLens] SESSION_SECRET is not set (or <16 chars). Using an ephemeral secret; sessions will reset on restart.'
    );
  }
  return EPHEMERAL_SESSION_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export interface TokenPayload {
  userId: number;
  email: string;
  role: 'user' | 'admin';
  exp: number;
}

export function signSessionToken(payload: Omit<TokenPayload, 'exp'>, rememberMe = false): string {
  const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const fullPayload: TokenPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const data = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.userId || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

function isSecureRequest(req?: Request): boolean {
  if (!req) {
    return process.env.NODE_ENV === 'production';
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  return Boolean(req.secure);
}

export function setSessionCookie(res: Response, token: string, rememberMe = false, req?: Request): void {
  const maxAge = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
  const secure = isSecureRequest(req);
  const cookieParts = [
    `ll_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
    ...(secure ? ['Secure', 'Partitioned'] : []),
    `Max-Age=${maxAge}`,
  ];
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

export function clearSessionCookie(res: Response, req?: Request): void {
  const secure = isSecureRequest(req);
  const cookieParts = [
    'll_session=',
    'Path=/',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
    ...(secure ? ['Secure', 'Partitioned'] : []),
    'Max-Age=0',
  ];
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    userId: number;
    email: string;
    name: string;
    role: 'user' | 'admin';
    preferredLanguage: 'en' | 'ta';
    onboardingCompleted: boolean;
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let usedCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    token = parseCookie(req.headers.cookie, 'll_session');
    usedCookie = Boolean(token);
  }

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  // CSRF defense for cookie-authenticated mutations
  if (usedCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    const customHeader = req.headers['x-requested-with'];
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host && customHeader !== 'LabelLens') {
          res.status(403).json({ error: 'Origin verification failed.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
    } else if (customHeader !== 'LabelLens') {
      res.status(403).json({ error: 'Missing required request header.' });
      return;
    }
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const user = db
    .prepare(
      'SELECT user_id, name, email, role, preferred_language, onboarding_completed FROM users WHERE user_id = ?'
    )
    .get(payload.userId) as
    | {
        user_id: number;
        name: string;
        email: string;
        role: 'user' | 'admin';
        preferred_language: 'en' | 'ta';
        onboarding_completed: number;
      }
    | undefined;

  if (!user) {
    res.status(401).json({ error: 'Account no longer exists.' });
    return;
  }

  req.authUser = {
    userId: user.user_id,
    name: user.name,
    email: user.email,
    role: user.role,
    preferredLanguage: user.preferred_language === 'ta' ? 'ta' : 'en',
    onboardingCompleted: Boolean(user.onboarding_completed),
  };
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}

export function isAdminConfigured(): { envConfigured: boolean; claimed: boolean } {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) {
    return { envConfigured: true, claimed: true };
  }
  const row = db.prepare("SELECT value FROM admin_config WHERE key = 'admin_passcode_hash'").get() as
    | { value: string }
    | undefined;
  return { envConfigured: false, claimed: Boolean(row?.value) };
}

export function verifyAdminPasscode(passcode: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPass);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const row = db.prepare("SELECT value FROM admin_config WHERE key = 'admin_passcode_hash'").get() as
    | { value: string }
    | undefined;
  if (!row?.value) return false;
  return verifyPassword(passcode, row.value);
}
