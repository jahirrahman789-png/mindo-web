import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

export interface PersistentChatStore {
  conversations: Array<Record<string, unknown>>;
  messages: Record<string, Array<Record<string, unknown>>>;
}

export interface PersistentResetToken {
  token: string;
  userId: string;
  email: string;
  username: string;
  expiresAt: number;
  used: boolean;
}

class ServerPersistenceStorage {
  public readonly dataDir: string;
  public readonly backupDir: string;
  public readonly encryptedBackupDir: string;
  public readonly usersDbFile: string;
  public readonly emailConfigFile: string;
  public readonly authSecretsFile: string;
  public readonly resetTokensFile: string;
  public readonly chatStoreFile: string;
  public readonly sessionSecretFile: string;
  public readonly backupEncryptionKeyFile: string;

  constructor() {
    this.dataDir = this.resolveWritableDataDir();
    this.backupDir = path.join(this.dataDir, 'backups');
    this.encryptedBackupDir = path.join(this.dataDir, '.mindo-backups');
    this.usersDbFile = path.join(this.dataDir, 'users-db.json');
    this.emailConfigFile = path.join(this.dataDir, 'email-config.json');
    this.authSecretsFile = path.join(this.dataDir, 'auth-secrets.json');
    this.resetTokensFile = path.join(this.dataDir, 'reset-tokens.json');
    this.chatStoreFile = path.join(this.dataDir, 'chat-store.json');
    this.sessionSecretFile = path.join(this.dataDir, '.session-secret');
    this.backupEncryptionKeyFile = path.join(this.dataDir, '.backup-encryption-key');

    this.ensureDirectories();
    this.seedDataDirIfNeeded();
  }

  private isWritableDirectory(dirPath: string): boolean {
    try {
      fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
      const probe = path.join(dirPath, `.write-probe-${process.pid}`);
      fs.writeFileSync(probe, 'ok', { encoding: 'utf-8', mode: 0o600 });
      fs.unlinkSync(probe);
      return true;
    } catch {
      return false;
    }
  }

  private resolveWritableDataDir(): string {
    const candidates: string[] = [];
    if (process.env.DATA_DIR && process.env.DATA_DIR.trim()) {
      candidates.push(path.resolve(process.env.DATA_DIR.trim()));
    }
    candidates.push(process.cwd());
    candidates.push(path.join(os.tmpdir(), 'mindo-data'));

    for (const candidate of candidates) {
      if (this.isWritableDirectory(candidate)) {
        return candidate;
      }
    }
    return path.join(os.tmpdir(), 'mindo-data');
  }

  private ensureDirectories(): void {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
      fs.mkdirSync(this.backupDir, { recursive: true, mode: 0o700 });
      fs.mkdirSync(this.encryptedBackupDir, { recursive: true, mode: 0o700 });
      fs.chmodSync(this.backupDir, 0o700);
      fs.chmodSync(this.encryptedBackupDir, 0o700);
    } catch {
      // ignore on read-only paths
    }
  }

  private seedDataDirIfNeeded(): void {
    const cwd = process.cwd();
    if (this.dataDir === cwd) return;

    const filesToSeed: Array<{ src: string; dest: string; mode: number }> = [
      { src: path.join(cwd, 'users-db.json'), dest: this.usersDbFile, mode: 0o600 },
      { src: path.join(cwd, 'email-config.json'), dest: this.emailConfigFile, mode: 0o600 },
      { src: path.join(cwd, 'auth-secrets.json'), dest: this.authSecretsFile, mode: 0o600 },
      { src: path.join(cwd, 'chat-store.json'), dest: this.chatStoreFile, mode: 0o600 },
      { src: path.join(cwd, 'reset-tokens.json'), dest: this.resetTokensFile, mode: 0o600 },
      { src: path.join(cwd, '.session-secret'), dest: this.sessionSecretFile, mode: 0o600 },
    ];

    for (const item of filesToSeed) {
      if (!fs.existsSync(item.dest) && fs.existsSync(item.src)) {
        try {
          fs.copyFileSync(item.src, item.dest);
          fs.chmodSync(item.dest, item.mode);
        } catch {
          // ignore
        }
      }
    }
  }

  public atomicWriteJson(targetPath: string, data: unknown, fileMode = 0o600): void {
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    const serialized = JSON.stringify(data, null, 2);
    fs.writeFileSync(tmpPath, serialized, { encoding: 'utf-8', mode: fileMode });
    try {
      fs.chmodSync(tmpPath, fileMode);
    } catch {
      // ignore if filesystem does not support chmod
    }
    fs.renameSync(tmpPath, targetPath);
  }

  public createRollingBackup(sourceFile: string, prefix: string, maxKeep = 5): void {
    if (!fs.existsSync(sourceFile)) return;
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupPath = path.join(this.backupDir, `${prefix}.${stamp}.json`);
      fs.copyFileSync(sourceFile, backupPath);
      try {
        fs.chmodSync(backupPath, 0o600);
      } catch {
        // ignore
      }

      const existing = fs
        .readdirSync(this.backupDir)
        .filter((f) => f.startsWith(`${prefix}.`) && f.endsWith('.json'))
        .sort();
      while (existing.length > maxKeep) {
        const oldest = existing.shift();
        if (oldest) {
          fs.unlinkSync(path.join(this.backupDir, oldest));
        }
      }
    } catch {
      // non-fatal backup error
    }
  }

  public runFullBackup(maxKeep = 5): { snapshotsCreated: number; timestamp: string } {
    let snapshotsCreated = 0;
    const targets: Array<[string, string]> = [
      [this.usersDbFile, 'users-db'],
      [this.authSecretsFile, 'auth-secrets'],
      [this.chatStoreFile, 'chat-store'],
      [this.emailConfigFile, 'email-config'],
    ];
    for (const [filePath, prefix] of targets) {
      if (fs.existsSync(filePath)) {
        this.createRollingBackup(filePath, prefix, maxKeep);
        snapshotsCreated++;
      }
    }
    return { snapshotsCreated, timestamp: new Date().toISOString() };
  }

  public getStorageSummary(): {
    persistentVolumeActive: boolean;
    dataDirWritable: boolean;
    backupCount: number;
    latestBackupAt: string | null;
    stores: {
      usersDb: boolean;
      authSecrets: boolean;
      chatStore: boolean;
      emailConfig: boolean;
      resetTokens: boolean;
    };
  } {
    let dataDirWritable = false;
    try {
      fs.accessSync(this.dataDir, fs.constants.W_OK);
      dataDirWritable = true;
    } catch {
      dataDirWritable = false;
    }

    let backupFiles: string[] = [];
    let latestBackupAt: string | null = null;
    try {
      if (fs.existsSync(this.backupDir)) {
        backupFiles = fs.readdirSync(this.backupDir).filter((f) => f.endsWith('.json')).sort();
        if (backupFiles.length > 0) {
          const latestStat = fs.statSync(path.join(this.backupDir, backupFiles[backupFiles.length - 1]));
          latestBackupAt = latestStat.mtime.toISOString();
        }
      }
    } catch {
      // ignore
    }

    return {
      persistentVolumeActive: Boolean(process.env.DATA_DIR && process.env.DATA_DIR.trim()),
      dataDirWritable,
      backupCount: backupFiles.length,
      latestBackupAt,
      stores: {
        usersDb: fs.existsSync(this.usersDbFile),
        authSecrets: fs.existsSync(this.authSecretsFile),
        chatStore: fs.existsSync(this.chatStoreFile),
        emailConfig: fs.existsSync(this.emailConfigFile),
        resetTokens: fs.existsSync(this.resetTokensFile),
      },
    };
  }

  public getOrCreateSessionSecret(): string {
    if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 32) {
      return process.env.SESSION_SECRET.trim();
    }
    if (fs.existsSync(this.sessionSecretFile)) {
      try {
        const stored = fs.readFileSync(this.sessionSecretFile, 'utf-8').trim();
        if (stored.length >= 32) return stored;
      } catch {
        // fall through to regenerate
      }
    }
    const generated = crypto.randomBytes(48).toString('hex');
    try {
      const tmp = `${this.sessionSecretFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, generated, { encoding: 'utf-8', mode: 0o600 });
      fs.renameSync(tmp, this.sessionSecretFile);
    } catch {
      // ignore
    }
    return generated;
  }

  public getOrCreateBackupKey(): string {
    const envKey = (process.env.BACKUP_ENCRYPTION_KEY || '').trim();
    if (envKey.length >= 16) {
      return envKey;
    }
    if (fs.existsSync(this.backupEncryptionKeyFile)) {
      try {
        const stored = fs.readFileSync(this.backupEncryptionKeyFile, 'utf-8').trim();
        if (stored.length >= 16) return stored;
      } catch {
        // fall through to regenerate
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    try {
      const tmp = `${this.backupEncryptionKeyFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, generated, { encoding: 'utf-8', mode: 0o600 });
      fs.chmodSync(tmp, 0o600);
      fs.renameSync(tmp, this.backupEncryptionKeyFile);
    } catch {
      // ignore
    }
    return generated;
  }

  // --- Password Hash Store (scrypt salted hashes kept strictly separate from users-db.json) ---
  public loadAuthSecrets(): Map<string, string> {
    const map = new Map<string, string>();
    if (!fs.existsSync(this.authSecretsFile)) return map;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.authSecretsFile, 'utf-8')) as Record<string, string>;
      Object.entries(parsed).forEach(([uid, hash]) => {
        if (typeof hash === 'string' && hash.startsWith('scrypt$')) {
          map.set(uid, hash);
        }
      });
    } catch {
      // ignore
    }
    return map;
  }

  public saveAuthSecrets(map: Map<string, string>): void {
    try {
      const obj: Record<string, string> = {};
      for (const [uid, hash] of map.entries()) {
        obj[uid] = hash;
      }
      this.atomicWriteJson(this.authSecretsFile, obj, 0o600);
      this.createRollingBackup(this.authSecretsFile, 'auth-secrets', 5);
    } catch {
      // ignore
    }
  }

  public hashPassword(password: string): string {
    const N = 16384;
    const r = 8;
    const p = 1;
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64, { N, r, p }).toString('hex');
    return `scrypt$${N}$${r}$${p}$${salt}$${derived}`;
  }

  public verifyPassword(password: string, storedHash: string): boolean {
    if (!storedHash || typeof storedHash !== 'string') return false;
    const parts = storedHash.split('$');
    if (parts[0] !== 'scrypt') return false;

    try {
      if (parts.length === 3) {
        const [, salt, hexDigest] = parts;
        const expectedBuf = Buffer.from(hexDigest, 'hex');
        const actualBuf = crypto.scryptSync(password, salt, 64);
        if (expectedBuf.length !== actualBuf.length) return false;
        return crypto.timingSafeEqual(expectedBuf, actualBuf);
      }

      if (parts.length === 6) {
        const N = Number(parts[1]);
        const r = Number(parts[2]);
        const p = Number(parts[3]);
        const salt = parts[4];
        const hexDigest = parts[5];
        if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p) || !salt || !hexDigest) {
          return false;
        }
        const expectedBuf = Buffer.from(hexDigest, 'hex');
        const actualBuf = crypto.scryptSync(password, salt, 64, { N, r, p });
        if (expectedBuf.length !== actualBuf.length) return false;
        return crypto.timingSafeEqual(expectedBuf, actualBuf);
      }
    } catch {
      return false;
    }
    return false;
  }

  // --- Password Reset Token Store (Persists across server restarts) ---
  public loadResetTokens(): Map<string, PersistentResetToken> {
    const map = new Map<string, PersistentResetToken>();
    if (!fs.existsSync(this.resetTokensFile)) return map;
    try {
      const list = JSON.parse(fs.readFileSync(this.resetTokensFile, 'utf-8')) as PersistentResetToken[];
      const now = Date.now();
      list.forEach((rec) => {
        if (rec && rec.token && !rec.used && rec.expiresAt > now) {
          map.set(rec.token, rec);
        }
      });
    } catch {
      // ignore
    }
    return map;
  }

  public saveResetTokens(map: Map<string, PersistentResetToken>): void {
    try {
      const now = Date.now();
      const active = Array.from(map.values()).filter((r) => !r.used && r.expiresAt > now);
      this.atomicWriteJson(this.resetTokensFile, active, 0o600);
    } catch {
      // ignore
    }
  }

  // --- Chat Conversations & Messages Store (Persists across server restarts) ---
  public loadChatStore(): PersistentChatStore {
    if (!fs.existsSync(this.chatStoreFile)) {
      return { conversations: [], messages: {} };
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.chatStoreFile, 'utf-8')) as Partial<PersistentChatStore>;
      return {
        conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
        messages: parsed.messages && typeof parsed.messages === 'object' ? parsed.messages : {},
      };
    } catch {
      return { conversations: [], messages: {} };
    }
  }

  public saveChatStore(store: PersistentChatStore): void {
    try {
      this.atomicWriteJson(this.chatStoreFile, store, 0o600);
    } catch {
      // ignore
    }
  }
}

export const persistentStorage = new ServerPersistenceStorage();
