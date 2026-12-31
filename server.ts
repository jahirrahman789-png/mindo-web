import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { emailService } from './src/server/emailService';
import { mindoFirewall } from './src/server/firewall';
import { persistentStorage, PersistentResetToken } from './src/server/storage';
import { firestoreRest, FirestoreBatchWrite } from './src/server/firestoreRest';
import {
  encryptBackupPayload,
  decryptBackupPayload,
  EncryptedBackupBundle,
} from './src/server/backupCrypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface StoredOtpRecord {
  code: string;
  expiresAt: number;
}

interface StoredCallRecord {
  callId: string;
  phone: string;
  code: string;
  expiresAt: number;
  answered: boolean;
  completed: boolean;
}

export interface UserAccountRecord {
  id: string;
  name: string;
  username: string;
  email: string;
  role?: 'admin' | 'user';
  avatar?: string;
  bio?: string;
  phone?: string;
  statusMessage?: string;
  presence?: string;
  joinedAt?: string;
  twoFactorEnabled?: boolean;
  twoFactorMethod?: 'email' | 'phone';
  isEmailVerified?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface AuthSessionPayload {
  uid: string;
  username: string;
  email: string;
  role: 'admin' | 'user';
  iat: number;
  exp: number;
}

type AuthenticatedRequest = express.Request & { authUser?: AuthSessionPayload };

const USERS_DB_FILE = persistentStorage.usersDbFile;
const SESSION_SECRET = persistentStorage.getOrCreateSessionSecret();
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function maskEmailAddress(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [namePart, domainPart] = parts;
  const maskedName =
    namePart.length <= 2
      ? namePart[0] + '*'
      : namePart[0] + '*'.repeat(Math.max(1, namePart.length - 2)) + namePart[namePart.length - 1];
  return `${maskedName}@${domainPart}`;
}

function issueSessionToken(user: Pick<UserAccountRecord, 'id' | 'username' | 'email' | 'role'>): string {
  const now = Date.now();
  const payload: AuthSessionPayload = {
    uid: user.id,
    username: user.username,
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'user',
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifySessionToken(token: string): AuthSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf-8')) as AuthSessionPayload;
    if (!parsed || !parsed.uid || !parsed.exp || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

function requireAuth(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction): void {
  const token = extractBearerToken(req);
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please sign in to MINDO.' });
    return;
  }
  req.authUser = session;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction): void {
  const adminKey = process.env.ADMIN_API_KEY;
  const providedKey = typeof req.headers['x-admin-key'] === 'string' ? req.headers['x-admin-key'] : '';
  if (adminKey && providedKey) {
    const aBuf = Buffer.from(adminKey, 'utf-8');
    const pBuf = Buffer.from(providedKey, 'utf-8');
    if (aBuf.length === pBuf.length && crypto.timingSafeEqual(aBuf, pBuf)) {
      next();
      return;
    }
  }

  const token = extractBearerToken(req);
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Authentication required for administrative access.' });
    return;
  }
  if (session.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: Administrator privileges required.' });
    return;
  }
  req.authUser = session;
  next();
}

function matchesAuthUser(
  authUser: AuthSessionPayload,
  candidateId?: string,
  candidateEmail?: string,
  candidateUsername?: string
): boolean {
  const uid = authUser.uid.toLowerCase();
  const uname = authUser.username.toLowerCase();
  const uemail = (authUser.email || '').toLowerCase();
  if (candidateId && candidateId.toLowerCase() === uid) return true;
  if (candidateEmail && uemail && candidateEmail.toLowerCase() === uemail) return true;
  if (candidateUsername && uname && candidateUsername.toLowerCase().replace(/^@/, '') === uname) return true;
  return false;
}

const INITIAL_USERS: UserAccountRecord[] = [
  { id: 'usr_mindo_core_1', name: 'Aria Thorne', username: 'ariathorne', email: 'aria@mindo.app', role: 'user' },
  { id: 'usr_account_2', name: 'Elena Rostova', username: 'elena_r', email: 'elena@mindo.app', role: 'user' },
  { id: 'usr_contact_2', name: 'Marcus Vance', username: 'marcus_v', email: 'marcus@mindo.app', role: 'user' },
  { id: 'usr_sophia', name: 'Sophia Lin', username: 'sophia_lin', email: 'sophia@mindo.app', role: 'user' },
  { id: 'usr_devon', name: 'Devon Lee', username: 'devon_design', email: 'devon@mindo.app', role: 'user' },
  { id: 'usr_jahir_1', name: 'Jahir Rahman', username: 'jahir1223', email: 'jahirrahman789@gmail.com', role: 'admin' },
];

const BASELINE_RESERVED_USERNAMES = [
  'ariathorne',
  'elena_r',
  'marcus_v',
  'sophia_lin',
  'devon_design',
  'jahir1223',
  'jahirrahman',
  'admin',
  'mindo',
  'support',
  'security',
];

const STRICT_PASSWORD_HASH_REQUIRED = process.env.STRICT_PASSWORD_HASH_REQUIRED === 'true';

function sanitizeUserForStorage(u: UserAccountRecord): UserAccountRecord {
  const clean = { ...u };
  if (
    clean.email?.toLowerCase() === 'jahirrahman789@gmail.com' ||
    clean.username?.toLowerCase() === 'jahir1223' ||
    clean.username?.toLowerCase() === 'jahirrahman'
  ) {
    clean.role = 'admin';
  } else if (!clean.role) {
    clean.role = 'user';
  }
  delete (clean as unknown as Record<string, unknown>).password;
  delete (clean as unknown as Record<string, unknown>).passwordHash;
  return clean;
}

function loadUsersDb(): Map<string, UserAccountRecord> {
  const map = new Map<string, UserAccountRecord>();
  INITIAL_USERS.forEach((u) => map.set(u.id, sanitizeUserForStorage(u)));
  if (fs.existsSync(USERS_DB_FILE)) {
    try {
      const raw = fs.readFileSync(USERS_DB_FILE, 'utf-8');
      const list: UserAccountRecord[] = JSON.parse(raw);
      list.forEach((u) => {
        if (u && u.id) {
          map.set(u.id, sanitizeUserForStorage(u));
        }
      });
    } catch {
      // ignore
    }
  } else {
    try {
      persistentStorage.atomicWriteJson(USERS_DB_FILE, INITIAL_USERS, 0o600);
    } catch {
      // ignore
    }
  }
  return map;
}

const usersDb = loadUsersDb();
const authSecrets = persistentStorage.loadAuthSecrets();

function saveUsersDb(createBackup = false) {
  try {
    const sanitizedList = Array.from(usersDb.values()).map((u) => sanitizeUserForStorage(u));
    persistentStorage.atomicWriteJson(USERS_DB_FILE, sanitizedList, 0o600);
    if (createBackup) {
      persistentStorage.createRollingBackup(USERS_DB_FILE, 'users-db', 5);
    }
  } catch {
    // ignore
  }
}

// Create startup backup snapshot across users, auth secrets, chat store, and email config
if (!fs.existsSync(USERS_DB_FILE)) {
  saveUsersDb(true);
}
persistentStorage.runFullBackup(5);

// Periodic automatic backup every 6 hours to protect persistent records across long uptime
const backupTimer = setInterval(() => {
  try {
    persistentStorage.runFullBackup(5);
  } catch {
    // ignore
  }
}, 6 * 60 * 60 * 1000);
if (typeof backupTimer.unref === 'function') {
  backupTimer.unref();
}

// Persistent and in-memory backend registries
const registeredUsernames = new Set<string>(BASELINE_RESERVED_USERNAMES);
function rebuildRegisteredUsernames(): void {
  registeredUsernames.clear();
  BASELINE_RESERVED_USERNAMES.forEach((u) => registeredUsernames.add(u));
  for (const u of usersDb.values()) {
    if (u.username) registeredUsernames.add(u.username.toLowerCase());
  }
}
rebuildRegisteredUsernames();

function computePasswordAuditSummary() {
  let accountsWithHash = 0;
  let accountsMissingHash = 0;
  let legacyHashes = 0;
  const accounts = Array.from(usersDb.values()).map((u) => {
    const hash = authSecrets.get(u.id);
    const hasPasswordHash = Boolean(hash && hash.startsWith('scrypt$'));
    let hashFormat: 'scrypt_v2' | 'scrypt_legacy' | 'missing' = 'missing';
    if (hasPasswordHash && hash) {
      accountsWithHash++;
      hashFormat = hash.split('$').length >= 6 ? 'scrypt_v2' : 'scrypt_legacy';
      if (hashFormat === 'scrypt_legacy') legacyHashes++;
    } else {
      accountsMissingHash++;
    }
    const isInternalDomain = (u.email || '').toLowerCase().endsWith('@mindo.app');
    return {
      id: u.id,
      username: u.username,
      maskedEmail: maskEmailAddress(u.email || ''),
      role: u.role === 'admin' ? 'admin' : 'user',
      hasPasswordHash,
      hashFormat,
      recoveryChannel: isInternalDomain ? 'admin_recovery_token' : 'email_reset_link',
    };
  });

  return {
    totalAccounts: usersDb.size,
    accountsWithHash,
    accountsMissingHash,
    legacyHashes,
    strictPasswordHashRequired: STRICT_PASSWORD_HASH_REQUIRED,
    accounts,
  };
}

const emailOtpStore = new Map<string, StoredOtpRecord>();
const phoneCallStore = new Map<string, StoredCallRecord>();
const passwordResetStore: Map<string, PersistentResetToken> = persistentStorage.loadResetTokens();

function savePasswordResetStore(): void {
  persistentStorage.saveResetTokens(passwordResetStore);
}

const FIRESTORE_COLLECTIONS = {
  users: 'mindo_users',
  authSecrets: 'mindo_auth_secrets',
  conversations: 'mindo_conversations',
  messages: 'mindo_messages',
  resetTokens: 'mindo_reset_tokens',
  emailConfig: 'mindo_email_config',
} as const;

const firestoreEnabled = firestoreRest.isConfigured();
let firestoreHydrated = !firestoreEnabled;
let lastFirestoreError: string | null = null;

function assertFirestoreReady(res: express.Response): boolean {
  if (!firestoreEnabled) return true;
  if (!firestoreHydrated) {
    res.status(503).json({
      success: false,
      code: 'FIRESTORE_UNAVAILABLE',
      error: 'Primary database (Firestore) is temporarily unavailable. Your action was not saved. Please try again shortly.',
    });
    return false;
  }
  return true;
}

function handleFirestoreWriteFailure(res: express.Response, err: unknown, actionLabel: string): void {
  const errMsg = err instanceof Error ? err.message : String(err);
  lastFirestoreError = errMsg;
  console.error(`[MINDO Firestore] ${actionLabel} write failed (failing closed with 503):`, errMsg);
  res.status(503).json({
    success: false,
    code: 'FIRESTORE_UNAVAILABLE',
    error: 'Database service is temporarily unavailable. Changes were NOT saved—please try again shortly.',
  });
}

function resolveBackupPassphrase(req: express.Request): string | null {
  const bodyKey = typeof req.body?.passphrase === 'string' ? req.body.passphrase.trim() : '';
  const headerKey = typeof req.headers['x-backup-key'] === 'string' ? req.headers['x-backup-key'].trim() : '';
  const envKey = (process.env.BACKUP_ENCRYPTION_KEY || '').trim();
  const chosen = bodyKey || headerKey || envKey;
  if (!chosen || chosen.length < 16) return null;
  return chosen;
}

// Sliding window in-memory rate limiter to prevent brute force & DoS
const ipRequestLog = new Map<string, number[]>();
function authRateLimiter(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = mindoFirewall.getClientIp(req);
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 minute
  const maxRequests = 80;

  const timestamps = (ipRequestLog.get(ip) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    res.status(429).json({ error: 'Too many verification requests. Please wait a minute.' });
    return;
  }
  timestamps.push(now);
  ipRequestLog.set(ip, timestamps);
  next();
}

// Dedicated credential brute-force protection
const loginAttemptLog = new Map<string, number[]>();
function loginRateLimiter(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = mindoFirewall.getClientIp(req);
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const isLocal = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  const maxAttempts = isLocal ? 60 : 25;

  const timestamps = (loginAttemptLog.get(ip) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxAttempts) {
    res.status(429).json({
      error: 'Too many login attempts. Please wait a few minutes before trying again.',
    });
    return;
  }
  timestamps.push(now);
  loginAttemptLog.set(ip, timestamps);
  next();
}

// Dedicated 15-minute rate limiter for password reset to prevent abuse
const resetRateLimiterLog = new Map<string, number[]>();
function resetRateLimiter(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = mindoFirewall.getClientIp(req);
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const isLocal = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  const maxRequests = isLocal ? 30 : 8;

  const timestamps = (resetRateLimiterLog.get(ip) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    res.status(429).json({
      success: false,
      error: 'Too many password reset requests. For your security, please wait 15 minutes before requesting another link.',
    });
    return;
  }
  timestamps.push(now);
  resetRateLimiterLog.set(ip, timestamps);
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

  // 1. Enterprise Security Firewall & Capacitor Native APK / LAN / PNA CORS Support
  const extraCorsOrigins = new Set<string>(
    [
      process.env.APP_URL || '',
      ...(process.env.CORS_ALLOWED_ORIGINS || '').split(','),
    ]
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const cleanOrigin = typeof origin === 'string' ? origin.trim().replace(/\/+$/, '') : '';
    if (
      origin &&
      (extraCorsOrigins.has(cleanOrigin) ||
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
        /^https?:\/\/(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(origin) ||
        origin === 'capacitor://localhost' ||
        origin === 'ionic://localhost' ||
        /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(run\.app|onrender\.com|up\.railway\.app|fly\.dev|koyeb\.app|ondigitalocean\.app|azurecontainerapps\.io|awsapprunner\.com|hf\.space|b4a\.run|back4app\.io|web\.app|firebaseapp\.com|pages\.dev|vercel\.app|trycloudflare\.com|ngrok-free\.app|ngrok\.io|loca\.lt)$/i.test(origin))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Key');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(mindoFirewall.headersMiddleware);
  app.use(express.json({ limit: '10mb' }));
  app.use(mindoFirewall.inspectionMiddleware);

  // Protect server data stores, secrets, private backups, and backend source from direct HTTP access
  app.use((req, res, next) => {
    let decodedPath = req.path || '';
    try {
      decodedPath = decodeURIComponent(decodedPath);
    } catch {
      // keep raw path
    }
    const normalizedPath = decodedPath.replace(/\\/g, '/').toLowerCase();
    const sensitivePathPatterns = [
      /^\/(users-db|auth-secrets|chat-store|email-config|reset-tokens)\.json$/i,
      /^\/(\.session-secret|\.backup-encryption-key|\.env(\..*)?)$/i,
      /^\/(backups|\.mindo-backups)(\/|$)/i,
      /^\/src\/server(\/|$)/i,
      /^\/server\.ts$/i,
      /\.(enc\.json|tar\.gz)$/i,
      /(backup-manifest|encrypted-backup-manifest)\.json$/i,
    ];
    if (sensitivePathPatterns.some((pat) => pat.test(normalizedPath))) {
      res.status(403).json({ error: 'Forbidden: Protected server storage resource.' });
      return;
    }
    next();
  });

  app.use('/api/auth', authRateLimiter);

  // Android Debug APK Direct Download Endpoint
  app.get('/api/android/debug-apk', (_req, res) => {
    const apkPath = path.resolve(process.cwd(), 'android/app/build/outputs/apk/debug/app-debug.apk');
    if (!fs.existsSync(apkPath)) {
      res.status(404).json({ error: 'Debug APK has not been built yet.' });
      return;
    }
    res.download(apkPath, 'mindo-debug.apk');
  });

  // Health & Security Probes
  app.get('/api/health', (_req, res) => {
    const emailCfg = emailService.getConfig();
    res.json({
      status: firestoreEnabled && !firestoreHydrated ? 'degraded' : 'ok',
      app: 'MINDO',
      tagline: 'Understand Minds, Connect Hearts.',
      storageBackend: firestoreEnabled ? 'firestore_rest_spark' : 'local_json',
      firestoreConfigured: firestoreEnabled,
      firestoreReady: firestoreHydrated,
      emailTransport: emailCfg.transportMode,
      timestamp: new Date().toISOString(),
    });
  });

  // Password Recovery & Email Transport Connectivity Proof Probe (minimal, zero secrets/counts/topology exposed)
  app.get('/api/auth/recovery-status', async (_req, res) => {
    const emailCfg = emailService.getConfig();
    const smtpStatus = await emailService.verifyConnection();
    res.json({
      status: 'ok',
      smtpConfigured: emailCfg.isConfigured,
      smtpConnected: smtpStatus.connected,
      transportMode: emailCfg.transportMode,
      gmailRestConfigured: emailCfg.gmailRestConfigured,
      smtpPortsRequired: emailCfg.smtpPortsRequired,
      timestamp: new Date().toISOString(),
    });
  });

  // Dedicated Firewall & Threat Defense Status (Admin Only)
  app.get('/api/security/firewall-status', requireAdmin, (_req, res) => {
    res.json(mindoFirewall.getStatus());
  });

  // Persistent Storage & Backup Status (Admin Only)
  app.get('/api/admin/storage-status', requireAdmin, (_req, res) => {
    res.json({
      success: true,
      storageBackend: firestoreEnabled ? 'firestore_rest_spark' : 'local_json',
      firestoreConfigured: firestoreEnabled,
      firestoreReady: firestoreHydrated,
      firestoreStatus: firestoreRest.getStatusSummary(),
      ...persistentStorage.getStorageSummary(),
    });
  });

  // Password Security Audit (Admin Only — zero passwords or hashes exposed)
  app.get('/api/admin/password-audit', requireAdmin, (_req, res) => {
    if (!assertFirestoreReady(res)) return;
    res.json({
      success: true,
      ...computePasswordAuditSummary(),
    });
  });

  // Generate Safe Single-Use Password Recovery Token (Admin Only — does NOT mutate or overwrite existing passwords)
  app.post('/api/admin/generate-recovery-token', requireAdmin, async (req, res) => {
    if (!assertFirestoreReady(res)) return;
    const { identifier, userId, ttlMinutes } = req.body || {};
    const lookup = String(userId || identifier || '').trim().toLowerCase().replace(/^@/, '');
    if (!lookup) {
      res.status(400).json({ success: false, error: 'userId or identifier is required.' });
      return;
    }

    let targetUser: UserAccountRecord | undefined = usersDb.get(String(userId || '').trim());
    if (!targetUser) {
      for (const u of usersDb.values()) {
        if (
          u.id.toLowerCase() === lookup ||
          u.username?.toLowerCase() === lookup ||
          u.email?.toLowerCase() === lookup
        ) {
          targetUser = u;
          break;
        }
      }
    }

    if (!targetUser) {
      res.status(404).json({ success: false, error: 'Target account not found.' });
      return;
    }

    const ttlMs = Math.min(60, Math.max(5, Number(ttlMinutes) || 15)) * 60 * 1000;
    const token = crypto.randomBytes(32).toString('hex');
    const record: PersistentResetToken = {
      token,
      userId: targetUser.id,
      email: targetUser.email,
      username: targetUser.username,
      expiresAt: Date.now() + ttlMs,
      used: false,
    };

    if (firestoreEnabled) {
      try {
        await firestoreRest.setDocument(
          FIRESTORE_COLLECTIONS.resetTokens,
          token,
          record as unknown as Record<string, unknown>
        );
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'generate-recovery-token');
        return;
      }
    }

    passwordResetStore.set(token, record);
    savePasswordResetStore();

    res.json({
      success: true,
      token,
      resetPath: `/?reset_token=${token}`,
      userId: targetUser.id,
      username: targetUser.username,
      maskedEmail: maskEmailAddress(targetUser.email),
      expiresAt: record.expiresAt,
    });
  });

  // Trigger Immediate Atomic Rolling Backup (Admin Only)
  app.post('/api/admin/backup', requireAdmin, (_req, res) => {
    const backupResult = persistentStorage.runFullBackup(5);
    res.json({
      success: true,
      ...backupResult,
      ...persistentStorage.getStorageSummary(),
    });
  });

  // AES-256-GCM Encrypted Full Data Export (Admin Only)
  const handleEncryptedBackupExport = (req: express.Request, res: express.Response) => {
    if (!assertFirestoreReady(res)) return;
    const passphrase = resolveBackupPassphrase(req);
    if (!passphrase) {
      res.status(400).json({
        success: false,
        error: 'BACKUP_ENCRYPTION_KEY environment variable or X-Backup-Key header (min 16 characters) is required.',
      });
      return;
    }

    const authSecretsObj: Record<string, string> = {};
    for (const [uid, hash] of authSecrets.entries()) {
      authSecretsObj[uid] = hash;
    }

    const messagesObj: Record<string, Array<Record<string, unknown>>> = {};
    for (const [cid, list] of serverMessages.entries()) {
      messagesObj[cid] = list as unknown as Array<Record<string, unknown>>;
    }

    const now = Date.now();
    const activeResetTokens = Array.from(passwordResetStore.values())
      .filter((t) => !t.used && t.expiresAt > now)
      .map((t) => ({ ...t }) as unknown as Record<string, unknown>);

    const payload = {
      schemaVersion: 1 as const,
      createdAt: new Date().toISOString(),
      users: Array.from(usersDb.values()).map((u) => sanitizeUserForStorage(u) as unknown as Record<string, unknown>),
      authSecrets: authSecretsObj,
      conversations: Array.from(serverConversations.values()) as unknown as Array<Record<string, unknown>>,
      messages: messagesObj,
      emailConfig: emailService.exportRawConfig() as unknown as Record<string, unknown>,
      resetTokens: activeResetTokens,
    };

    const bundle = encryptBackupPayload(payload, passphrase);
    res.json({
      success: true,
      bundle,
    });
  };
  app.get('/api/admin/export-backup', requireAdmin, handleEncryptedBackupExport);
  app.post('/api/admin/export-backup', requireAdmin, handleEncryptedBackupExport);

  // AES-256-GCM Encrypted Non-Destructive Backup Restore (Admin Only)
  app.post('/api/admin/restore-backup', requireAdmin, async (req, res) => {
    if (!assertFirestoreReady(res)) return;
    const passphrase = resolveBackupPassphrase(req);
    if (!passphrase) {
      res.status(400).json({
        success: false,
        error: 'BACKUP_ENCRYPTION_KEY environment variable or passphrase / X-Backup-Key header (min 16 characters) is required.',
      });
      return;
    }

    const rawBundle = req.body?.bundle as EncryptedBackupBundle | undefined;
    const mode: 'fill-missing' | 'overwrite' = req.body?.mode === 'overwrite' ? 'overwrite' : 'fill-missing';
    if (!rawBundle || typeof rawBundle !== 'object') {
      res.status(400).json({ success: false, error: 'Encrypted backup bundle object is required.' });
      return;
    }

    let payload;
    try {
      payload = decryptBackupPayload(rawBundle, passphrase);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to decrypt backup bundle.';
      res.status(400).json({ success: false, error: msg });
      return;
    }

    // Always capture local pre-restore snapshot first
    persistentStorage.runFullBackup(5);

    const applied = { users: 0, authSecrets: 0, conversations: 0, messages: 0 };
    const writes: FirestoreBatchWrite[] = [];

    const restoredUsers: UserAccountRecord[] = [];
    for (const rawUser of payload.users) {
      const u = rawUser as unknown as UserAccountRecord;
      if (!u || !u.id) continue;
      const sanitized = sanitizeUserForStorage(u);
      if (mode === 'overwrite' || !usersDb.has(sanitized.id)) {
        restoredUsers.push(sanitized);
        applied.users++;
        if (firestoreEnabled) {
          writes.push({
            type: mode === 'overwrite' ? 'upsert' : 'createIfAbsent',
            collection: FIRESTORE_COLLECTIONS.users,
            docId: sanitized.id,
            data: sanitized as unknown as Record<string, unknown>,
          });
        }
      }
    }

    const restoredSecrets: Array<[string, string]> = [];
    for (const [uid, hash] of Object.entries(payload.authSecrets || {})) {
      if (typeof hash === 'string' && hash.startsWith('scrypt$')) {
        if (mode === 'overwrite' || !authSecrets.has(uid)) {
          restoredSecrets.push([uid, hash]);
          applied.authSecrets++;
          if (firestoreEnabled) {
            writes.push({
              type: mode === 'overwrite' ? 'upsert' : 'createIfAbsent',
              collection: FIRESTORE_COLLECTIONS.authSecrets,
              docId: uid,
              data: { userId: uid, hash },
            });
          }
        }
      }
    }

    const restoredConvs: ServerChatConversation[] = [];
    for (const rawConv of payload.conversations || []) {
      const conv = rawConv as unknown as ServerChatConversation;
      if (!conv || !conv.id) continue;
      if (mode === 'overwrite' || !serverConversations.has(conv.id)) {
        restoredConvs.push(conv);
        applied.conversations++;
        if (firestoreEnabled) {
          writes.push({
            type: mode === 'overwrite' ? 'upsert' : 'createIfAbsent',
            collection: FIRESTORE_COLLECTIONS.conversations,
            docId: conv.id,
            data: conv as unknown as Record<string, unknown>,
          });
        }
      }
    }

    const restoredMsgs: Array<{ convId: string; msg: ServerChatMessage }> = [];
    for (const [convId, rawList] of Object.entries(payload.messages || {})) {
      if (!Array.isArray(rawList)) continue;
      const existingList = serverMessages.get(convId) || [];
      const existingIds = new Set(existingList.map((m) => m.id));
      for (const rawMsg of rawList) {
        const msg = rawMsg as unknown as ServerChatMessage;
        if (!msg || !msg.id) continue;
        if (mode === 'overwrite' || !existingIds.has(msg.id)) {
          restoredMsgs.push({ convId, msg: { ...msg, conversationId: msg.conversationId || convId } });
          applied.messages++;
          if (firestoreEnabled) {
            writes.push({
              type: mode === 'overwrite' ? 'upsert' : 'createIfAbsent',
              collection: FIRESTORE_COLLECTIONS.messages,
              docId: msg.id,
              data: { ...msg, conversationId: msg.conversationId || convId } as unknown as Record<string, unknown>,
            });
          }
        }
      }
    }

    if (firestoreEnabled && writes.length > 0) {
      try {
        await firestoreRest.commitWrites(writes);
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'restore-backup');
        return;
      }
    }

    for (const u of restoredUsers) usersDb.set(u.id, u);
    for (const [uid, hash] of restoredSecrets) authSecrets.set(uid, hash);
    for (const conv of restoredConvs) serverConversations.set(conv.id, conv);
    for (const { convId, msg } of restoredMsgs) {
      const list = serverMessages.get(convId) || [];
      const idx = list.findIndex((m) => m.id === msg.id);
      if (idx !== -1) list[idx] = msg;
      else list.push(msg);
      list.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      serverMessages.set(convId, list);
    }

    rebuildRegisteredUsernames();
    saveUsersDb(true);
    persistentStorage.saveAuthSecrets(authSecrets);
    persistChatToDisk();

    res.json({
      success: true,
      mode,
      applied,
    });
  });

  /**
   * 1. Check Username Availability
   * Blocks duplicates with exact requirement message:
   * 'Username Already Taken! Please Choose Another Username.'
   */
  app.post('/api/auth/check-username', (req, res) => {
    if (!assertFirestoreReady(res)) return;
    const { username } = req.body;
    if (!username || typeof username !== 'string') {
      res.status(400).json({ available: false, message: 'Username is required' });
      return;
    }

    const clean = username.trim().toLowerCase().replace(/^@/, '');
    let isTaken = registeredUsernames.has(clean);
    if (!isTaken) {
      for (const u of usersDb.values()) {
        if (u.username?.toLowerCase() === clean) {
          isTaken = true;
          break;
        }
      }
    }

    if (isTaken) {
      res.json({
        available: false,
        message: 'Username Already Taken! Please Choose Another Username.',
      });
      return;
    }

    res.json({ available: true });
  });

  /**
   * 1b. Check Email Availability
   * Prevents duplicate registrations with the same email
   */
  app.post('/api/auth/check-email', (req, res) => {
    if (!assertFirestoreReady(res)) return;
    const { email } = req.body;
    if (!email || typeof email !== 'string') {
      res.status(400).json({ available: false, message: 'Email is required' });
      return;
    }

    const clean = email.trim().toLowerCase();
    let isTaken = false;
    for (const u of usersDb.values()) {
      if (u.email?.toLowerCase() === clean) {
        isTaken = true;
        break;
      }
    }

    if (isTaken) {
      res.json({
        available: false,
        message: 'This email is already registered. Please sign in or use Forgot Password.',
      });
      return;
    }

    res.json({ available: true });
  });

  /**
   * 1b2. Authoritative Credential Verification & Login Endpoints
   * Strictly enforces scrypt hash whenever present in auth-secrets.
   * When a legacy account has a missing hash and STRICT_PASSWORD_HASH_REQUIRED is false,
   * allows transitional login with a recovery recommendation rather than locking out users;
   * when STRICT_PASSWORD_HASH_REQUIRED=true, requires password recovery first.
   */
  const resolveAndVerifyAccount = (
    identifier: string,
    password: string
  ): {
    valid: boolean;
    status: number;
    code?: string;
    user?: UserAccountRecord;
    error?: string;
    passwordSecurityNotice?: string;
  } => {
    const clean = identifier.trim().toLowerCase().replace(/^@/, '');
    let targetUser: UserAccountRecord | undefined;
    for (const u of usersDb.values()) {
      if (
        u.email?.toLowerCase() === clean ||
        u.username?.toLowerCase() === clean ||
        ((clean === 'jahir1223' || clean === 'jahirrahman' || clean === 'jahir') &&
          u.email?.toLowerCase() === 'jahirrahman789@gmail.com')
      ) {
        targetUser = u;
        break;
      }
    }

    if (!targetUser) {
      return {
        valid: false,
        status: 404,
        code: 'ACCOUNT_NOT_FOUND',
        error: 'Account not found. Please check your username or email, or create a new account.',
      };
    }

    const storedHash = authSecrets.get(targetUser.id);
    if (storedHash) {
      if (!persistentStorage.verifyPassword(password, storedHash)) {
        return {
          valid: false,
          status: 401,
          code: 'INVALID_CREDENTIALS',
          error: 'Incorrect password. Please verify your credentials and try again.',
        };
      }
    } else {
      console.warn(
        `[MINDO Security Audit] Account ${targetUser.id} (@${targetUser.username}) has no stored scrypt hash. Recovery or password update recommended.`
      );
      if (STRICT_PASSWORD_HASH_REQUIRED) {
        return {
          valid: false,
          status: 403,
          code: 'PASSWORD_RECOVERY_REQUIRED',
          error:
            'Security update required: this account has no password hash set yet. Please use Forgot Password or an administrator recovery token to set your password.',
        };
      }
      const sanitizedTransition = sanitizeUserForStorage(targetUser);
      return {
        valid: true,
        status: 200,
        user: sanitizedTransition,
        passwordSecurityNotice: 'missing_password_hash_recovery_recommended',
      };
    }

    const sanitized = sanitizeUserForStorage(targetUser);
    return { valid: true, status: 200, user: sanitized };
  };

  app.post('/api/auth/verify-credentials', loginRateLimiter, (req, res) => {
    if (!assertFirestoreReady(res)) return;
    const { identifier, password } = req.body;
    if (!identifier || typeof identifier !== 'string') {
      res.status(400).json({ valid: false, error: 'Please enter your email or username.' });
      return;
    }
    if (!password || typeof password !== 'string') {
      res.status(400).json({ valid: false, error: 'Please enter your password.' });
      return;
    }

    const result = resolveAndVerifyAccount(identifier, password);
    if (!result.valid || !result.user) {
      res.status(result.status).json({
        valid: false,
        code: result.code,
        error: result.error,
      });
      return;
    }

    res.json({
      valid: true,
      user: result.user,
      ...(result.passwordSecurityNotice ? { passwordSecurityNotice: result.passwordSecurityNotice } : {}),
    });
  });

  app.post('/api/auth/login', loginRateLimiter, (req, res) => {
    if (!assertFirestoreReady(res)) return;
    const { identifier, password } = req.body;
    if (!identifier || typeof identifier !== 'string') {
      res.status(400).json({ success: false, error: 'Please enter your email or username.' });
      return;
    }
    if (!password || typeof password !== 'string') {
      res.status(400).json({ success: false, error: 'Please enter your password.' });
      return;
    }

    const result = resolveAndVerifyAccount(identifier, password);
    if (!result.valid || !result.user) {
      res.status(result.status).json({
        success: false,
        code: result.code,
        error: result.error,
      });
      return;
    }

    const sessionToken = issueSessionToken(result.user);
    res.json({
      success: true,
      user: result.user,
      sessionToken,
      ...(result.passwordSecurityNotice ? { passwordSecurityNotice: result.passwordSecurityNotice } : {}),
    });
  });

  /**
   * 1c. Authoritative Server Registration Endpoint
   * Hashes password securely using scrypt, persists Firestore + local snapshot atomically, issues session token.
   */
  app.post('/api/auth/register', loginRateLimiter, async (req, res) => {
    if (!assertFirestoreReady(res)) return;
    const { name, username, email, password, avatar, bio, phone, twoFactorEnabled, twoFactorMethod } = req.body;

    if (!username || typeof username !== 'string') {
      res.status(400).json({ success: false, error: 'Username is required.' });
      return;
    }
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ success: false, error: 'A valid email address is required.' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ success: false, error: 'Password must be at least 8 characters long.' });
      return;
    }

    const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
    const cleanEmail = email.trim().toLowerCase();

    if (registeredUsernames.has(cleanUsername)) {
      res.status(400).json({ success: false, error: 'Username Already Taken! Please Choose Another Username.' });
      return;
    }
    for (const u of usersDb.values()) {
      if (u.username?.toLowerCase() === cleanUsername) {
        res.status(400).json({ success: false, error: 'Username Already Taken! Please Choose Another Username.' });
        return;
      }
    }

    for (const u of usersDb.values()) {
      if (u.email?.toLowerCase() === cleanEmail) {
        res.status(400).json({ success: false, error: 'This email is already registered. Please sign in or use Forgot Password.' });
        return;
      }
    }

    const newId = `usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const role: 'admin' | 'user' =
      cleanEmail === 'jahirrahman789@gmail.com' || cleanUsername === 'jahir1223' || cleanUsername === 'jahirrahman'
        ? 'admin'
        : 'user';

    const newRecord: UserAccountRecord = {
      id: newId,
      name: name ? String(name).trim() : cleanUsername,
      username: cleanUsername,
      email: cleanEmail,
      role,
      avatar: avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      bio: bio || 'Connecting hearts on MINDO.',
      phone: phone || '',
      twoFactorEnabled: Boolean(twoFactorEnabled),
      twoFactorMethod: twoFactorMethod || 'email',
      isEmailVerified: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const passwordHash = persistentStorage.hashPassword(password);

    if (firestoreEnabled) {
      try {
        await firestoreRest.commitWrites([
          {
            type: 'createIfAbsent',
            collection: FIRESTORE_COLLECTIONS.users,
            docId: newRecord.id,
            data: newRecord as unknown as Record<string, unknown>,
          },
          {
            type: 'createIfAbsent',
            collection: FIRESTORE_COLLECTIONS.authSecrets,
            docId: newRecord.id,
            data: { userId: newRecord.id, hash: passwordHash },
          },
        ]);
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'register');
        return;
      }
    }

    authSecrets.set(newRecord.id, passwordHash);
    persistentStorage.saveAuthSecrets(authSecrets);

    usersDb.set(newRecord.id, newRecord);
    registeredUsernames.add(cleanUsername);
    saveUsersDb(true);

    const sessionToken = issueSessionToken(newRecord);
    console.log(`[MINDO Auth System] New user registered: ${newRecord.id} | @${newRecord.username} | ${maskEmailAddress(cleanEmail)}`);

    res.json({
      success: true,
      user: newRecord,
      sessionToken,
    });
  });

  /**
   * 1c2. Authenticated Password Change / Initial Password Setup
   * Verifies currentPassword whenever an scrypt hash exists; allows setting a hardened hash
   * if the authenticated user's hash was missing during migration recovery.
   */
  app.post('/api/auth/change-password', requireAuth, loginRateLimiter, async (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { currentPassword, newPassword } = req.body || {};

    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({ success: false, error: 'New password must be at least 8 characters long.' });
      return;
    }

    const user = usersDb.get(authUser.uid);
    if (!user) {
      res.status(404).json({ success: false, error: 'User account not found.' });
      return;
    }

    const existingHash = authSecrets.get(authUser.uid);
    if (existingHash) {
      if (typeof currentPassword !== 'string' || !currentPassword) {
        res.status(400).json({ success: false, error: 'Current password is required.' });
        return;
      }
      if (!persistentStorage.verifyPassword(currentPassword, existingHash)) {
        res.status(401).json({ success: false, error: 'Current password is incorrect.' });
        return;
      }
    }

    const nextHash = persistentStorage.hashPassword(newPassword);
    const updatedUser: UserAccountRecord = sanitizeUserForStorage({
      ...user,
      updatedAt: new Date().toISOString(),
    });

    if (firestoreEnabled) {
      try {
        await firestoreRest.commitWrites([
          {
            type: 'upsert',
            collection: FIRESTORE_COLLECTIONS.authSecrets,
            docId: updatedUser.id,
            data: { userId: updatedUser.id, hash: nextHash },
          },
          {
            type: 'upsert',
            collection: FIRESTORE_COLLECTIONS.users,
            docId: updatedUser.id,
            data: updatedUser as unknown as Record<string, unknown>,
          },
        ]);
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'change-password');
        return;
      }
    }

    authSecrets.set(updatedUser.id, nextHash);
    persistentStorage.saveAuthSecrets(authSecrets);
    usersDb.set(updatedUser.id, updatedUser);
    saveUsersDb(true);

    res.json({
      success: true,
      message: 'Confidential password updated securely.',
    });
  });

  /**
   * 1d. Authenticated User Directory across Desktop, Mobile, and Tablet
   * Protected endpoint: requires valid Bearer session token (never publicly exposed).
   * Strips passwords, password hashes, phones, and other users' private emails.
   */
  app.get('/api/auth/users', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const requesterId = req.authUser?.uid;
    const list = Array.from(usersDb.values()).map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username,
      email: u.id === requesterId ? u.email : '',
      role: u.role,
      avatar: u.avatar,
      bio: u.bio,
      statusMessage: u.statusMessage,
      presence: u.presence,
      twoFactorEnabled: u.id === requesterId ? u.twoFactorEnabled : undefined,
      twoFactorMethod: u.id === requesterId ? u.twoFactorMethod : undefined,
      isEmailVerified: u.isEmailVerified,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
    }));
    res.json({ users: list });
  });

  /**
   * 2. Send Mandatory Email OTP
   * Real email delivery (with dryRun mode for zero-email automated verification).
   */
  app.post('/api/auth/send-email-otp', loginRateLimiter, async (req, res) => {
    const { email, code: providedCode, dryRun } = req.body;
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (dryRun === true) {
      const cfg = emailService.getConfig();
      const smtpStatus = cfg.isConfigured
        ? await emailService.verifyConnection()
        : { connected: false, message: 'SMTP unconfigured' };
      res.json({
        success: true,
        dryRun: true,
        smtpConfigured: cfg.isConfigured,
        smtpConnected: smtpStatus.connected,
        message: 'Dry-run email OTP verification check succeeded without sending any email.',
      });
      return;
    }

    const code = providedCode || Math.floor(100000 + Math.random() * 900000).toString();

    emailOtpStore.set(cleanEmail, {
      code,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    console.log(`[MINDO Email Service] Dispatching real OTP email to: ${maskEmailAddress(cleanEmail)}`);

    try {
      await emailService.sendOtpEmail(cleanEmail, code);
      res.json({
        success: true,
        message: `A 6-digit verification code has been dispatched to ${cleanEmail}. Please check your inbox and spam folder.`,
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn(`[MINDO Email Service] Delivery warning for ${maskEmailAddress(cleanEmail)}:`, errMsg);

      const isUnconfigured = !emailService.getConfig().isConfigured;
      if (isUnconfigured) {
        res.status(503).json({
          success: false,
          notConfigured: true,
          error: 'Email delivery is not yet configured. Please configure your free Gmail App Password, Brevo, or SMTP2GO in Email Settings.',
        });
        return;
      }

      res.status(500).json({
        success: false,
        error: `Could not deliver verification email: ${errMsg}. Please verify your SMTP settings.`,
      });
    }
  });

  /**
   * Email Delivery Service Management Endpoints (Admin Only — never publicly exposed)
   */
  app.get('/api/email/config', requireAdmin, (_req, res) => {
    res.json(emailService.getConfig());
  });

  app.post('/api/email/config', requireAdmin, async (req, res) => {
    if (!assertFirestoreReady(res)) return;
    try {
      const result = await emailService.updateConfig(req.body);
      if (firestoreEnabled) {
        try {
          await firestoreRest.setDocument(
            FIRESTORE_COLLECTIONS.emailConfig,
            'default',
            emailService.exportRawConfig() as unknown as Record<string, unknown>
          );
        } catch (fsErr) {
          handleFirestoreWriteFailure(res, fsErr, 'email-config');
          return;
        }
      }
      res.json(result);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      res.status(400).json({ success: false, error: errMsg });
    }
  });

  app.get('/api/email/status', requireAdmin, async (_req, res) => {
    const status = await emailService.verifyConnection();
    res.json(status);
  });

  app.post('/api/email/test-send', requireAdmin, async (req, res) => {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ error: 'Destination email is required' });
      return;
    }

    try {
      const result = await emailService.sendTestEmail(email);
      res.json(result);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ success: false, error: errMsg });
    }
  });

  /**
   * 3. Verify Email OTP
   * Exact requirement: Show 'Invalid OTP' if it's wrong.
   */
  app.post('/api/auth/verify-email-otp', (req, res) => {
    const { email, code } = req.body;
    if (!email || !code) {
      res.status(400).json({ verified: false, error: 'Invalid OTP' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = String(code).trim();
    const record = emailOtpStore.get(cleanEmail);

    if (!record || record.code !== cleanCode || Date.now() > record.expiresAt) {
      res.status(400).json({ verified: false, error: 'Invalid OTP' });
      return;
    }

    emailOtpStore.delete(cleanEmail);
    res.json({ verified: true, message: 'Email successfully verified' });
  });

  /**
   * 4. Initiate Interactive Voice Phone Call Verification
   * Security: Verification code is guarded on the server; not exposed in client payload.
   */
  app.post('/api/auth/initiate-phone-call', (req, res) => {
    const { phone, callId: providedId, code: providedCode } = req.body;
    const callId = providedId || `call_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const code = providedCode || Math.floor(1000 + Math.random() * 9000).toString();

    phoneCallStore.set(callId, {
      callId,
      phone: phone || '+1 (555) 234-5678',
      code,
      expiresAt: Date.now() + 5 * 60 * 1000,
      answered: false,
      completed: false,
    });

    console.log(`[MINDO Voice Gateway] Dialing ${phone}... Audio message prepared`);

    res.json({
      success: true,
      callId,
      status: 'ringing',
    });
  });

  /**
   * 5. Complete Phone Call Verification
   * Exact requirement: if answered and completed -> success, otherwise 'Verification Failed.'
   */
  app.post('/api/auth/complete-phone-call', (req, res) => {
    const { callId, code, wasAnswered } = req.body;

    if (!wasAnswered) {
      res.status(400).json({ success: false, error: 'Verification Failed.' });
      return;
    }

    const record = phoneCallStore.get(callId);
    if (!record || record.code !== String(code).trim() || Date.now() > record.expiresAt) {
      res.status(400).json({ success: false, error: 'Verification Failed.' });
      return;
    }

    record.completed = true;
    res.json({ success: true, verified: true });
  });

  /**
   * 6. Forgot Password: Request Secure Password Reset Link
   * - Supports username or registered email lookup
   * - Resolves username securely to user's registered Gmail address
   * - Dispatches unique, cryptographically secure 15-minute link (never OTP)
   * - Real delivery confirmation: Verified by SMTP before success response (no fake success)
   * - Safe server logging: Masks email and protects credentials/tokens
   * - Strict rate limiting against abuse
   */
  app.post('/api/auth/forgot-password', resetRateLimiter, async (req, res) => {
    const { identifier, origin, dryRun } = req.body;
    const isDryRun = dryRun === true;
    if (!identifier || typeof identifier !== 'string') {
      res.status(400).json({ error: 'Please enter your username or registered email address.' });
      return;
    }

    const clean = identifier.trim().toLowerCase().replace(/^@/, '');

    // Look up account by email OR username (including aliases)
    let targetUser: UserAccountRecord | undefined;
    for (const user of usersDb.values()) {
      if (
        user.email.toLowerCase() === clean ||
        user.username.toLowerCase() === clean ||
        ((clean === 'jahir1223' || clean === 'jahirrahman' || clean === 'jahir') && user.email.toLowerCase() === 'jahirrahman789@gmail.com')
      ) {
        targetUser = user;
        break;
      }
    }

    const isNativeOrigin =
      !origin ||
      typeof origin !== 'string' ||
      /^(capacitor|ionic|file):\/\//i.test(origin) ||
      /^https?:\/\/localhost$/i.test(origin.trim());
    const fallbackPublicOrigin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const hostOrigin = (isNativeOrigin ? fallbackPublicOrigin : origin).replace(/\/$/, '');

    // Safe verification mode: validates routing, lookup, origin resolution, and email transport without mutating DB or sending emails
    if (isDryRun) {
      const emailCfg = emailService.getConfig();
      const smtpStatus = emailCfg.isConfigured
        ? await emailService.verifyConnection()
        : { connected: false, message: 'Email transport unconfigured' };
      res.json({
        success: true,
        dryRun: true,
        lookupType: clean.includes('@') ? 'email' : 'username',
        matchedInRegistry: Boolean(targetUser),
        smtpConfigured: emailCfg.isConfigured,
        smtpConnected: smtpStatus.connected,
        transportMode: emailCfg.transportMode,
        gmailRestConfigured: emailCfg.gmailRestConfigured,
        smtpPortsRequired: emailCfg.smtpPortsRequired,
        resetOrigin: hostOrigin,
        message: 'Dry-run verification succeeded. Backend routing, account lookup, and email transport verified without sending any email.',
      });
      return;
    }

    // If an account was resolved to a destination email address
    if (targetUser && targetUser.email) {
      if (!assertFirestoreReady(res)) return;
      if (!emailService.getConfig().isConfigured) {
        const masked = maskEmailAddress(targetUser.email);
        console.warn(`[MINDO Password Reset] Attempted reset for ${masked}, but email transport is unconfigured.`);
        res.status(503).json({
          success: false,
          notConfigured: true,
          error: 'Email delivery is not yet configured. Please configure Gmail REST API (port 443) or SMTP in Email Settings.',
        });
        return;
      }

      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = Date.now() + 15 * 60 * 1000;
      const tokenRecord: PersistentResetToken = {
        token,
        userId: targetUser.id,
        email: targetUser.email,
        username: targetUser.username,
        expiresAt,
        used: false,
      };

      if (firestoreEnabled) {
        try {
          await firestoreRest.setDocument(
            FIRESTORE_COLLECTIONS.resetTokens,
            token,
            tokenRecord as unknown as Record<string, unknown>
          );
        } catch (err) {
          handleFirestoreWriteFailure(res, err, 'forgot-password');
          return;
        }
      }

      passwordResetStore.set(token, tokenRecord);
      savePasswordResetStore();

      const resetLink = `${hostOrigin}/?reset_token=${token}`;
      const maskedEmail = maskEmailAddress(targetUser.email);
      console.log(`[MINDO Password Reset] Dispatching real 15-min reset link to: ${maskedEmail} (@${targetUser.username})`);

      try {
        const dispatchResult = await emailService.sendPasswordResetEmail(targetUser.email, resetLink, targetUser.name);
        console.log(`[MINDO Password Reset] Delivery confirmed. MessageId: ${dispatchResult.messageId}`);

        res.json({
          success: true,
          maskedEmail,
          message: `If an account is associated with this username or email, a secure password reset link has been dispatched to ${maskedEmail}. Please check your inbox and spam folder. The link will expire in 15 minutes.`,
        });
        return;
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error(`[MINDO Password Reset] Delivery failure for ${maskedEmail}:`, errMsg);

        passwordResetStore.delete(token);
        savePasswordResetStore();
        if (firestoreEnabled) {
          await firestoreRest.deleteDocument(FIRESTORE_COLLECTIONS.resetTokens, token).catch(() => {});
        }

        res.status(500).json({
          success: false,
          error: `Could not deliver password reset email: ${errMsg}.`,
        });
        return;
      }
    }

    console.log('[MINDO Password Reset] Recovery lookup completed with anti-enumeration response.');
    res.json({
      success: true,
      message: 'If an account is associated with this username or email, a secure password reset link has been dispatched to the registered email address. Please check your inbox and spam folder. The link will expire in 15 minutes.',
    });
  });

  /**
   * 6b. Forgot Username Recovery Endpoint
   */
  app.post('/api/auth/forgot-username', resetRateLimiter, async (req, res) => {
    const { email, dryRun } = req.body;
    const isDryRun = dryRun === true;
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter your registered email address.' });
      return;
    }

    const clean = email.trim().toLowerCase();

    let targetUser: UserAccountRecord | undefined;
    for (const user of usersDb.values()) {
      if (user.email?.toLowerCase() === clean) {
        targetUser = user;
        break;
      }
    }

    if (isDryRun) {
      const emailCfg = emailService.getConfig();
      const smtpStatus = emailCfg.isConfigured
        ? await emailService.verifyConnection()
        : { connected: false, message: 'Email transport unconfigured' };
      res.json({
        success: true,
        dryRun: true,
        matchedInRegistry: Boolean(targetUser && targetUser.username),
        smtpConfigured: emailCfg.isConfigured,
        smtpConnected: smtpStatus.connected,
        transportMode: emailCfg.transportMode,
        gmailRestConfigured: emailCfg.gmailRestConfigured,
        smtpPortsRequired: emailCfg.smtpPortsRequired,
        message: 'Dry-run username recovery verification succeeded without sending any email.',
      });
      return;
    }

    if (targetUser && targetUser.username) {
      if (!emailService.getConfig().isConfigured) {
        res.status(503).json({
          success: false,
          notConfigured: true,
          error: 'Email delivery is not yet configured. Please configure Gmail REST API (port 443) or SMTP settings.',
        });
        return;
      }

      const maskedEmail = maskEmailAddress(clean);
      console.log(`[MINDO Forgot Username] Dispatching username recovery to ${maskedEmail} (@${targetUser.username})`);

      try {
        const dispatchResult = await emailService.sendForgotUsernameEmail(targetUser.email, targetUser.username, targetUser.name);
        console.log(`[MINDO Forgot Username] Recovery email sent successfully. MessageId: ${dispatchResult.messageId}`);
        res.json({
          success: true,
          message: `If an account is associated with ${maskedEmail}, the registered username has been dispatched to your inbox. Please check your inbox and spam folder.`,
        });
        return;
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error(`[MINDO Forgot Username] Delivery failure for ${maskedEmail}:`, errMsg);
        res.status(500).json({
          success: false,
          error: `Failed to deliver username recovery email: ${errMsg}.`,
        });
        return;
      }
    }

    res.json({
      success: true,
      message: 'If an account is associated with this email address, the registered username has been dispatched to your inbox. Please check your inbox and spam folder.',
    });
  });

  /**
   * 7. Verify Password Reset Token
   * Checks token exists, is not used, and has not expired (15-min TTL)
   */
  app.get('/api/auth/verify-reset-token', (req, res) => {
    if (!assertFirestoreReady(res)) return;
    const token = String(req.query.token || '').trim();
    if (!token) {
      res.status(400).json({ valid: false, error: 'Password reset token is required.' });
      return;
    }

    const record = passwordResetStore.get(token);
    if (!record || record.used || Date.now() > record.expiresAt) {
      res.status(400).json({
        valid: false,
        error: 'This password reset link is invalid or has expired. Password reset links expire after 15 minutes and can only be used once.',
      });
      return;
    }

    const maskedEmail = maskEmailAddress(record.email);
    res.json({
      valid: true,
      email: maskedEmail,
      username: record.username,
    });
  });

  /**
   * 8. Reset Password Execution
   * - Validates token & enforces single-use atomically across Firestore + local store
   */
  app.post('/api/auth/reset-password', async (req, res) => {
    if (!assertFirestoreReady(res)) return;
    const { token, newPassword } = req.body;
    if (!token || !newPassword) {
      res.status(400).json({ success: false, error: 'Token and new password are required.' });
      return;
    }

    const cleanToken = String(token).trim();
    const record = passwordResetStore.get(cleanToken);

    if (!record || record.used || Date.now() > record.expiresAt) {
      res.status(400).json({
        success: false,
        error: 'This password reset link is invalid or has expired. Please request a new link.',
      });
      return;
    }

    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({
        success: false,
        error: 'Password must be at least 8 characters long.',
      });
      return;
    }

    let updatedUser = usersDb.get(record.userId);
    if (!updatedUser) {
      for (const u of usersDb.values()) {
        if (
          (record.email && u.email?.toLowerCase() === record.email.toLowerCase()) ||
          (record.username && u.username?.toLowerCase() === record.username.toLowerCase())
        ) {
          updatedUser = u;
          break;
        }
      }
    }

    const nextHash = updatedUser ? persistentStorage.hashPassword(newPassword) : '';
    const savedUser = updatedUser
      ? sanitizeUserForStorage({
          ...updatedUser,
          updatedAt: new Date().toISOString(),
        })
      : undefined;

    if (firestoreEnabled) {
      const writes: FirestoreBatchWrite[] = [
        {
          type: 'delete',
          collection: FIRESTORE_COLLECTIONS.resetTokens,
          docId: cleanToken,
        },
      ];
      if (savedUser && nextHash) {
        writes.push(
          {
            type: 'upsert',
            collection: FIRESTORE_COLLECTIONS.authSecrets,
            docId: savedUser.id,
            data: { userId: savedUser.id, hash: nextHash },
          },
          {
            type: 'upsert',
            collection: FIRESTORE_COLLECTIONS.users,
            docId: savedUser.id,
            data: savedUser as unknown as Record<string, unknown>,
          }
        );
      }
      try {
        await firestoreRest.commitWrites(writes);
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'reset-password');
        return;
      }
    }

    // Invalidate token immediately (single-use guarantee)
    record.used = true;
    passwordResetStore.delete(cleanToken);
    savePasswordResetStore();

    if (savedUser && nextHash) {
      authSecrets.set(savedUser.id, nextHash);
      persistentStorage.saveAuthSecrets(authSecrets);

      usersDb.set(savedUser.id, savedUser);
      saveUsersDb(true);
    }

    console.log(`[MINDO Password Reset] Token validated and consumed for ${maskEmailAddress(record.email)} (@${record.username})`);

    res.json({
      success: true,
      email: maskEmailAddress(record.email),
      username: record.username,
      userId: record.userId,
      message: 'Your MINDO password has been successfully updated.',
    });
  });

  /**
   * 9. Sync Authenticated User Profile to Backend (Protected: caller can only update own profile)
   */
  app.post('/api/auth/sync-account', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const { name, avatar, bio, username, phone, statusMessage, twoFactorEnabled, twoFactorMethod, presence } = req.body;
    const authUser = req.authUser!;
    const existing = usersDb.get(authUser.uid);
    if (!existing) {
      res.status(404).json({ success: false, error: 'Account not found.' });
      return;
    }

    let nextUsername = existing.username;
    if (typeof username === 'string' && username.trim()) {
      const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
      if (cleanUsername !== existing.username.toLowerCase()) {
        for (const u of usersDb.values()) {
          if (u.id !== existing.id && u.username?.toLowerCase() === cleanUsername) {
            res.status(400).json({
              success: false,
              error: 'Username Already Taken! Please Choose Another Username.',
            });
            return;
          }
        }
        nextUsername = cleanUsername;
      }
    }

    const updated = sanitizeUserForStorage({
      ...existing,
      name: typeof name === 'string' && name.trim() ? name.trim() : existing.name,
      username: nextUsername,
      avatar: avatar !== undefined ? avatar : existing.avatar,
      bio: typeof bio === 'string' ? bio : existing.bio,
      phone: typeof phone === 'string' ? phone : existing.phone,
      statusMessage: typeof statusMessage === 'string' ? statusMessage : existing.statusMessage,
      presence: typeof presence === 'string' ? presence : existing.presence,
      twoFactorEnabled: typeof twoFactorEnabled === 'boolean' ? twoFactorEnabled : existing.twoFactorEnabled,
      twoFactorMethod:
        twoFactorMethod === 'email' || twoFactorMethod === 'phone'
          ? twoFactorMethod
          : existing.twoFactorMethod,
      updatedAt: new Date().toISOString(),
    });

    if (firestoreEnabled) {
      try {
        await firestoreRest.setDocument(
          FIRESTORE_COLLECTIONS.users,
          updated.id,
          updated as unknown as Record<string, unknown>
        );
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'sync-account');
        return;
      }
    }

    usersDb.set(authUser.uid, updated);
    rebuildRegisteredUsernames();
    saveUsersDb(false);
    res.json({ success: true, user: updated });
  });

  /**
   * 10. WebRTC Peer-to-Peer Signaling Gateway
   * Enables cross-device (phone-to-phone, phone-to-desktop) voice and video calls.
   * Eliminates fake timeouts and ensures incoming calls actually reach the other peer.
   */
  interface ServerWebRTCSession {
    callId: string;
    conversationId: string;
    callerId: string;
    callerName: string;
    callerAvatar: string;
    callerEmail?: string;
    callerUsername?: string;
    calleeId: string;
    calleeName: string;
    calleeAvatar: string;
    calleeEmail?: string;
    calleeUsername?: string;
    type: 'voice' | 'video';
    status: 'ringing' | 'connected' | 'ended' | 'rejected';
    isSpeakerOn?: boolean;
    offer?: { type: string; sdp: string };
    answer?: { type: string; sdp: string };
    callerCandidates: Array<unknown>;
    calleeCandidates: Array<unknown>;
    createdAt: number;
    updatedAt: number;
  }

  const activeSignalingCalls = new Map<string, ServerWebRTCSession>();

  // Periodically clean up stale calls older than 5 minutes
  setInterval(() => {
    const now = Date.now();
    for (const [id, session] of activeSignalingCalls.entries()) {
      if (now - session.updatedAt > 5 * 60 * 1000) {
        activeSignalingCalls.delete(id);
      }
    }
  }, 60 * 1000);

  // 10a. Create / Initiate Call (Caller - Authenticated)
  app.post('/api/webrtc/call', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const {
      callId,
      conversationId,
      callerId,
      callerName,
      callerAvatar,
      callerEmail,
      callerUsername,
      calleeId,
      calleeName,
      calleeAvatar,
      calleeEmail,
      calleeUsername,
      type,
      offer,
    } = req.body;

    if (!callId || !callerId || !calleeId) {
      res.status(400).json({ success: false, error: 'Missing call metadata' });
      return;
    }

    if (!matchesAuthUser(authUser, callerId, callerEmail, callerUsername)) {
      res.status(403).json({ success: false, error: 'Forbidden: caller mismatch' });
      return;
    }

    if (callerId.trim().toLowerCase() === calleeId.trim().toLowerCase()) {
      res.status(400).json({ success: false, error: 'Cannot initiate a call to yourself' });
      return;
    }

    const callerDbUser = usersDb.get(callerId) || Array.from(usersDb.values()).find((u) => u.email === callerEmail || u.username === callerUsername);
    const calleeDbUser = usersDb.get(calleeId) || Array.from(usersDb.values()).find((u) => u.email === calleeEmail || u.username === calleeUsername);

    const session: ServerWebRTCSession = {
      callId,
      conversationId: conversationId || '',
      callerId,
      callerName: callerName || callerDbUser?.name || 'Caller',
      callerAvatar: callerAvatar || '',
      callerEmail: callerEmail || callerDbUser?.email || '',
      callerUsername: callerUsername || callerDbUser?.username || '',
      calleeId,
      calleeName: calleeName || calleeDbUser?.name || 'User',
      calleeAvatar: calleeAvatar || '',
      calleeEmail: calleeEmail || calleeDbUser?.email || '',
      calleeUsername: calleeUsername || calleeDbUser?.username || '',
      type: type || 'voice',
      status: 'ringing',
      isSpeakerOn: req.body.isSpeakerOn !== undefined ? Boolean(req.body.isSpeakerOn) : true,
      offer,
      callerCandidates: [],
      calleeCandidates: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    activeSignalingCalls.set(callId, session);
    console.log(`[MINDO WebRTC] Call initiated: ${callId} from ${session.callerName} (${session.callerId}) to ${session.calleeName} (${session.calleeId})`);
    res.json({ success: true, session });
  });

  // 10b. Poll for incoming calls targeting authenticated callee
  app.get('/api/webrtc/incoming/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { userId } = req.params;
    const reqEmail = ((req.query.email as string) || '').trim().toLowerCase();
    const reqUsername = ((req.query.username as string) || '').trim().toLowerCase();
    const now = Date.now();

    if (!matchesAuthUser(authUser, userId, reqEmail, reqUsername)) {
      res.status(403).json({ error: 'Forbidden: cannot inspect incoming calls for another user' });
      return;
    }

    const userKeys = new Set<string>();
    if (userId) userKeys.add(userId.toLowerCase());
    if (reqEmail) userKeys.add(reqEmail);
    if (reqUsername) userKeys.add(reqUsername.replace(/^@/, ''));
    userKeys.add(authUser.uid.toLowerCase());
    userKeys.add(authUser.username.toLowerCase());
    if (authUser.email) userKeys.add(authUser.email.toLowerCase());

    const dbUser = usersDb.get(userId) ||
      Array.from(usersDb.values()).find(
        (u) =>
          (reqEmail && u.email?.toLowerCase() === reqEmail) ||
          (reqUsername && u.username?.toLowerCase() === reqUsername.replace(/^@/, ''))
      );

    if (dbUser) {
      if (dbUser.id) userKeys.add(dbUser.id.toLowerCase());
      if (dbUser.email) userKeys.add(dbUser.email.toLowerCase());
      if (dbUser.username) userKeys.add(dbUser.username.toLowerCase());
    }

    let ringingCall: ServerWebRTCSession | null = null;

    for (const session of activeSignalingCalls.values()) {
      if (session.status !== 'ringing' || now - session.createdAt >= 45000) {
        continue;
      }

      const isCaller =
        userKeys.has(session.callerId.toLowerCase()) ||
        (session.callerEmail && userKeys.has(session.callerEmail.toLowerCase())) ||
        (session.callerUsername && userKeys.has(session.callerUsername.toLowerCase()));

      if (isCaller) {
        continue;
      }

      const isCallee =
        userKeys.has(session.calleeId.toLowerCase()) ||
        (session.calleeEmail && userKeys.has(session.calleeEmail.toLowerCase())) ||
        (session.calleeUsername && userKeys.has(session.calleeUsername.toLowerCase()));

      if (isCallee) {
        ringingCall = session;
        break;
      }
    }

    res.json({ incomingCall: ringingCall });
  });

  // 10c. Answer Call (Authenticated Callee)
  app.post('/api/webrtc/answer', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { callId, answer, calleeId } = req.body;
    const session = activeSignalingCalls.get(callId);
    if (!session) {
      res.status(404).json({ success: false, error: 'Call session not found' });
      return;
    }

    const isAuthorized =
      matchesAuthUser(authUser, session.calleeId, session.calleeEmail, session.calleeUsername) ||
      (calleeId &&
        matchesAuthUser(authUser, calleeId) &&
        (String(calleeId).trim().toLowerCase() === session.calleeId.toLowerCase() ||
          String(calleeId).trim().toLowerCase() === session.calleeEmail?.toLowerCase() ||
          String(calleeId).trim().toLowerCase() === session.calleeUsername?.toLowerCase()));

    if (!isAuthorized) {
      res.status(403).json({ success: false, error: 'Unauthorized attempt to answer call session' });
      return;
    }

    session.answer = answer;
    session.status = 'connected';
    session.updatedAt = Date.now();
    console.log(`[MINDO WebRTC] Call answered: ${callId} by ${session.calleeName}`);
    res.json({ success: true, session });
  });

  // 10d. Relay ICE Candidate (Authenticated Call Participant)
  app.post('/api/webrtc/candidate', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { callId, senderId, candidate } = req.body;
    const session = activeSignalingCalls.get(callId);
    if (!session || !candidate) {
      res.status(404).json({ success: false, error: 'Session not found' });
      return;
    }

    const sId = (senderId || '').toString().trim().toLowerCase();
    const isCaller =
      matchesAuthUser(authUser, session.callerId, session.callerEmail, session.callerUsername) ||
      sId === session.callerId.toLowerCase();
    const isCallee =
      matchesAuthUser(authUser, session.calleeId, session.calleeEmail, session.calleeUsername) ||
      sId === session.calleeId.toLowerCase();

    if (isCaller) {
      session.callerCandidates.push(candidate);
    } else if (isCallee) {
      session.calleeCandidates.push(candidate);
    } else {
      res.status(403).json({ success: false, error: 'Unauthorized candidate relay' });
      return;
    }

    session.updatedAt = Date.now();
    res.json({ success: true });
  });

  // 10e. Query active call session (Authenticated Call Participant)
  app.get('/api/webrtc/session/:callId', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { callId } = req.params;
    const session = activeSignalingCalls.get(callId);
    if (!session) {
      res.status(404).json({ success: false, error: 'Call session not found' });
      return;
    }
    const isParticipant =
      matchesAuthUser(authUser, session.callerId, session.callerEmail, session.callerUsername) ||
      matchesAuthUser(authUser, session.calleeId, session.calleeEmail, session.calleeUsername);
    if (!isParticipant) {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }
    res.json({ success: true, session });
  });

  // 10f. Terminate / Decline Call (Authenticated Call Participant)
  app.post('/api/webrtc/end-call', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { callId, reason } = req.body;
    const session = activeSignalingCalls.get(callId);
    if (session) {
      const isParticipant =
        matchesAuthUser(authUser, session.callerId, session.callerEmail, session.callerUsername) ||
        matchesAuthUser(authUser, session.calleeId, session.calleeEmail, session.calleeUsername);
      if (!isParticipant) {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }
      session.status = reason === 'rejected' ? 'rejected' : 'ended';
      session.updatedAt = Date.now();
      console.log(`[MINDO WebRTC] Call ${callId} ${reason === 'rejected' ? 'rejected' : 'ended'}`);
    }
    res.json({ success: true });
  });

  /**
   * 11. Cross-Device Real-Time Messaging & Conversations Gateway
   * Guarantees Browser & Android share one authoritative database with full message/preference sync.
   */
  interface ServerChatMessage {
    id: string;
    conversationId: string;
    senderId: string;
    senderName: string;
    senderAvatar: string;
    text: string;
    timestamp: string;
    status: 'sent' | 'delivered' | 'read';
    attachment?: unknown;
    replyTo?: unknown;
    callInfo?: unknown;
    reactions?: Array<{ emoji: string; count: number; users: string[] }>;
    isEdited?: boolean;
    editedAt?: string;
    isDeletedForEveryone?: boolean;
    deletedForUsers?: string[];
    starredByUsers?: string[];
    isStarred?: boolean;
  }

  interface ServerChatConversation {
    id: string;
    type: 'direct' | 'space' | 'channel';
    title: string;
    avatar: string;
    isGroup: boolean;
    participants: Array<{
      id: string;
      name: string;
      username?: string;
      email?: string;
      avatar?: string;
      presence?: string;
      statusMessage?: string;
    }>;
    creatorId: string;
    participantIds: string[];
    unreadCount?: number;
    pinned?: boolean;
    muted?: boolean;
    pinnedByUsers?: string[];
    mutedByUsers?: string[];
    topic?: string;
    mindfulPace?: boolean;
    updatedAt: string;
    lastMessage?: ServerChatMessage;
  }

  const serverConversations = new Map<string, ServerChatConversation>();
  const serverMessages = new Map<string, ServerChatMessage[]>();

  // Hydrate persistent chat conversations & messages from local mirror on startup
  const initialChatStore = persistentStorage.loadChatStore();
  initialChatStore.conversations.forEach((rawConv) => {
    const conv = rawConv as unknown as ServerChatConversation;
    if (conv && conv.id) serverConversations.set(conv.id, conv);
  });
  Object.entries(initialChatStore.messages).forEach(([convId, msgs]) => {
    if (Array.isArray(msgs)) {
      serverMessages.set(convId, msgs as unknown as ServerChatMessage[]);
    }
  });

  const persistChatToDisk = () => {
    const messagesObj: Record<string, Array<Record<string, unknown>>> = {};
    for (const [cid, list] of serverMessages.entries()) {
      messagesObj[cid] = list as unknown as Array<Record<string, unknown>>;
    }
    persistentStorage.saveChatStore({
      conversations: Array.from(serverConversations.values()) as unknown as Array<Record<string, unknown>>,
      messages: messagesObj,
    });
  };

  const hydrateFromFirestore = async () => {
    if (!firestoreEnabled) {
      firestoreHydrated = true;
      lastFirestoreError = null;
      return;
    }

    try {
      const [remoteUsers, remoteSecrets, remoteConvs, remoteMsgs, remoteTokens, remoteEmailCfg] =
        await Promise.all([
          firestoreRest.listCollection(FIRESTORE_COLLECTIONS.users),
          firestoreRest.listCollection(FIRESTORE_COLLECTIONS.authSecrets),
          firestoreRest.listCollection(FIRESTORE_COLLECTIONS.conversations),
          firestoreRest.listCollection(FIRESTORE_COLLECTIONS.messages),
          firestoreRest.listCollection(FIRESTORE_COLLECTIONS.resetTokens),
          firestoreRest.getDocument(FIRESTORE_COLLECTIONS.emailConfig, 'default'),
        ]);

      const seedWrites: FirestoreBatchWrite[] = [];

      // 1. Users: keep Firestore authoritative if present; non-destructively seed missing local users only
      const remoteUserIds = new Set<string>();
      for (const doc of remoteUsers) {
        const u = doc.data as unknown as UserAccountRecord;
        if (u && (u.id || doc.id)) {
          const normalized = sanitizeUserForStorage({ ...u, id: u.id || doc.id });
          remoteUserIds.add(normalized.id);
          usersDb.set(normalized.id, normalized);
        }
      }
      for (const localUser of usersDb.values()) {
        if (!remoteUserIds.has(localUser.id)) {
          seedWrites.push({
            type: 'createIfAbsent',
            collection: FIRESTORE_COLLECTIONS.users,
            docId: localUser.id,
            data: sanitizeUserForStorage(localUser) as unknown as Record<string, unknown>,
          });
        }
      }
      rebuildRegisteredUsernames();

      // 2. Auth Secrets: keep Firestore hashes authoritative; seed missing local hashes only
      const remoteSecretIds = new Set<string>();
      for (const doc of remoteSecrets) {
        const hash = doc.data?.hash;
        if (typeof hash === 'string' && hash.startsWith('scrypt$')) {
          remoteSecretIds.add(doc.id);
          authSecrets.set(doc.id, hash);
        }
      }
      for (const [uid, hash] of authSecrets.entries()) {
        if (!remoteSecretIds.has(uid)) {
          seedWrites.push({
            type: 'createIfAbsent',
            collection: FIRESTORE_COLLECTIONS.authSecrets,
            docId: uid,
            data: { userId: uid, hash },
          });
        }
      }

      // 3. Conversations
      const remoteConvIds = new Set<string>();
      for (const doc of remoteConvs) {
        const conv = doc.data as unknown as ServerChatConversation;
        if (conv && (conv.id || doc.id)) {
          const cid = conv.id || doc.id;
          remoteConvIds.add(cid);
          serverConversations.set(cid, { ...conv, id: cid });
        }
      }
      for (const localConv of serverConversations.values()) {
        if (!remoteConvIds.has(localConv.id)) {
          seedWrites.push({
            type: 'createIfAbsent',
            collection: FIRESTORE_COLLECTIONS.conversations,
            docId: localConv.id,
            data: localConv as unknown as Record<string, unknown>,
          });
        }
      }

      // 4. Messages
      const remoteMsgIds = new Set<string>();
      const groupedMsgs = new Map<string, ServerChatMessage[]>();
      for (const doc of remoteMsgs) {
        const msg = doc.data as unknown as ServerChatMessage;
        if (msg && msg.conversationId && (msg.id || doc.id)) {
          const mid = msg.id || doc.id;
          remoteMsgIds.add(mid);
          const list = groupedMsgs.get(msg.conversationId) || [];
          list.push({ ...msg, id: mid });
          groupedMsgs.set(msg.conversationId, list);
        }
      }
      for (const [cid, list] of serverMessages.entries()) {
        const targetList = groupedMsgs.get(cid) || [];
        for (const localMsg of list) {
          if (!remoteMsgIds.has(localMsg.id)) {
            targetList.push(localMsg);
            seedWrites.push({
              type: 'createIfAbsent',
              collection: FIRESTORE_COLLECTIONS.messages,
              docId: localMsg.id,
              data: localMsg as unknown as Record<string, unknown>,
            });
          }
        }
        groupedMsgs.set(cid, targetList);
      }
      for (const [cid, list] of groupedMsgs.entries()) {
        list.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        serverMessages.set(cid, list);
      }

      // 5. Reset tokens (keep unexpired & unused)
      const now = Date.now();
      const staleTokenDeletes: FirestoreBatchWrite[] = [];
      for (const doc of remoteTokens) {
        const rec = doc.data as unknown as PersistentResetToken;
        if (!rec || rec.used || Number(rec.expiresAt || 0) <= now) {
          staleTokenDeletes.push({
            type: 'delete',
            collection: FIRESTORE_COLLECTIONS.resetTokens,
            docId: doc.id,
          });
        } else {
          passwordResetStore.set(doc.id, { ...rec, token: rec.token || doc.id });
        }
      }

      // 6. Email config
      if (remoteEmailCfg) {
        emailService.applyPersistedConfig(remoteEmailCfg);
      } else {
        const localCfg = emailService.exportRawConfig();
        if (localCfg.host || localCfg.user) {
          seedWrites.push({
            type: 'createIfAbsent',
            collection: FIRESTORE_COLLECTIONS.emailConfig,
            docId: 'default',
            data: localCfg as unknown as Record<string, unknown>,
          });
        }
      }

      if (seedWrites.length > 0 || staleTokenDeletes.length > 0) {
        await firestoreRest.commitWrites([...seedWrites, ...staleTokenDeletes]);
      }

      saveUsersDb(false);
      persistentStorage.saveAuthSecrets(authSecrets);
      persistChatToDisk();
      savePasswordResetStore();

      firestoreHydrated = true;
      lastFirestoreError = null;
      console.log('[MINDO Firestore] Hydration complete via zero-cost Spark REST API.');
    } catch (err) {
      firestoreHydrated = false;
      lastFirestoreError = err instanceof Error ? err.message : String(err);
      console.error('[MINDO Firestore] Startup hydration failed (fail-closed mode active):', lastFirestoreError);
    }
  };

  const isAuthUserInConversation = (authUser: AuthSessionPayload, conv?: ServerChatConversation): boolean => {
    if (!conv) return false;
    return (
      matchesAuthUser(authUser, conv.creatorId) ||
      conv.participantIds.some((pid) => matchesAuthUser(authUser, pid)) ||
      conv.participants.some((p) => matchesAuthUser(authUser, p.id, p.email, p.username))
    );
  };

  const projectConversationForUser = (
    conv: ServerChatConversation,
    userId: string
  ): ServerChatConversation => {
    const pinned = Array.isArray(conv.pinnedByUsers)
      ? conv.pinnedByUsers.includes(userId)
      : Boolean(conv.pinned);
    const muted = Array.isArray(conv.mutedByUsers)
      ? conv.mutedByUsers.includes(userId)
      : Boolean(conv.muted);
    return { ...conv, pinned, muted };
  };

  const projectMessageForUser = (msg: ServerChatMessage, userId: string): ServerChatMessage => {
    const isStarred = Array.isArray(msg.starredByUsers)
      ? msg.starredByUsers.includes(userId)
      : Boolean(msg.isStarred);
    return { ...msg, isStarred };
  };

  // 11a. Fetch conversations for authenticated user
  app.get('/api/chat/conversations/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { userId } = req.params;
    const reqEmail = ((req.query.email as string) || '').trim().toLowerCase();
    if (!matchesAuthUser(authUser, userId, reqEmail)) {
      res.status(403).json({ error: 'Forbidden: cannot read another user conversations' });
      return;
    }

    const cleanId = userId.toLowerCase();
    const result: ServerChatConversation[] = [];
    for (const conv of serverConversations.values()) {
      const isParticipant =
        conv.participantIds.some((pid) => pid.toLowerCase() === cleanId || matchesAuthUser(authUser, pid)) ||
        conv.participants.some(
          (p) =>
            p.id.toLowerCase() === cleanId ||
            (reqEmail && p.email?.toLowerCase() === reqEmail) ||
            matchesAuthUser(authUser, p.id, p.email, p.username)
        ) ||
        conv.creatorId?.toLowerCase() === cleanId;

      if (isParticipant) {
        result.push(projectConversationForUser(conv, authUser.uid));
      }
    }

    result.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
    res.json({ conversations: result });
  });

  // 11b. Create or update a conversation (Authenticated Participant)
  app.post('/api/chat/conversations', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { conversation } = req.body;
    if (!conversation || !conversation.id) {
      res.status(400).json({ success: false, error: 'Invalid conversation data' });
      return;
    }

    const convId = String(conversation.id);
    const existing = serverConversations.get(convId);
    if (existing && !isAuthUserInConversation(authUser, existing)) {
      res.status(403).json({ success: false, error: 'Forbidden: not a participant in this conversation' });
      return;
    }

    const updated: ServerChatConversation = {
      ...existing,
      ...conversation,
      id: convId,
      participants: Array.isArray(conversation.participants)
        ? conversation.participants
        : existing?.participants || [],
      participantIds: Array.isArray(conversation.participantIds)
        ? conversation.participantIds
        : existing?.participantIds || [authUser.uid],
      creatorId: existing?.creatorId || conversation.creatorId || authUser.uid,
      updatedAt: conversation.updatedAt || new Date().toISOString(),
    };

    if (!isAuthUserInConversation(authUser, updated)) {
      res.status(403).json({ success: false, error: 'Forbidden: caller must be a conversation participant' });
      return;
    }

    if (firestoreEnabled) {
      try {
        await firestoreRest.setDocument(
          FIRESTORE_COLLECTIONS.conversations,
          convId,
          updated as unknown as Record<string, unknown>
        );
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'createConversation');
        return;
      }
    }

    serverConversations.set(convId, updated);
    persistChatToDisk();
    res.json({ success: true, conversation: projectConversationForUser(updated, authUser.uid) });
  });

  // 11c. Fetch messages for a conversation (Authenticated Participant)
  app.get('/api/chat/messages/:conversationId', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { conversationId } = req.params;
    const conv = serverConversations.get(conversationId);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    if (!isAuthUserInConversation(authUser, conv)) {
      res.status(403).json({ error: 'Forbidden: not a participant in this conversation' });
      return;
    }
    const msgs = (serverMessages.get(conversationId) || [])
      .filter((m) => !Array.isArray(m.deletedForUsers) || !m.deletedForUsers.includes(authUser.uid))
      .map((m) => projectMessageForUser(m, authUser.uid));
    res.json({ messages: msgs });
  });

  // 11d. Send / append a message (Authenticated Participant)
  app.post('/api/chat/messages', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { conversationId, message } = req.body;
    if (!conversationId || !message || !message.id) {
      res.status(400).json({ success: false, error: 'Invalid message payload' });
      return;
    }

    const conv = serverConversations.get(conversationId);
    if (!conv) {
      res.status(404).json({ success: false, error: 'Conversation not found.' });
      return;
    }
    if (!isAuthUserInConversation(authUser, conv)) {
      res.status(403).json({ success: false, error: 'Forbidden: not a participant in this conversation' });
      return;
    }

    const normalizedMsg: ServerChatMessage = {
      ...message,
      conversationId,
      senderId: message.callInfo ? message.senderId : authUser.uid,
    };

    if (typeof normalizedMsg.text === 'string') {
      if (normalizedMsg.text.length > 4000) {
        res.status(400).json({ success: false, error: 'Message exceeds maximum allowable length (4000 characters)' });
        return;
      }
      normalizedMsg.text = mindoFirewall.sanitizeChatMessage(normalizedMsg.text);
    }

    const nextConv: ServerChatConversation = {
      ...conv,
      lastMessage: normalizedMsg,
      updatedAt: normalizedMsg.timestamp || new Date().toISOString(),
    };

    if (firestoreEnabled) {
      try {
        await firestoreRest.commitWrites([
          {
            type: 'upsert',
            collection: FIRESTORE_COLLECTIONS.messages,
            docId: normalizedMsg.id,
            data: normalizedMsg as unknown as Record<string, unknown>,
          },
          {
            type: 'upsert',
            collection: FIRESTORE_COLLECTIONS.conversations,
            docId: conversationId,
            data: nextConv as unknown as Record<string, unknown>,
          },
        ]);
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'sendMessage');
        return;
      }
    }

    const currentMsgs = [...(serverMessages.get(conversationId) || [])];
    const existingIdx = currentMsgs.findIndex((m) => m.id === normalizedMsg.id);
    if (existingIdx !== -1) {
      currentMsgs[existingIdx] = normalizedMsg;
    } else {
      currentMsgs.push(normalizedMsg);
    }
    serverMessages.set(conversationId, currentMsgs);
    serverConversations.set(conversationId, nextConv);

    persistChatToDisk();
    console.log(`[MINDO Chat] Message saved in ${conversationId}`);
    res.json({ success: true, message: projectMessageForUser(normalizedMsg, authUser.uid) });
  });

  // 11e. Edit Message (Sender Only)
  app.put('/api/chat/messages/:conversationId/:messageId', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { conversationId, messageId } = req.params;
    const { text } = req.body || {};

    const conv = serverConversations.get(conversationId);
    if (!conv) {
      res.status(404).json({ success: false, error: 'Conversation not found.' });
      return;
    }
    if (!isAuthUserInConversation(authUser, conv)) {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }

    const msgs = serverMessages.get(conversationId) || [];
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) {
      res.status(404).json({ success: false, error: 'Message not found.' });
      return;
    }
    if (!matchesAuthUser(authUser, msgs[idx].senderId)) {
      res.status(403).json({ success: false, error: 'Only the sender can edit this message.' });
      return;
    }
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ success: false, error: 'Edited message text is required.' });
      return;
    }
    if (text.length > 4000) {
      res.status(400).json({ success: false, error: 'Message exceeds maximum allowable length (4000 characters).' });
      return;
    }

    const updatedMsg: ServerChatMessage = {
      ...msgs[idx],
      text: mindoFirewall.sanitizeChatMessage(text),
      isEdited: true,
      editedAt: new Date().toISOString(),
    };
    const nextConv: ServerChatConversation =
      conv.lastMessage?.id === updatedMsg.id ? { ...conv, lastMessage: updatedMsg } : conv;

    if (firestoreEnabled) {
      const writes: FirestoreBatchWrite[] = [
        {
          type: 'upsert',
          collection: FIRESTORE_COLLECTIONS.messages,
          docId: updatedMsg.id,
          data: updatedMsg as unknown as Record<string, unknown>,
        },
      ];
      if (nextConv !== conv) {
        writes.push({
          type: 'upsert',
          collection: FIRESTORE_COLLECTIONS.conversations,
          docId: conversationId,
          data: nextConv as unknown as Record<string, unknown>,
        });
      }
      try {
        await firestoreRest.commitWrites(writes);
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'editMessage');
        return;
      }
    }

    msgs[idx] = updatedMsg;
    serverMessages.set(conversationId, msgs);
    serverConversations.set(conversationId, nextConv);
    persistChatToDisk();

    res.json({ success: true, message: projectMessageForUser(updatedMsg, authUser.uid) });
  });

  // 11f. Delete Message ('me' | 'everyone')
  app.post('/api/chat/messages/:conversationId/:messageId/delete', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { conversationId, messageId } = req.params;
    const mode = req.body?.mode === 'everyone' ? 'everyone' : 'me';

    const conv = serverConversations.get(conversationId);
    if (!conv) {
      res.status(404).json({ success: false, error: 'Conversation not found.' });
      return;
    }
    if (!isAuthUserInConversation(authUser, conv)) {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }

    const msgs = serverMessages.get(conversationId) || [];
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) {
      res.status(404).json({ success: false, error: 'Message not found.' });
      return;
    }

    let updatedMsg: ServerChatMessage;
    if (mode === 'everyone') {
      if (!matchesAuthUser(authUser, msgs[idx].senderId)) {
        res.status(403).json({ success: false, error: 'Only the sender can delete this message for everyone.' });
        return;
      }
      updatedMsg = {
        ...msgs[idx],
        isDeletedForEveryone: true,
        text: 'This message was deleted',
      };
      delete updatedMsg.attachment;
    } else {
      const existingDeletedFor = Array.isArray(msgs[idx].deletedForUsers) ? msgs[idx].deletedForUsers! : [];
      const deletedForUsers = existingDeletedFor.includes(authUser.uid)
        ? existingDeletedFor
        : [...existingDeletedFor, authUser.uid];
      updatedMsg = {
        ...msgs[idx],
        deletedForUsers,
      };
    }

    const nextConv: ServerChatConversation =
      mode === 'everyone' && conv.lastMessage?.id === updatedMsg.id
        ? { ...conv, lastMessage: updatedMsg }
        : conv;

    if (firestoreEnabled) {
      const writes: FirestoreBatchWrite[] = [
        {
          type: 'upsert',
          collection: FIRESTORE_COLLECTIONS.messages,
          docId: updatedMsg.id,
          data: updatedMsg as unknown as Record<string, unknown>,
        },
      ];
      if (nextConv !== conv) {
        writes.push({
          type: 'upsert',
          collection: FIRESTORE_COLLECTIONS.conversations,
          docId: conversationId,
          data: nextConv as unknown as Record<string, unknown>,
        });
      }
      try {
        await firestoreRest.commitWrites(writes);
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'deleteMessage');
        return;
      }
    }

    msgs[idx] = updatedMsg;
    serverMessages.set(conversationId, msgs);
    serverConversations.set(conversationId, nextConv);
    persistChatToDisk();

    res.json({ success: true, mode, message: projectMessageForUser(updatedMsg, authUser.uid) });
  });

  // 11g. Toggle Emoji Reaction on Message
  app.post('/api/chat/messages/:conversationId/:messageId/reaction', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { conversationId, messageId } = req.params;
    const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim() : '';
    if (!emoji || emoji.length > 32) {
      res.status(400).json({ success: false, error: 'Valid reaction emoji is required.' });
      return;
    }

    const conv = serverConversations.get(conversationId);
    if (!conv) {
      res.status(404).json({ success: false, error: 'Conversation not found.' });
      return;
    }
    if (!isAuthUserInConversation(authUser, conv)) {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }

    const msgs = serverMessages.get(conversationId) || [];
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) {
      res.status(404).json({ success: false, error: 'Message not found.' });
      return;
    }

    const currentReactions = Array.isArray(msgs[idx].reactions)
      ? msgs[idx].reactions!.map((r) => ({ ...r, users: [...r.users] }))
      : [];

    const existingReaction = currentReactions.find((r) => r.emoji === emoji);
    if (existingReaction) {
      if (existingReaction.users.includes(authUser.uid)) {
        existingReaction.users = existingReaction.users.filter((id) => id !== authUser.uid);
        existingReaction.count = existingReaction.users.length;
      } else {
        existingReaction.users.push(authUser.uid);
        existingReaction.count = existingReaction.users.length;
      }
    } else {
      currentReactions.push({ emoji, count: 1, users: [authUser.uid] });
    }

    const nextReactions = currentReactions.filter((r) => r.users.length > 0);
    const updatedMsg: ServerChatMessage = {
      ...msgs[idx],
      reactions: nextReactions,
    };

    if (firestoreEnabled) {
      try {
        await firestoreRest.setDocument(
          FIRESTORE_COLLECTIONS.messages,
          updatedMsg.id,
          updatedMsg as unknown as Record<string, unknown>
        );
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'reaction');
        return;
      }
    }

    msgs[idx] = updatedMsg;
    serverMessages.set(conversationId, msgs);
    persistChatToDisk();

    res.json({
      success: true,
      reactions: nextReactions,
      message: projectMessageForUser(updatedMsg, authUser.uid),
    });
  });

  // 11h. Toggle Star Message (Per-User)
  app.post('/api/chat/messages/:conversationId/:messageId/star', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { conversationId, messageId } = req.params;

    const conv = serverConversations.get(conversationId);
    if (!conv) {
      res.status(404).json({ success: false, error: 'Conversation not found.' });
      return;
    }
    if (!isAuthUserInConversation(authUser, conv)) {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }

    const msgs = serverMessages.get(conversationId) || [];
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) {
      res.status(404).json({ success: false, error: 'Message not found.' });
      return;
    }

    const existingStarred = Array.isArray(msgs[idx].starredByUsers) ? [...msgs[idx].starredByUsers!] : [];
    const currentlyStarred = existingStarred.includes(authUser.uid);
    const starredByUsers = currentlyStarred
      ? existingStarred.filter((id) => id !== authUser.uid)
      : [...existingStarred, authUser.uid];

    const updatedMsg: ServerChatMessage = {
      ...msgs[idx],
      starredByUsers,
    };

    if (firestoreEnabled) {
      try {
        await firestoreRest.setDocument(
          FIRESTORE_COLLECTIONS.messages,
          updatedMsg.id,
          updatedMsg as unknown as Record<string, unknown>
        );
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'starMessage');
        return;
      }
    }

    msgs[idx] = updatedMsg;
    serverMessages.set(conversationId, msgs);
    persistChatToDisk();

    res.json({
      success: true,
      isStarred: !currentlyStarred,
      message: projectMessageForUser(updatedMsg, authUser.uid),
    });
  });

  // 11i. Conversation Per-User Preferences (Pin / Mute)
  app.post('/api/chat/conversations/:conversationId/preferences', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { conversationId } = req.params;
    const { pinned, muted } = req.body || {};

    const conv = serverConversations.get(conversationId);
    if (!conv) {
      res.status(404).json({ success: false, error: 'Conversation not found.' });
      return;
    }
    if (!isAuthUserInConversation(authUser, conv)) {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }

    const pinnedByUsers = new Set<string>(
      Array.isArray(conv.pinnedByUsers) ? conv.pinnedByUsers : conv.pinned ? [authUser.uid] : []
    );
    const mutedByUsers = new Set<string>(
      Array.isArray(conv.mutedByUsers) ? conv.mutedByUsers : conv.muted ? [authUser.uid] : []
    );

    if (typeof pinned === 'boolean') {
      if (pinned) pinnedByUsers.add(authUser.uid);
      else pinnedByUsers.delete(authUser.uid);
    }
    if (typeof muted === 'boolean') {
      if (muted) mutedByUsers.add(authUser.uid);
      else mutedByUsers.delete(authUser.uid);
    }

    const updatedConv: ServerChatConversation = {
      ...conv,
      pinnedByUsers: Array.from(pinnedByUsers),
      mutedByUsers: Array.from(mutedByUsers),
    };

    if (firestoreEnabled) {
      try {
        await firestoreRest.setDocument(
          FIRESTORE_COLLECTIONS.conversations,
          conversationId,
          updatedConv as unknown as Record<string, unknown>
        );
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'conversationPreferences');
        return;
      }
    }

    serverConversations.set(conversationId, updatedConv);
    persistChatToDisk();

    res.json({
      success: true,
      pinned: pinnedByUsers.has(authUser.uid),
      muted: mutedByUsers.has(authUser.uid),
    });
  });

  // 11j. Mark messages read (Authenticated Participant)
  app.post('/api/chat/read', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!assertFirestoreReady(res)) return;
    const authUser = req.authUser!;
    const { conversationId, userId } = req.body;
    if (!conversationId) {
      res.status(400).json({ success: false, error: 'Missing conversationId' });
      return;
    }

    const conv = serverConversations.get(conversationId);
    if (!conv) {
      res.status(404).json({ success: false, error: 'Conversation not found.' });
      return;
    }
    if (!isAuthUserInConversation(authUser, conv)) {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }

    const msgs = serverMessages.get(conversationId) || [];
    const changedMsgs: ServerChatMessage[] = [];
    const updatedMsgs = msgs.map((msg) => {
      if (msg.senderId !== (userId || authUser.uid) && msg.status !== 'read') {
        const nextMsg: ServerChatMessage = { ...msg, status: 'read' };
        changedMsgs.push(nextMsg);
        return nextMsg;
      }
      return msg;
    });

    const nextConv: ServerChatConversation = {
      ...conv,
      unreadCount: 0,
      lastMessage:
        conv.lastMessage && changedMsgs.some((m) => m.id === conv.lastMessage?.id)
          ? { ...conv.lastMessage, status: 'read' }
          : conv.lastMessage,
    };

    if (firestoreEnabled && (changedMsgs.length > 0 || (conv.unreadCount || 0) > 0)) {
      const writes: FirestoreBatchWrite[] = changedMsgs.map((m) => ({
        type: 'upsert',
        collection: FIRESTORE_COLLECTIONS.messages,
        docId: m.id,
        data: m as unknown as Record<string, unknown>,
      }));
      writes.push({
        type: 'upsert',
        collection: FIRESTORE_COLLECTIONS.conversations,
        docId: conversationId,
        data: nextConv as unknown as Record<string, unknown>,
      });
      try {
        await firestoreRest.commitWrites(writes);
      } catch (err) {
        handleFirestoreWriteFailure(res, err, 'markAsRead');
        return;
      }
    }

    if (changedMsgs.length > 0) {
      serverMessages.set(conversationId, updatedMsgs);
    }
    serverConversations.set(conversationId, nextConv);

    persistChatToDisk();
    res.json({ success: true });
  });

  const httpServer = http.createServer(app);

  // Mount Vite or serve static assets
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    try {
      // @ts-ignore
      const wsModule = await import('ws');
      const WebSocketServer = wsModule.WebSocketServer || wsModule.default?.WebSocketServer;
      if (WebSocketServer) {
        const wss = new WebSocketServer({ server: httpServer });
        wss.on('connection', (ws: { send: (data: string) => void; on: (event: string, cb: (msg: unknown) => void) => void }) => {
          try {
            ws.send(JSON.stringify({ type: 'connected' }));
          } catch {}
          ws.on('message', (msg: unknown) => {
            try {
              const data = JSON.parse(String(msg));
              if (data.type === 'ping') {
                ws.send(JSON.stringify({ type: 'pong' }));
              }
            } catch {}
          });
        });
      }
    } catch {}
  }

  await hydrateFromFirestore();

  const auditSummary = computePasswordAuditSummary();
  console.log(
    `[MINDO Security Audit] Accounts=${auditSummary.totalAccounts}, ScryptHashed=${auditSummary.accountsWithHash}, MissingHash=${auditSummary.accountsMissingHash}, LegacyScrypt=${auditSummary.legacyHashes}, StrictMode=${auditSummary.strictPasswordHashRequired}`
  );

  if (firestoreEnabled) {
    const retryTimer = setInterval(() => {
      if (!firestoreHydrated) {
        hydrateFromFirestore().catch(() => {});
      }
    }, 30_000);
    if (typeof retryTimer.unref === 'function') {
      retryTimer.unref();
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MINDO full-stack server running on http://0.0.0.0:${PORT}`);
  });

  const gracefulShutdown = () => {
    try {
      persistChatToDisk();
      savePasswordResetStore();
      persistentStorage.runFullBackup(5);
    } catch {
      // ignore
    }
    if (typeof httpServer.closeAllConnections === 'function') {
      httpServer.closeAllConnections();
    }
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.once('SIGTERM', gracefulShutdown);
  process.once('SIGINT', gracefulShutdown);
}

startServer();
