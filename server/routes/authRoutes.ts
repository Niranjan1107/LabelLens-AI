import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { db } from '../db/database.ts';
import { inspectImageBuffer } from '../ai/ocrExtractor.ts';
import {
  AuthenticatedRequest,
  clearSessionCookie,
  hashPassword,
  isAdminConfigured,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyAdminPasscode,
  verifyPassword,
} from '../auth/auth.ts';

export const authRouter = Router();

const AVATARS_ROOT = path.resolve(process.cwd(), 'uploads', 'avatars');
const SCANS_UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(AVATARS_ROOT)) {
  fs.mkdirSync(AVATARS_ROOT, { recursive: true });
}

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 3 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png'];
    if (allowed.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, and PNG profile pictures are supported.'));
    }
  },
});

const DEFAULT_NOTIFICATION_PREFS = {
  scanCompleted: true,
  allergenAlert: true,
  weeklySummary: true,
  reportAvailable: true,
};

const DEFAULT_PRIVACY_PREFS = {
  storeScanHistory: true,
  analyticsOptIn: true,
  showRecommendations: true,
};

function computeAgeFromDob(dobStr: string | null | undefined): number | null {
  if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return null;
  const dob = new Date(`${dobStr}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 1 && age <= 120 ? age : null;
}

function getFirebaseWebConfig(): { apiKey: string; projectId?: string } | null {
  const envApiKey =
    process.env.FIREBASE_API_KEY?.trim() || process.env.VITE_FIREBASE_API_KEY?.trim();
  const envProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (!envApiKey) {
    return null;
  }
  return {
    apiKey: envApiKey,
    projectId: envProjectId || undefined,
  };
}

function hashesEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function getUserPayload(userId: number) {
  const user = db
    .prepare(
      `SELECT user_id, name, username, email, phone, date_of_birth, gender, location,
              avatar_path, role, preferred_language, onboarding_completed,
              notification_prefs_json, privacy_prefs_json, created_at
       FROM users WHERE user_id = ?`
    )
    .get(userId) as
    | {
        user_id: number;
        name: string;
        username: string | null;
        email: string;
        phone: string | null;
        date_of_birth: string | null;
        gender: string | null;
        location: string | null;
        avatar_path: string | null;
        role: 'user' | 'admin';
        preferred_language: 'en' | 'ta';
        onboarding_completed: number;
        notification_prefs_json: string | null;
        privacy_prefs_json: string | null;
        created_at: string;
      }
    | undefined;
  if (!user) return null;

  const profile = db
    .prepare(
      'SELECT age, weight, health_conditions, allergies, dietary_preferences, updated_at FROM health_profiles WHERE user_id = ?'
    )
    .get(userId) as
    | {
        age: number | null;
        weight: number | null;
        health_conditions: string;
        allergies: string;
        dietary_preferences: string | null;
        updated_at: string;
      }
    | undefined;

  const dobAge = computeAgeFromDob(user.date_of_birth);
  const resolvedAge = dobAge ?? profile?.age ?? null;

  let notifPrefs = DEFAULT_NOTIFICATION_PREFS;
  try {
    if (user.notification_prefs_json) {
      notifPrefs = { ...DEFAULT_NOTIFICATION_PREFS, ...JSON.parse(user.notification_prefs_json) };
    }
  } catch {
    // default
  }

  let privacyPrefs = DEFAULT_PRIVACY_PREFS;
  try {
    if (user.privacy_prefs_json) {
      privacyPrefs = { ...DEFAULT_PRIVACY_PREFS, ...JSON.parse(user.privacy_prefs_json) };
    }
  } catch {
    // default
  }

  return {
    userId: user.user_id,
    name: user.name,
    username: user.username || '',
    email: user.email,
    phone: user.phone || '',
    dateOfBirth: user.date_of_birth || '',
    gender: user.gender || '',
    location: user.location || '',
    avatarUrl: user.avatar_path || '',
    role: user.role,
    preferredLanguage: user.preferred_language === 'ta' ? 'ta' : 'en',
    onboardingCompleted: Boolean(user.onboarding_completed),
    notificationPrefs: notifPrefs,
    privacyPrefs: privacyPrefs,
    createdAt: user.created_at,
    healthProfile: profile
      ? {
          age: resolvedAge,
          weight: profile.weight,
          healthConditions: JSON.parse(profile.health_conditions || '[]') as string[],
          allergies: JSON.parse(profile.allergies || '[]') as string[],
          dietaryPreferences: JSON.parse(profile.dietary_preferences || '[]') as string[],
          updatedAt: profile.updated_at,
        }
      : {
          age: resolvedAge,
          weight: null,
          healthConditions: [],
          allergies: [],
          dietaryPreferences: [],
          updatedAt: null,
        },
  };
}

authRouter.get('/config', (_req, res) => {
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || null;
  const fbCfg = getFirebaseWebConfig();
  res.json({
    googleEnabled: Boolean(googleClientId),
    googleClientId,
    firebaseGoogleEnabled: Boolean(fbCfg?.apiKey),
    firebaseProjectId: fbCfg?.projectId || null,
    adminStatus: isAdminConfigured(),
  });
});

authRouter.post('/register', (req, res) => {
  const { name, email, password, confirmPassword, acceptedTerms } = req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (cleanName.length < 2 || cleanName.length > 80) {
    res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
    return;
  }
  if (!isValidEmail(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }
  if (!acceptedTerms) {
    res.status(400).json({ error: 'Please accept the Terms and Food-Awareness Disclaimer to continue.' });
    return;
  }

  const existing = db.prepare('SELECT user_id FROM users WHERE email = ?').get(cleanEmail) as
    | { user_id: number }
    | undefined;
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      'INSERT INTO users (name, email, password_hash, role, preferred_language, onboarding_completed) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(cleanName, cleanEmail, passwordHash, 'user', 'en', 0);

  const userId = Number(result.lastInsertRowid);
  db.prepare('INSERT INTO health_profiles (user_id, health_conditions, allergies) VALUES (?, ?, ?)').run(
    userId,
    '[]',
    '[]'
  );

  const token = signSessionToken({ userId, email: cleanEmail, role: 'user' }, false);
  setSessionCookie(res, token, false, req);
  res.status(201).json({
    token,
    user: getUserPayload(userId),
  });
});

authRouter.post('/login', (req, res) => {
  const { email, password, rememberMe } = req.body ?? {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!isValidEmail(cleanEmail) || typeof password !== 'string' || password.length === 0) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }

  const user = db
    .prepare('SELECT user_id, email, password_hash, role FROM users WHERE email = ?')
    .get(cleanEmail) as
    | { user_id: number; email: string; password_hash: string; role: 'user' | 'admin' }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken(
    { userId: user.user_id, email: user.email, role: user.role },
    Boolean(rememberMe)
  );
  setSessionCookie(res, token, Boolean(rememberMe), req);
  res.json({
    token,
    user: getUserPayload(user.user_id),
  });
});

authRouter.post('/google', async (req, res) => {
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!googleClientId) {
    res.status(503).json({ error: 'Google sign-in is not configured on this server.' });
    return;
  }
  const { idToken } = req.body ?? {};
  if (typeof idToken !== 'string' || idToken.length < 20) {
    res.status(400).json({ error: 'Missing Google credential token.' });
    return;
  }

  try {
    const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Google token verification failed.' });
      return;
    }
    const info = (await verifyRes.json()) as {
      aud?: string;
      email?: string;
      email_verified?: string;
      name?: string;
    };
    if (info.aud !== googleClientId || !info.email || info.email_verified !== 'true') {
      res.status(401).json({ error: 'Google account verification failed.' });
      return;
    }

    const email = info.email.toLowerCase();
    let user = db.prepare('SELECT user_id, role FROM users WHERE email = ?').get(email) as
      | { user_id: number; role: 'user' | 'admin' }
      | undefined;

    if (!user) {
      const randomPass = hashPassword(crypto.randomBytes(24).toString('hex'));
      const insert = db
        .prepare(
          'INSERT INTO users (name, email, password_hash, role, preferred_language, onboarding_completed) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(info.name || email.split('@')[0], email, randomPass, 'user', 'en', 0);
      const userId = Number(insert.lastInsertRowid);
      db.prepare('INSERT INTO health_profiles (user_id, health_conditions, allergies) VALUES (?, ?, ?)').run(
        userId,
        '[]',
        '[]'
      );
      user = { user_id: userId, role: 'user' };
    }

    const token = signSessionToken({ userId: user.user_id, email, role: user.role }, true);
    setSessionCookie(res, token, true, req);
    res.json({ token, user: getUserPayload(user.user_id) });
  } catch {
    res.status(502).json({ error: 'Unable to reach Google authentication service.' });
  }
});

authRouter.post('/firebase-google', async (req, res) => {
  const fbCfg = getFirebaseWebConfig();
  if (!fbCfg?.apiKey) {
    res.status(503).json({
      error: 'Firebase Google authentication is not configured on this server.',
    });
    return;
  }
  const { idToken } = req.body ?? {};
  if (typeof idToken !== 'string' || idToken.length < 20) {
    res.status(400).json({ error: 'Missing Firebase ID token.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbCfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!verifyRes.ok) {
      let fbErr = 'Google sign-in verification failed.';
      try {
        const errBody = (await verifyRes.json()) as { error?: { message?: string } };
        if (errBody.error?.message === 'TOKEN_EXPIRED') {
          fbErr = 'Your Google sign-in token expired. Please try again.';
        } else if (errBody.error?.message === 'INVALID_ID_TOKEN') {
          fbErr = 'Invalid Google sign-in token. Please try again.';
        } else if (errBody.error?.message?.includes('API_KEY_INVALID')) {
          fbErr = 'Firebase API key is invalid on the server. Check FIREBASE_API_KEY in environment variables.';
        }
      } catch {
        // keep default message
      }
      res.status(401).json({ error: fbErr });
      return;
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };

    const fbUser = payload.users?.[0];
    if (!fbUser?.email || !fbUser.emailVerified) {
      res.status(401).json({ error: 'Verified Google email is required.' });
      return;
    }

    const email = fbUser.email.toLowerCase();
    let user = db.prepare('SELECT user_id, role FROM users WHERE email = ?').get(email) as
      | { user_id: number; role: 'user' | 'admin' }
      | undefined;

    if (!user) {
      const randomPass = hashPassword(crypto.randomBytes(24).toString('hex'));
      const insert = db
        .prepare(
          'INSERT INTO users (name, email, password_hash, role, preferred_language, onboarding_completed) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(fbUser.displayName || email.split('@')[0], email, randomPass, 'user', 'en', 0);
      const userId = Number(insert.lastInsertRowid);
      db.prepare('INSERT INTO health_profiles (user_id, health_conditions, allergies) VALUES (?, ?, ?)').run(
        userId,
        '[]',
        '[]'
      );
      user = { user_id: userId, role: 'user' };
    }

    const token = signSessionToken({ userId: user.user_id, email, role: user.role }, true);
    setSessionCookie(res, token, true, req);
    res.json({ token, user: getUserPayload(user.user_id) });
  } catch {
    res.status(502).json({ error: 'Unable to verify Google authentication right now.' });
  }
});

authRouter.post('/logout', (req, res) => {
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const payload = getUserPayload(req.authUser!.userId);
  if (!payload) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: payload });
});

authRouter.put('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const body = req.body ?? {};
  const {
    name,
    username,
    phone,
    dateOfBirth,
    gender,
    location,
    preferredLanguage,
    age,
    weight,
    healthConditions,
    allergies,
    dietaryPreferences,
    notificationPrefs,
    privacyPrefs,
    completeOnboarding,
  } = body;

  if (typeof name === 'string') {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }
    db.prepare('UPDATE users SET name = ? WHERE user_id = ?').run(trimmed, userId);
  }

  if (typeof username === 'string') {
    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
    if (cleanUsername.length > 0) {
      if (cleanUsername.length < 3 || cleanUsername.length > 32) {
        res.status(400).json({ error: 'Username must be 3–32 characters (letters, numbers, _, ., -).' });
        return;
      }
      const dup = db
        .prepare('SELECT user_id FROM users WHERE LOWER(username) = ? AND user_id != ?')
        .get(cleanUsername, userId) as { user_id: number } | undefined;
      if (dup) {
        res.status(409).json({ error: 'This username is already taken.' });
        return;
      }
    }
    db.prepare('UPDATE users SET username = ? WHERE user_id = ?').run(cleanUsername, userId);
  }

  if (typeof phone === 'string') {
    const cleanPhone = phone.trim().slice(0, 24);
    db.prepare('UPDATE users SET phone = ? WHERE user_id = ?').run(cleanPhone, userId);
  }

  let computedDobAge: number | null | undefined = undefined;
  if (typeof dateOfBirth === 'string') {
    const cleanDob = dateOfBirth.trim();
    if (cleanDob.length > 0) {
      const calcAge = computeAgeFromDob(cleanDob);
      if (calcAge === null) {
        res.status(400).json({ error: 'Please enter a valid date of birth (YYYY-MM-DD).' });
        return;
      }
      computedDobAge = calcAge;
    } else {
      computedDobAge = null;
    }
    db.prepare('UPDATE users SET date_of_birth = ? WHERE user_id = ?').run(cleanDob, userId);
  }

  if (typeof gender === 'string') {
    db.prepare('UPDATE users SET gender = ? WHERE user_id = ?').run(gender.trim().slice(0, 32), userId);
  }

  if (typeof location === 'string') {
    db.prepare('UPDATE users SET location = ? WHERE user_id = ?').run(location.trim().slice(0, 80), userId);
  }

  if (preferredLanguage === 'en' || preferredLanguage === 'ta') {
    db.prepare('UPDATE users SET preferred_language = ? WHERE user_id = ?').run(preferredLanguage, userId);
  }

  if (completeOnboarding === true) {
    db.prepare('UPDATE users SET onboarding_completed = 1 WHERE user_id = ?').run(userId);
  }

  if (notificationPrefs && typeof notificationPrefs === 'object') {
    const nextNotif = {
      scanCompleted: Boolean(notificationPrefs.scanCompleted),
      allergenAlert: Boolean(notificationPrefs.allergenAlert),
      weeklySummary: Boolean(notificationPrefs.weeklySummary),
      reportAvailable: Boolean(notificationPrefs.reportAvailable),
    };
    db.prepare('UPDATE users SET notification_prefs_json = ? WHERE user_id = ?').run(
      JSON.stringify(nextNotif),
      userId
    );
  }

  if (privacyPrefs && typeof privacyPrefs === 'object') {
    const nextPrivacy = {
      storeScanHistory: Boolean(privacyPrefs.storeScanHistory),
      analyticsOptIn: Boolean(privacyPrefs.analyticsOptIn),
      showRecommendations: Boolean(privacyPrefs.showRecommendations),
    };
    db.prepare('UPDATE users SET privacy_prefs_json = ? WHERE user_id = ?').run(
      JSON.stringify(nextPrivacy),
      userId
    );
  }

  const hasHealthPayload =
    age !== undefined ||
    computedDobAge !== undefined ||
    weight !== undefined ||
    healthConditions !== undefined ||
    allergies !== undefined ||
    dietaryPreferences !== undefined;

  if (hasHealthPayload) {
    const existingProfile = db
      .prepare(
        'SELECT age, weight, health_conditions, allergies, dietary_preferences FROM health_profiles WHERE user_id = ?'
      )
      .get(userId) as
      | {
          age: number | null;
          weight: number | null;
          health_conditions: string;
          allergies: string;
          dietary_preferences: string | null;
        }
      | undefined;

    let parsedAge: number | null = existingProfile?.age ?? null;
    if (computedDobAge !== undefined) {
      parsedAge = computedDobAge;
    } else if (age !== undefined) {
      parsedAge = age === null || age === '' ? null : Number(age);
      if (parsedAge !== null && (!Number.isFinite(parsedAge) || parsedAge < 1 || parsedAge > 120)) {
        res.status(400).json({ error: 'Age must be between 1 and 120.' });
        return;
      }
    }

    let parsedWeight: number | null = existingProfile?.weight ?? null;
    if (weight !== undefined) {
      parsedWeight = weight === null || weight === '' ? null : Number(weight);
      if (parsedWeight !== null && (!Number.isFinite(parsedWeight) || parsedWeight < 5 || parsedWeight > 400)) {
        res.status(400).json({ error: 'Weight must be between 5 and 400 kg.' });
        return;
      }
    }

    const cleanConditions =
      healthConditions !== undefined
        ? Array.isArray(healthConditions)
          ? healthConditions
              .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
              .map((c) => c.trim())
          : []
        : (JSON.parse(existingProfile?.health_conditions || '[]') as string[]);

    const cleanAllergies =
      allergies !== undefined
        ? Array.isArray(allergies)
          ? allergies
              .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
              .map((a) => a.trim())
          : []
        : (JSON.parse(existingProfile?.allergies || '[]') as string[]);

    const cleanDietary =
      dietaryPreferences !== undefined
        ? Array.isArray(dietaryPreferences)
          ? dietaryPreferences
              .filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
              .map((d) => d.trim())
          : []
        : (JSON.parse(existingProfile?.dietary_preferences || '[]') as string[]);

    db.prepare(
      `INSERT INTO health_profiles (user_id, age, weight, health_conditions, allergies, dietary_preferences, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         age = excluded.age,
         weight = excluded.weight,
         health_conditions = excluded.health_conditions,
         allergies = excluded.allergies,
         dietary_preferences = excluded.dietary_preferences,
         updated_at = datetime('now')`
    ).run(
      userId,
      parsedAge,
      parsedWeight,
      JSON.stringify(cleanConditions),
      JSON.stringify(cleanAllergies),
      JSON.stringify(cleanDietary)
    );
  }

  res.json({ user: getUserPayload(userId) });
});

authRouter.post('/avatar', requireAuth, (req: AuthenticatedRequest, res) => {
  avatarUpload.single('avatar')(req, res, (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'Avatar upload failed.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please select a JPG or PNG profile picture.' });
      return;
    }

    const imgCheck = inspectImageBuffer(req.file.buffer, req.file.mimetype);
    if (!imgCheck.valid || !imgCheck.mimeType) {
      res.status(400).json({ error: imgCheck.error || 'Invalid image format.' });
      return;
    }

    const userId = req.authUser!.userId;
    const userAvatarDir = path.resolve(AVATARS_ROOT, String(userId));
    if (!userAvatarDir.startsWith(AVATARS_ROOT + path.sep)) {
      res.status(400).json({ error: 'Invalid avatar directory.' });
      return;
    }
    if (!fs.existsSync(userAvatarDir)) {
      fs.mkdirSync(userAvatarDir, { recursive: true });
    }

    // Remove previous custom avatar file if any
    const prevRow = db.prepare('SELECT avatar_path FROM users WHERE user_id = ?').get(userId) as
      | { avatar_path: string | null }
      | undefined;
    if (prevRow?.avatar_path) {
      const oldName = path.basename(prevRow.avatar_path);
      const oldResolved = path.resolve(userAvatarDir, oldName);
      if (oldResolved.startsWith(userAvatarDir + path.sep) && fs.existsSync(oldResolved)) {
        fs.unlinkSync(oldResolved);
      }
    }

    const ext = imgCheck.mimeType === 'image/png' ? 'png' : 'jpg';
    const filename = `avatar_${crypto.randomUUID()}.${ext}`;
    const targetPath = path.resolve(userAvatarDir, filename);
    if (!targetPath.startsWith(userAvatarDir + path.sep)) {
      res.status(400).json({ error: 'Invalid avatar path.' });
      return;
    }
    fs.writeFileSync(targetPath, req.file.buffer);
    const publicPath = `/api/auth/avatar/${userId}/${filename}`;
    db.prepare('UPDATE users SET avatar_path = ? WHERE user_id = ?').run(publicPath, userId);

    res.json({ user: getUserPayload(userId) });
  });
});

authRouter.delete('/avatar', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const prevRow = db.prepare('SELECT avatar_path FROM users WHERE user_id = ?').get(userId) as
    | { avatar_path: string | null }
    | undefined;
  if (prevRow?.avatar_path) {
    const userAvatarDir = path.resolve(AVATARS_ROOT, String(userId));
    const oldResolved = path.resolve(userAvatarDir, path.basename(prevRow.avatar_path));
    if (oldResolved.startsWith(userAvatarDir + path.sep) && fs.existsSync(oldResolved)) {
      fs.unlinkSync(oldResolved);
    }
  }
  db.prepare("UPDATE users SET avatar_path = '' WHERE user_id = ?").run(userId);
  res.json({ user: getUserPayload(userId) });
});

authRouter.get('/avatar/:userId/:filename', requireAuth, (req: AuthenticatedRequest, res) => {
  const paramUserId = Number(req.params.userId);
  if (paramUserId !== req.authUser!.userId && req.authUser!.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const safeName = path.basename(req.params.filename);
  const userAvatarDir = path.resolve(AVATARS_ROOT, String(paramUserId));
  const resolved = path.resolve(userAvatarDir, safeName);
  if (!resolved.startsWith(userAvatarDir + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Avatar not found.' });
    return;
  }
  res.sendFile(resolved);
});

authRouter.post('/email-change/request', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const { newEmail } = req.body ?? {};
  const cleanEmail = typeof newEmail === 'string' ? newEmail.trim().toLowerCase() : '';

  if (!isValidEmail(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid new email address.' });
    return;
  }
  if (cleanEmail === req.authUser!.email.toLowerCase()) {
    res.status(400).json({ error: 'New email must be different from your current email.' });
    return;
  }

  const existing = db.prepare('SELECT user_id FROM users WHERE email = ?').get(cleanEmail) as
    | { user_id: number }
    | undefined;
  if (existing) {
    res.status(409).json({ error: 'This email address is already registered to another account.' });
    return;
  }

  const rawCode = crypto.randomInt(100000, 999999).toString();
  const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  db.prepare(
    'UPDATE users SET pending_email = ?, email_change_code_hash = ?, email_change_expires_at = ? WHERE user_id = ?'
  ).run(cleanEmail, codeHash, expiresAt, userId);

  console.info(`[LabelLens Email Change] Verification code for user #${userId} -> ${cleanEmail}: ${rawCode}`);

  res.json({
    message: `A 6-digit verification code has been generated for ${cleanEmail} (valid for 15 minutes).`,
    pendingEmail: cleanEmail,
    ...(process.env.NODE_ENV !== 'production' ? { verificationCodePreview: rawCode } : {}),
  });
});

authRouter.post('/email-change/verify', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const { code } = req.body ?? {};
  const cleanCode = typeof code === 'string' ? code.trim() : '';

  if (cleanCode.length !== 6) {
    res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
    return;
  }

  const row = db
    .prepare(
      'SELECT pending_email, email_change_code_hash, email_change_expires_at, role FROM users WHERE user_id = ?'
    )
    .get(userId) as
    | {
        pending_email: string | null;
        email_change_code_hash: string | null;
        email_change_expires_at: string | null;
        role: 'user' | 'admin';
      }
    | undefined;

  if (!row || !row.pending_email || !row.email_change_code_hash || !row.email_change_expires_at) {
    res.status(400).json({ error: 'No active email change request found. Please request a new code.' });
    return;
  }
  if (Date.now() > Date.parse(row.email_change_expires_at)) {
    res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
    return;
  }

  const providedHash = crypto.createHash('sha256').update(cleanCode).digest('hex');
  if (!hashesEqual(providedHash, row.email_change_code_hash)) {
    res.status(400).json({ error: 'Invalid verification code.' });
    return;
  }

  const conflict = db
    .prepare('SELECT user_id FROM users WHERE email = ? AND user_id != ?')
    .get(row.pending_email, userId) as { user_id: number } | undefined;
  if (conflict) {
    res.status(409).json({ error: 'This email address is no longer available.' });
    return;
  }

  db.prepare(
    'UPDATE users SET email = ?, pending_email = NULL, email_change_code_hash = NULL, email_change_expires_at = NULL WHERE user_id = ?'
  ).run(row.pending_email, userId);

  const token = signSessionToken({ userId, email: row.pending_email, role: row.role }, true);
  setSessionCookie(res, token, true, req);
  res.json({ token, user: getUserPayload(userId), message: 'Email address updated and verified.' });
});

authRouter.delete('/account', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser!.userId;
  const { confirmText } = req.body ?? {};

  if (confirmText !== 'DELETE') {
    res.status(400).json({ error: 'Please type DELETE to confirm permanent account deletion.' });
    return;
  }

  // Clean up user scan files and avatar directory safely
  const userScanDir = path.resolve(SCANS_UPLOADS_ROOT, String(userId));
  if (userScanDir.startsWith(SCANS_UPLOADS_ROOT + path.sep) && fs.existsSync(userScanDir)) {
    fs.rmSync(userScanDir, { recursive: true, force: true });
  }
  const userAvatarDir = path.resolve(AVATARS_ROOT, String(userId));
  if (userAvatarDir.startsWith(AVATARS_ROOT + path.sep) && fs.existsSync(userAvatarDir)) {
    fs.rmSync(userAvatarDir, { recursive: true, force: true });
  }

  db.prepare('DELETE FROM users WHERE user_id = ?').run(userId);
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

authRouter.post('/forgot-password', (req, res) => {
  const { email } = req.body ?? {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!isValidEmail(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const user = db.prepare('SELECT user_id FROM users WHERE email = ?').get(cleanEmail) as
    | { user_id: number }
    | undefined;

  if (user) {
    const rawCode = crypto.randomInt(100000, 999999).toString();
    const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    db.prepare('UPDATE users SET reset_token_hash = ?, reset_expires_at = ? WHERE user_id = ?').run(
      codeHash,
      expiresAt,
      user.user_id
    );
    // Log reset code on server only for administrator / local preview inspection
    console.info(`[LabelLens Password Reset] Verification code generated for ${cleanEmail}: ${rawCode}`);
  }

  res.json({
    message:
      'If an account matches that email, a 6-digit verification code has been generated (valid for 15 minutes).',
  });
});

authRouter.post('/reset-password', (req, res) => {
  const { email, code, newPassword, confirmPassword } = req.body ?? {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanCode = typeof code === 'string' ? code.trim() : '';

  if (!isValidEmail(cleanEmail) || cleanCode.length !== 6) {
    res.status(400).json({ error: 'Valid email and 6-digit verification code are required.' });
    return;
  }
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const user = db
    .prepare('SELECT user_id, reset_token_hash, reset_expires_at FROM users WHERE email = ?')
    .get(cleanEmail) as
    | { user_id: number; reset_token_hash: string | null; reset_expires_at: string | null }
    | undefined;

  if (!user || !user.reset_token_hash || !user.reset_expires_at) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }
  if (Date.now() > Date.parse(user.reset_expires_at)) {
    res.status(400).json({ error: 'Reset code has expired. Please request a new one.' });
    return;
  }

  const providedHash = crypto.createHash('sha256').update(cleanCode).digest('hex');
  if (!hashesEqual(providedHash, user.reset_token_hash)) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }

  db.prepare(
    'UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_expires_at = NULL WHERE user_id = ?'
  ).run(hashPassword(newPassword), user.user_id);

  res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
});

authRouter.post('/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and a new password (min 8 chars) are required.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New passwords do not match.' });
    return;
  }

  const user = db
    .prepare('SELECT password_hash FROM users WHERE user_id = ?')
    .get(req.authUser!.userId) as { password_hash: string } | undefined;

  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE user_id = ?').run(
    hashPassword(newPassword),
    req.authUser!.userId
  );
  res.json({ ok: true });
});

// First-run admin claim / elevation flow
authRouter.post('/admin/claim', requireAuth, (req: AuthenticatedRequest, res) => {
  const status = isAdminConfigured();
  const { passcode } = req.body ?? {};
  if (typeof passcode !== 'string' || passcode.trim().length < 6) {
    res.status(400).json({ error: 'Admin passcode must be at least 6 characters.' });
    return;
  }

  const userId = req.authUser!.userId;

  if (!status.claimed && !status.envConfigured) {
    // Atomic first-run claim
    const hashed = hashPassword(passcode.trim());
    const insertRes = db
      .prepare("INSERT OR IGNORE INTO admin_config (key, value) VALUES ('admin_passcode_hash', ?)")
      .run(hashed);
    if (insertRes.changes === 0) {
      res.status(409).json({ error: 'Admin passcode has already been claimed. Enter it to verify.' });
      return;
    }
    db.prepare("UPDATE users SET role = 'admin' WHERE user_id = ?").run(userId);
    const token = signSessionToken({ userId, email: req.authUser!.email, role: 'admin' }, true);
    setSessionCookie(res, token, true, req);
    res.json({ ok: true, token, user: getUserPayload(userId) });
    return;
  }

  if (!verifyAdminPasscode(passcode.trim())) {
    res.status(403).json({ error: 'Invalid administrator passcode.' });
    return;
  }

  db.prepare("UPDATE users SET role = 'admin' WHERE user_id = ?").run(userId);
  const token = signSessionToken({ userId, email: req.authUser!.email, role: 'admin' }, true);
  setSessionCookie(res, token, true, req);
  res.json({ ok: true, token, user: getUserPayload(userId) });
});
