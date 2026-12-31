import crypto from 'crypto';

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

export interface FirestoreBatchWrite {
  type: 'upsert' | 'createIfAbsent' | 'delete';
  collection: string;
  docId: string;
  data?: Record<string, unknown>;
}

const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const DATASTORE_SCOPE = 'https://www.googleapis.com/auth/datastore';

function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) {
      return { nullValue: null };
    }
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((item) => item !== undefined).map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('nullValue' in val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map((v) => fromFirestoreValue(v));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function toFirestoreFields(data: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

function fromFirestoreFields(fields?: Record<string, FirestoreValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

function extractDocId(name?: string): string {
  if (!name) return '';
  const idx = name.lastIndexOf('/');
  return idx === -1 ? name : name.slice(idx + 1);
}

class FirestoreRestClient {
  private cachedToken = '';
  private tokenExpiresAt = 0;

  private getCredentials(): {
    projectId: string;
    clientEmail: string;
    privateKey: string;
    databaseId: string;
  } | null {
    const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
    const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
    const rawKey = (process.env.FIREBASE_PRIVATE_KEY || '').trim();
    const privateKey = rawKey.replace(/\\n/g, '\n');
    const databaseId = (process.env.FIREBASE_DATABASE_ID || '(default)').trim() || '(default)';

    if (!projectId || !clientEmail || !privateKey) {
      return null;
    }
    return { projectId, clientEmail, privateKey, databaseId };
  }

  public isConfigured(): boolean {
    return this.getCredentials() !== null;
  }

  public getStatusSummary(): {
    configured: boolean;
    projectIdSet: boolean;
    databaseId: string;
  } {
    const creds = this.getCredentials();
    return {
      configured: Boolean(creds),
      projectIdSet: Boolean(process.env.FIREBASE_PROJECT_ID),
      databaseId: creds?.databaseId || '(default)',
    };
  }

  private getDocumentsRoot(): string {
    const creds = this.getCredentials();
    if (!creds) {
      throw new Error('Firestore REST credentials are not configured on the server.');
    }
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(creds.projectId)}/databases/${encodeURIComponent(creds.databaseId)}/documents`;
  }

  private getDatabaseRoot(): string {
    const creds = this.getCredentials();
    if (!creds) {
      throw new Error('Firestore REST credentials are not configured on the server.');
    }
    return `projects/${creds.projectId}/databases/${creds.databaseId}/documents`;
  }

  private async getAccessToken(): Promise<string> {
    if (this.cachedToken && Date.now() < this.tokenExpiresAt - 60_000) {
      return this.cachedToken;
    }

    const creds = this.getCredentials();
    if (!creds) {
      throw new Error('Firestore REST credentials are missing.');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claims = Buffer.from(
      JSON.stringify({
        iss: creds.clientEmail,
        scope: DATASTORE_SCOPE,
        aud: TOKEN_ENDPOINT,
        iat: nowSec,
        exp: nowSec + 3600,
      })
    ).toString('base64url');

    const signingInput = `${header}.${claims}`;
    const signature = crypto
      .createSign('RSA-SHA256')
      .update(signingInput)
      .sign(creds.privateKey, 'base64url');
    const assertion = `${signingInput}.${signature}`;

    const res = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Firestore OAuth token exchange failed (HTTP ${res.status}): ${errText.slice(0, 160)}`);
    }

    const payload = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!payload.access_token) {
      throw new Error('Firestore OAuth token response did not contain an access token.');
    }

    this.cachedToken = payload.access_token;
    this.tokenExpiresAt = Date.now() + Number(payload.expires_in || 3600) * 1000;
    return this.cachedToken;
  }

  private async request<T>(url: string, init: RequestInit = {}): Promise<T> {
    const token = await this.getAccessToken();
    const res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      const error = new Error(`Firestore REST error (HTTP ${res.status}): ${errBody.slice(0, 200)}`);
      (error as unknown as { status: number }).status = res.status;
      throw error;
    }

    if (res.status === 204) {
      return {} as T;
    }
    return (await res.json()) as T;
  }

  public async listCollection(
    collectionId: string
  ): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
    const root = this.getDocumentsRoot();
    const results: Array<{ id: string; data: Record<string, unknown> }> = [];
    let pageToken = '';

    do {
      const query = new URLSearchParams({ pageSize: '300' });
      if (pageToken) query.set('pageToken', pageToken);
      const url = `${root}/${encodeURIComponent(collectionId)}?${query.toString()}`;
      const body = await this.request<{
        documents?: FirestoreDocument[];
        nextPageToken?: string;
      }>(url, { method: 'GET' });

      if (Array.isArray(body.documents)) {
        for (const doc of body.documents) {
          results.push({
            id: extractDocId(doc.name),
            data: fromFirestoreFields(doc.fields),
          });
        }
      }
      pageToken = body.nextPageToken || '';
    } while (pageToken);

    return results;
  }

  public async getDocument(
    collectionId: string,
    docId: string
  ): Promise<Record<string, unknown> | null> {
    const root = this.getDocumentsRoot();
    const url = `${root}/${encodeURIComponent(collectionId)}/${encodeURIComponent(docId)}`;
    try {
      const doc = await this.request<FirestoreDocument>(url, { method: 'GET' });
      return fromFirestoreFields(doc.fields);
    } catch (err: unknown) {
      if ((err as { status?: number })?.status === 404) {
        return null;
      }
      throw err;
    }
  }

  public async setDocument(
    collectionId: string,
    docId: string,
    data: Record<string, unknown>
  ): Promise<void> {
    const root = this.getDocumentsRoot();
    const url = `${root}/${encodeURIComponent(collectionId)}/${encodeURIComponent(docId)}`;
    await this.request(url, {
      method: 'PATCH',
      body: JSON.stringify({ fields: toFirestoreFields(data) }),
    });
  }

  public async createDocumentIfAbsent(
    collectionId: string,
    docId: string,
    data: Record<string, unknown>
  ): Promise<boolean> {
    const root = this.getDocumentsRoot();
    const dbRoot = this.getDatabaseRoot();
    const url = `${root}:commit`;
    try {
      await this.request(url, {
        method: 'POST',
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: `${dbRoot}/${collectionId}/${docId}`,
                fields: toFirestoreFields(data),
              },
              currentDocument: { exists: false },
            },
          ],
        }),
      });
      return true;
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 409 || status === 400) {
        // Document already exists — preserve existing Firestore record strictly
        return false;
      }
      throw err;
    }
  }

  public async deleteDocument(collectionId: string, docId: string): Promise<void> {
    const root = this.getDocumentsRoot();
    const url = `${root}/${encodeURIComponent(collectionId)}/${encodeURIComponent(docId)}`;
    try {
      await this.request(url, { method: 'DELETE' });
    } catch (err: unknown) {
      if ((err as { status?: number })?.status !== 404) {
        throw err;
      }
    }
  }

  public async commitWrites(writes: FirestoreBatchWrite[]): Promise<void> {
    if (writes.length === 0) return;
    const root = this.getDocumentsRoot();
    const dbRoot = this.getDatabaseRoot();
    const chunkSize = 400;

    for (let i = 0; i < writes.length; i += chunkSize) {
      const slice = writes.slice(i, i + chunkSize);
      const formattedWrites = slice.map((w) => {
        const docName = `${dbRoot}/${w.collection}/${w.docId}`;
        if (w.type === 'delete') {
          return { delete: docName };
        }
        const op: Record<string, unknown> = {
          update: {
            name: docName,
            fields: toFirestoreFields(w.data || {}),
          },
        };
        if (w.type === 'createIfAbsent') {
          op.currentDocument = { exists: false };
        }
        return op;
      });

      await this.request(`${root}:commit`, {
        method: 'POST',
        body: JSON.stringify({ writes: formattedWrites }),
      });
    }
  }
}

export const firestoreRest = new FirestoreRestClient();
