import crypto from 'crypto';

export interface EncryptedBackupBundle {
  format: 'mindo-encrypted-backup-v1';
  algorithm: 'aes-256-gcm';
  kdf: 'scrypt';
  salt: string;
  iv: string;
  tag: string;
  integritySha256: string;
  keyFingerprint: string;
  createdAt: string;
  counts: {
    users: number;
    authSecrets: number;
    conversations: number;
    messageThreads: number;
    messages: number;
    resetTokens: number;
  };
  ciphertext: string;
}

export interface BackupPlainPayload {
  schemaVersion: 1;
  createdAt: string;
  users: Array<Record<string, unknown>>;
  authSecrets: Record<string, string>;
  conversations: Array<Record<string, unknown>>;
  messages: Record<string, Array<Record<string, unknown>>>;
  emailConfig?: Record<string, unknown> | null;
  resetTokens?: Array<Record<string, unknown>>;
}

function deriveKey(passphrase: string, saltHex: string): Buffer {
  if (!passphrase || passphrase.length < 16) {
    throw new Error('Backup encryption key must be at least 16 characters.');
  }
  return crypto.scryptSync(passphrase, Buffer.from(saltHex, 'hex'), 32, {
    N: 16384,
    r: 8,
    p: 1,
  });
}

export function encryptBackupPayload(
  payload: BackupPlainPayload,
  passphrase: string
): EncryptedBackupBundle {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const key = deriveKey(passphrase, saltHex);
  const iv = crypto.randomBytes(12);
  const serialized = JSON.stringify(payload);
  const integritySha256 = crypto.createHash('sha256').update(serialized, 'utf-8').digest('hex');

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from('mindo-encrypted-backup-v1', 'utf-8'));
  const encrypted = Buffer.concat([cipher.update(serialized, 'utf-8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  const keyFingerprint = crypto
    .createHash('sha256')
    .update(passphrase, 'utf-8')
    .digest('hex')
    .slice(0, 12);

  let totalMessages = 0;
  for (const list of Object.values(payload.messages || {})) {
    if (Array.isArray(list)) totalMessages += list.length;
  }

  return {
    format: 'mindo-encrypted-backup-v1',
    algorithm: 'aes-256-gcm',
    kdf: 'scrypt',
    salt: saltHex,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    integritySha256,
    keyFingerprint,
    createdAt: payload.createdAt,
    counts: {
      users: Array.isArray(payload.users) ? payload.users.length : 0,
      authSecrets: payload.authSecrets ? Object.keys(payload.authSecrets).length : 0,
      conversations: Array.isArray(payload.conversations) ? payload.conversations.length : 0,
      messageThreads: payload.messages ? Object.keys(payload.messages).length : 0,
      messages: totalMessages,
      resetTokens: Array.isArray(payload.resetTokens) ? payload.resetTokens.length : 0,
    },
    ciphertext: encrypted.toString('base64'),
  };
}

export function decryptBackupPayload(
  bundle: EncryptedBackupBundle,
  passphrase: string
): BackupPlainPayload {
  if (
    !bundle ||
    bundle.format !== 'mindo-encrypted-backup-v1' ||
    bundle.algorithm !== 'aes-256-gcm' ||
    !bundle.salt ||
    !bundle.iv ||
    !bundle.tag ||
    !bundle.ciphertext ||
    !bundle.integritySha256
  ) {
    throw new Error('Invalid encrypted backup bundle format.');
  }

  const key = deriveKey(passphrase, bundle.salt);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(bundle.iv, 'base64')
  );
  decipher.setAAD(Buffer.from('mindo-encrypted-backup-v1', 'utf-8'));
  decipher.setAuthTag(Buffer.from(bundle.tag, 'base64'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(bundle.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf-8');

  const computedHash = crypto.createHash('sha256').update(decrypted, 'utf-8').digest('hex');
  const expectedBuf = Buffer.from(bundle.integritySha256, 'hex');
  const actualBuf = Buffer.from(computedHash, 'hex');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    throw new Error('Backup integrity SHA-256 checksum mismatch.');
  }

  const parsed = JSON.parse(decrypted) as BackupPlainPayload;
  if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.users)) {
    throw new Error('Decrypted backup payload failed schema validation.');
  }

  return parsed;
}
