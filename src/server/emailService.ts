import nodemailer, { Transporter } from 'nodemailer';
import fs from 'fs';
import { persistentStorage } from './storage';

export interface EmailConfig {
  provider: 'gmail_rest' | 'gmail' | 'brevo' | 'smtp2go' | 'resend' | 'custom' | 'none';
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
}

const CONFIG_FILE_PATH = persistentStorage.emailConfigFile;

function getGmailRestEnvCredentials(): {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  senderEmail: string;
} | null {
  const clientId = (process.env.GMAIL_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GMAIL_CLIENT_SECRET || '').trim();
  const refreshToken = (process.env.GMAIL_REFRESH_TOKEN || '').trim();
  const senderEmail = (process.env.GMAIL_SENDER_EMAIL || process.env.SMTP_USER || '').trim();
  if (!clientId || !clientSecret || !refreshToken) {
    return null;
  }
  return { clientId, clientSecret, refreshToken, senderEmail };
}

// Default initial config loaded from environment variables or persistent file
function loadConfig(): EmailConfig {
  const gmailRestCreds = getGmailRestEnvCredentials();
  if (fs.existsSync(CONFIG_FILE_PATH)) {
    try {
      const raw = fs.readFileSync(CONFIG_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      return {
        provider: gmailRestCreds ? 'gmail_rest' : parsed.provider || 'custom',
        host: parsed.host || process.env.SMTP_HOST || '',
        port: Number(parsed.port || process.env.SMTP_PORT || 587),
        secure: parsed.secure ?? (parsed.port === 465),
        user: parsed.user || gmailRestCreds?.senderEmail || process.env.SMTP_USER || '',
        pass: parsed.pass || process.env.SMTP_PASS || '',
        fromName: parsed.fromName || 'MINDO Sanctuary',
        fromEmail:
          parsed.fromEmail ||
          gmailRestCreds?.senderEmail ||
          parsed.user ||
          process.env.SMTP_FROM ||
          'noreply@mindo.app',
      };
    } catch {
      // fallback
    }
  }

  if (gmailRestCreds) {
    return {
      provider: 'gmail_rest',
      host: 'gmail.googleapis.com',
      port: 443,
      secure: true,
      user: gmailRestCreds.senderEmail || 'me',
      pass: '',
      fromName: 'MINDO — Connect Hearts',
      fromEmail: gmailRestCreds.senderEmail || 'auth@mindo.app',
    };
  }

  // Fallback to process.env
  const envHost = process.env.SMTP_HOST || '';
  const envUser = process.env.SMTP_USER || process.env.GMAIL_USER || '';
  const envPass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '';
  const envPort = Number(process.env.SMTP_PORT || (envHost.includes('gmail') ? 465 : 587));

  return {
    provider: envHost.includes('gmail') ? 'gmail' : envHost.includes('brevo') ? 'brevo' : 'custom',
    host: envHost || (envUser.endsWith('@gmail.com') ? 'smtp.gmail.com' : ''),
    port: envPort,
    secure: envPort === 465,
    user: envUser,
    pass: envPass,
    fromName: 'MINDO — Connect Hearts',
    fromEmail: envUser || 'auth@mindo.app',
  };
}

class BackendEmailService {
  private config: EmailConfig;
  private transporter: Transporter | null = null;
  private cachedGmailAccessToken = '';
  private gmailAccessTokenExpiresAt = 0;

  constructor() {
    this.config = loadConfig();
    this.initTransporter();
  }

  public isGmailRestReady(): boolean {
    return getGmailRestEnvCredentials() !== null;
  }

  public exportRawConfig(): EmailConfig {
    return { ...this.config };
  }

  public applyPersistedConfig(rawConfig: Partial<EmailConfig>): void {
    const gmailRestCreds = getGmailRestEnvCredentials();
    this.config = {
      ...this.config,
      ...rawConfig,
      provider: gmailRestCreds ? 'gmail_rest' : rawConfig.provider || this.config.provider,
    };
    this.initTransporter();
  }

  private initTransporter() {
    if (this.isGmailRestReady()) {
      // Gmail REST API over HTTPS port 443 takes precedence — zero TCP SMTP ports (465/587) needed
      this.transporter = null;
      console.log('[MINDO Email Service] Gmail REST API v1 (HTTPS port 443) ready.');
      return;
    }

    if (this.config.host && this.config.user && this.config.pass) {
      try {
        this.transporter = nodemailer.createTransport({
          host: this.config.host,
          port: this.config.port,
          secure: this.config.secure,
          connectionTimeout: 12000,
          greetingTimeout: 12000,
          socketTimeout: 20000,
          auth: {
            user: this.config.user,
            pass: this.config.pass,
          },
          tls: {
            rejectUnauthorized: false,
          },
        });
        console.log(`[MINDO Email Service] Transporter configured using ${this.config.provider} (${this.config.host}:${this.config.port})`);
      } catch (err) {
        console.error('[MINDO Email Service] Transporter initialization failed:', err);
        this.transporter = null;
      }
    } else {
      this.transporter = null;
      console.log('[MINDO Email Service] Transporter waiting for Gmail REST OAuth2 env vars or SMTP credentials.');
    }
  }

  private async getGmailRestAccessToken(): Promise<string> {
    if (this.cachedGmailAccessToken && Date.now() < this.gmailAccessTokenExpiresAt - 60_000) {
      return this.cachedGmailAccessToken;
    }
    const creds = getGmailRestEnvCredentials();
    if (!creds) {
      throw new Error('Gmail REST API OAuth2 credentials (GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN) are not configured.');
    }

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        refresh_token: creds.refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
    });

    if (!res.ok) {
      throw new Error(`Gmail OAuth2 token refresh failed (HTTP ${res.status}).`);
    }

    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) {
      throw new Error('Gmail OAuth2 token response missing access_token.');
    }

    this.cachedGmailAccessToken = data.access_token;
    this.gmailAccessTokenExpiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;
    return this.cachedGmailAccessToken;
  }

  private async verifyGmailRestConnection(): Promise<{ connected: boolean; message: string }> {
    try {
      const accessToken = await this.getGmailRestAccessToken();
      const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) {
        return {
          connected: false,
          message: `Gmail REST API profile verification returned HTTP ${res.status}.`,
        };
      }
      return {
        connected: true,
        message: 'Gmail REST API v1 is reachable and authorized over HTTPS port 443 (no SMTP ports 465/587 required).',
      };
    } catch (err: unknown) {
      return {
        connected: false,
        message: err instanceof Error ? err.message : 'Gmail REST API verification failed.',
      };
    }
  }

  private async sendViaGmailRest(params: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<{ messageId: string }> {
    const accessToken = await this.getGmailRestAccessToken();
    const boundary = `mindo_mime_${Date.now().toString(36)}`;
    const safeSubject = `=?UTF-8?B?${Buffer.from(params.subject, 'utf-8').toString('base64')}?=`;

    const mimeLines = [
      `From: ${params.from}`,
      `To: ${params.to}`,
      `Subject: ${safeSubject}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(params.text, 'utf-8').toString('base64'),
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(params.html, 'utf-8').toString('base64'),
      '',
      `--${boundary}--`,
    ];

    const rawEncoded = Buffer.from(mimeLines.join('\r\n'), 'utf-8').toString('base64url');
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: rawEncoded }),
    });

    if (!res.ok) {
      throw new Error(`Gmail REST API send failed (HTTP ${res.status}).`);
    }

    const body = (await res.json()) as { id?: string };
    return { messageId: body.id || `gmail_rest_${Date.now()}` };
  }

  private async dispatchMail(params: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<{ messageId: string }> {
    if (this.isGmailRestReady()) {
      return this.sendViaGmailRest(params);
    }

    if (!this.transporter) {
      throw new Error(
        'Email delivery is not configured on the server. Configure Gmail REST API env variables (HTTPS port 443) or SMTP credentials.'
      );
    }

    const info = await this.transporter.sendMail({
      from: params.from,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    return { messageId: info.messageId };
  }

  public getConfig(): Omit<EmailConfig, 'pass'> & {
    hasPassword: boolean;
    isConfigured: boolean;
    gmailRestConfigured: boolean;
    transportMode: 'gmail_rest_https_443' | 'smtp' | 'unconfigured';
    smtpPortsRequired: boolean;
  } {
    const gmailRestConfigured = this.isGmailRestReady();
    const smtpConfigured = Boolean(this.config.host && this.config.user && this.config.pass);
    return {
      provider: gmailRestConfigured ? 'gmail_rest' : this.config.provider,
      host: gmailRestConfigured ? 'gmail.googleapis.com' : this.config.host,
      port: gmailRestConfigured ? 443 : this.config.port,
      secure: gmailRestConfigured ? true : this.config.secure,
      user: this.config.user,
      fromName: this.config.fromName,
      fromEmail: this.config.fromEmail,
      hasPassword: Boolean(this.config.pass),
      isConfigured: gmailRestConfigured || smtpConfigured,
      gmailRestConfigured,
      transportMode: gmailRestConfigured
        ? 'gmail_rest_https_443'
        : smtpConfigured
        ? 'smtp'
        : 'unconfigured',
      smtpPortsRequired: !gmailRestConfigured && smtpConfigured,
    };
  }

  public async updateConfig(newConfig: Partial<EmailConfig>): Promise<{ success: boolean; message: string }> {
    const rawPass = newConfig.pass !== undefined && newConfig.pass !== '' ? newConfig.pass.trim() : this.config.pass;
    const cleanUser = newConfig.user !== undefined ? newConfig.user.trim() : this.config.user;

    const updated: EmailConfig = {
      ...this.config,
      ...newConfig,
      user: cleanUser,
      pass: rawPass, // preserve existing password if empty string provided
    };

    if (newConfig.provider === 'gmail_rest') {
      if (!this.isGmailRestReady()) {
        throw new Error(
          'Gmail REST API OAuth2 environment variables (GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN) are not set on the server.'
        );
      }
      updated.host = 'gmail.googleapis.com';
      updated.port = 443;
      updated.secure = true;
      const verified = await this.verifyGmailRestConnection();
      if (!verified.connected) {
        throw new Error(verified.message);
      }
    } else {
      // Auto-fill standard provider presets
      if (newConfig.provider === 'gmail') {
        updated.host = 'smtp.gmail.com';
        updated.port = 465;
        updated.secure = true;
        if (!updated.fromEmail) updated.fromEmail = updated.user;
      } else if (newConfig.provider === 'brevo') {
        updated.host = 'smtp-relay.brevo.com';
        updated.port = 587;
        updated.secure = false;
      } else if (newConfig.provider === 'smtp2go') {
        updated.host = 'mail.smtp2go.com';
        updated.port = 2525;
        updated.secure = false;
      } else if (newConfig.provider === 'resend') {
        updated.host = 'smtp.resend.com';
        updated.port = 465;
        updated.secure = true;
        updated.user = 'resend';
      }

      // Verify connection before saving
      if (updated.host && updated.user && updated.pass) {
        const maskedUser = updated.user.replace(/(?<=.).(?=.*@)/g, '*');
        console.log(`[MINDO Email Service] Verifying SMTP credentials for ${maskedUser} (${updated.host}:${updated.port})...`);

        const testTransporter = nodemailer.createTransport({
          host: updated.host,
          port: updated.port,
          secure: updated.secure,
          connectionTimeout: 12000,
          greetingTimeout: 12000,
          socketTimeout: 15000,
          auth: {
            user: updated.user,
            pass: updated.pass,
          },
          tls: { rejectUnauthorized: false },
        });

        try {
          await testTransporter.verify();
          console.log('[MINDO Email Service] SMTP Verification successful.');
        } catch (err: unknown) {
          const errMsg = err instanceof Error ? err.message : String(err);
          console.error('[MINDO Email Service] SMTP Verification failed:', errMsg);
          throw new Error(`SMTP Connection failed: ${errMsg}`);
        }
      }
    }

    this.config = updated;
    persistentStorage.atomicWriteJson(CONFIG_FILE_PATH, updated, 0o600);
    this.initTransporter();

    return { success: true, message: 'Email provider configuration saved and verified successfully.' };
  }

  public async verifyConnection(): Promise<{ connected: boolean; message: string }> {
    if (this.isGmailRestReady()) {
      return this.verifyGmailRestConnection();
    }

    if (!this.transporter) {
      return {
        connected: false,
        message: 'Email transport is not configured. Supply Gmail REST OAuth2 environment variables (port 443) or SMTP credentials.',
      };
    }

    try {
      await this.transporter.verify();
      return { connected: true, message: 'SMTP server is reachable and credentials are verified.' };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      return { connected: false, message: `SMTP verification failed: ${errMsg}` };
    }
  }

  /**
   * Dispatches a real 6-digit OTP verification email.
   * Beautifully styled with MINDO visual sanctuary branding.
   */
  public async sendOtpEmail(toEmail: string, otpCode: string): Promise<{ success: boolean; messageId?: string; previewUrl?: string }> {
    const cleanTo = toEmail.trim().toLowerCase();

    if (!this.isGmailRestReady() && !this.transporter) {
      throw new Error(
        'Email delivery is not configured on the server. Configure Gmail REST API (HTTPS port 443) or SMTP credentials in Server Settings.'
      );
    }

    const fromAddress = `"${this.config.fromName}" <${this.config.fromEmail || this.config.user || 'auth@mindo.app'}>`;

    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Your MINDO Verification Code</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #020617; color: #f8fafc; margin: 0; padding: 24px; }
    .container { max-width: 520px; margin: 0 auto; background: #0f172a; border-radius: 16px; border: 1px solid #1e293b; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.5); }
    .header { background: linear-gradient(135deg, #0e7490, #0d9488); padding: 32px 24px; text-align: center; }
    .logo-text { font-size: 26px; font-weight: 800; letter-spacing: 2px; color: #ffffff; margin: 0; }
    .tagline { font-size: 13px; color: #ccfbf1; margin-top: 6px; font-style: italic; }
    .content { padding: 32px 24px; }
    .h1 { font-size: 18px; font-weight: 700; color: #f1f5f9; margin-top: 0; }
    .p { font-size: 14px; line-height: 1.6; color: #94a3b8; margin: 16px 0; }
    .otp-box { background: #020617; border: 2px dashed #06b6d4; border-radius: 12px; padding: 20px; text-align: center; margin: 28px 0; }
    .otp-code { font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #38bdf8; font-family: monospace; }
    .badge { display: inline-block; padding: 4px 12px; background: rgba(6, 182, 212, 0.15); color: #22d3ee; border-radius: 9999px; font-size: 11px; font-weight: 600; text-transform: uppercase; margin-bottom: 12px; }
    .warning { font-size: 12px; color: #64748b; border-top: 1px solid #1e293b; padding-top: 20px; margin-top: 24px; }
    .footer { background: #090d16; padding: 18px 24px; text-align: center; font-size: 11px; color: #475569; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo-text">MINDO</div>
      <div class="tagline">"Understand Minds, Connect Hearts."</div>
    </div>
    <div class="content">
      <div class="badge">Security Verification</div>
      <h2 class="h1">Your One-Time Security Passcode</h2>
      <p class="p">Hello,</p>
      <p class="p">You requested a 6-digit verification code to access your MINDO sanctuary account. Enter the security code below to complete your authentication:</p>
      
      <div class="otp-box">
        <div class="otp-code">${otpCode}</div>
      </div>

      <p class="p">This code is valid for <strong>10 minutes</strong>. For your security, never share this code with anyone. MINDO staff will never ask for your code.</p>
      
      <div class="warning">
        If you did not initiate this registration or login attempt, please disregard this email. Your account remains protected.
      </div>
    </div>
    <div class="footer">
      MINDO — Private, Mindful Cross-Platform Messaging Sanctuary<br>
      Automated Security Notification · Please do not reply directly to this email.
    </div>
  </div>
</body>
</html>
    `;

    const textContent = `MINDO — Understand Minds, Connect Hearts.\n\nYour 6-digit verification code is: ${otpCode}\n\nThis code will expire in 10 minutes.\nNever share this code with anyone.\n\nIf you did not request this, please ignore this email.`;

    const info = await this.dispatchMail({
      from: fromAddress,
      to: cleanTo,
      subject: `${otpCode} is your MINDO verification code`,
      text: textContent,
      html: htmlContent,
    });

    const maskedRecipient = cleanTo.replace(/(?<=.).(?=.*@)/g, '*');
    console.log(`[MINDO Email Service] Real OTP email dispatched to ${maskedRecipient} (MessageId: ${info.messageId})`);

    return {
      success: true,
      messageId: info.messageId,
    };
  }

  /**
   * Sends a test email to verify delivery to inbox.
   */
  public async sendTestEmail(toEmail: string): Promise<{ success: boolean; messageId: string }> {
    const cleanTo = toEmail.trim().toLowerCase();
    if (!this.isGmailRestReady() && !this.transporter) {
      throw new Error('Email transport is not configured.');
    }

    const fromAddress = `"${this.config.fromName}" <${this.config.fromEmail || this.config.user || 'auth@mindo.app'}>`;
    const info = await this.dispatchMail({
      from: fromAddress,
      to: cleanTo,
      subject: 'MINDO Email Delivery Verification Test',
      text: `Hello! This is a test email from your MINDO backend confirming that email delivery to ${cleanTo} is working perfectly.`,
      html: `
        <div style="font-family: sans-serif; background: #020617; color: #f8fafc; padding: 24px; border-radius: 12px;">
          <h2 style="color: #38bdf8;">MINDO Email Delivery Verified!</h2>
          <p>This email confirms that your backend email delivery service is configured correctly and successfully reaching your inbox.</p>
          <p style="color: #94a3b8; font-size: 12px;">Recipient: ${cleanTo}</p>
          <p style="color: #94a3b8; font-size: 12px;">Timestamp: ${new Date().toISOString()}</p>
        </div>
      `,
    });

    return {
      success: true,
      messageId: info.messageId,
    };
  }

  /**
   * Sends a secure password reset link to user's registered email address.
   * Expires in 15 minutes and works only once.
   */
  public async sendPasswordResetEmail(
    toEmail: string,
    resetLink: string,
    userName?: string
  ): Promise<{ success: boolean; messageId: string }> {
    const cleanTo = toEmail.trim().toLowerCase();
    if (!this.isGmailRestReady() && !this.transporter) {
      throw new Error('Email delivery is not configured. Configure Gmail REST API (port 443) or SMTP settings.');
    }

    const fromAddress = `"${this.config.fromName}" <${this.config.fromEmail || this.config.user || 'auth@mindo.app'}>`;
    const greetingName = userName ? `Hello ${userName},` : 'Hello,';

    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Reset Your MINDO Password</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #020617; color: #f8fafc; margin: 0; padding: 24px; }
    .container { max-width: 540px; margin: 0 auto; background: #0f172a; border-radius: 16px; border: 1px solid #1e293b; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.5); }
    .header { background: linear-gradient(135deg, #0891b2, #0d9488); padding: 32px 24px; text-align: center; }
    .logo-text { font-size: 28px; font-weight: 800; letter-spacing: 2px; color: #ffffff; margin: 0; }
    .tagline { font-size: 13px; color: #ccfbf1; margin-top: 6px; font-style: italic; }
    .content { padding: 32px 24px; }
    .badge { display: inline-block; padding: 5px 12px; background: rgba(8, 145, 178, 0.15); color: #22d3ee; border: 1px solid rgba(8, 145, 178, 0.3); border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 14px; }
    .h1 { font-size: 20px; font-weight: 700; color: #f1f5f9; margin: 0 0 16px 0; }
    .p { font-size: 14px; line-height: 1.6; color: #94a3b8; margin: 14px 0; }
    .btn-container { text-align: center; margin: 32px 0; }
    .reset-btn { display: inline-block; background: linear-gradient(135deg, #0891b2, #0d9488); color: #ffffff !important; font-size: 15px; font-weight: 700; text-decoration: none; padding: 14px 32px; border-radius: 12px; box-shadow: 0 10px 15px -3px rgba(8, 145, 178, 0.4); }
    .link-box { background: #020617; border: 1px solid #1e293b; border-radius: 10px; padding: 14px; margin: 20px 0; word-break: break-all; font-family: monospace; font-size: 12px; color: #38bdf8; }
    .security-note { background: rgba(14, 116, 144, 0.1); border-left: 3px solid #06b6d4; padding: 12px 16px; border-radius: 0 8px 8px 0; margin: 24px 0; }
    .security-text { font-size: 12px; color: #cbd5e1; margin: 0; line-height: 1.5; }
    .footer { background: #090d16; padding: 20px 24px; text-align: center; font-size: 11px; color: #475569; border-top: 1px solid #1e293b; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo-text">MINDO</div>
      <div class="tagline">"Understand Minds, Connect Hearts."</div>
    </div>
    <div class="content">
      <div class="badge">Password Reset Request</div>
      <h1 class="h1">Reset Your Password</h1>
      <p class="p">${greetingName}</p>
      <p class="p">We received a request to reset the password for your MINDO sanctuary account. Click the button below to choose a new password:</p>
      
      <div class="btn-container">
        <a href="${resetLink}" class="reset-btn" target="_blank">Change Password</a>
      </div>

      <div class="security-note">
        <p class="security-text">
          ⏱️ <strong>Time-Sensitive Security Link:</strong> This unique link is valid for <strong>15 minutes</strong> and can only be used once. After 15 minutes or upon first use, it will automatically expire.
        </p>
      </div>

      <p class="p" style="font-size: 12px; color: #64748b;">
        If the button above does not work, copy and paste this link into your browser:
      </p>
      <div class="link-box">
        ${resetLink}
      </div>

      <p class="p" style="font-size: 12px; color: #64748b; margin-top: 24px;">
        🔒 If you did not request a password reset, you can safely ignore this email. Your current password remains unchanged and your account is secure.
      </p>
    </div>
    <div class="footer">
      MINDO — Private, Mindful Cross-Platform Messaging Sanctuary<br>
      Automated Security Notification · Please do not reply directly to this email.
    </div>
  </div>
</body>
</html>
    `;

    const textContent = `MINDO — Understand Minds, Connect Hearts.\n\nReset Your Password\n\n${greetingName}\nWe received a request to reset your MINDO password.\n\nPlease visit this link to set a new password:\n${resetLink}\n\nThis link will expire in 15 minutes and can only be used once.\n\nIf you did not request this, please ignore this email. Your account remains completely secure.`;

    const info = await this.dispatchMail({
      from: fromAddress,
      to: cleanTo,
      subject: 'Reset your MINDO account password',
      text: textContent,
      html: htmlContent,
    });

    const maskedRecipient = cleanTo.replace(/(?<=.).(?=.*@)/g, '*');
    console.log(`[MINDO Email Service] Password reset email dispatched to ${maskedRecipient} (MessageId: ${info.messageId})`);

    return {
      success: true,
      messageId: info.messageId,
    };
  }

  /**
   * Sends an account recovery email containing user's registered MINDO username.
   */
  public async sendForgotUsernameEmail(
    toEmail: string,
    username: string,
    userName?: string
  ): Promise<{ success: boolean; messageId: string }> {
    const cleanTo = toEmail.trim().toLowerCase();
    if (!this.isGmailRestReady() && !this.transporter) {
      throw new Error('Email delivery is not configured. Configure Gmail REST API (port 443) or SMTP settings.');
    }

    const fromAddress = `"${this.config.fromName}" <${this.config.fromEmail || this.config.user || 'auth@mindo.app'}>`;
    const greetingName = userName ? `Hello ${userName},` : 'Hello,';

    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Your MINDO Username</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #020617; color: #f8fafc; margin: 0; padding: 24px; }
    .container { max-width: 540px; margin: 0 auto; background: #0f172a; border-radius: 16px; border: 1px solid #1e293b; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.5); }
    .header { background: linear-gradient(135deg, #0891b2, #0d9488); padding: 32px 24px; text-align: center; }
    .logo-text { font-size: 28px; font-weight: 800; letter-spacing: 2px; color: #ffffff; margin: 0; }
    .tagline { font-size: 13px; color: #ccfbf1; margin-top: 6px; font-style: italic; }
    .content { padding: 32px 24px; }
    .badge { display: inline-block; padding: 5px 12px; background: rgba(8, 145, 178, 0.15); color: #22d3ee; border: 1px solid rgba(8, 145, 178, 0.3); border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 14px; }
    .h1 { font-size: 20px; font-weight: 700; color: #f1f5f9; margin: 0 0 16px 0; }
    .p { font-size: 14px; line-height: 1.6; color: #94a3b8; margin: 14px 0; }
    .username-box { background: #020617; border: 2px dashed #06b6d4; border-radius: 14px; padding: 20px; text-align: center; margin: 24px 0; }
    .username-text { font-size: 28px; font-weight: 800; color: #38bdf8; font-family: monospace; letter-spacing: 1px; }
    .note { background: rgba(14, 116, 144, 0.1); border-left: 3px solid #06b6d4; padding: 12px 16px; border-radius: 0 8px 8px 0; margin: 20px 0; }
    .note-text { font-size: 12px; color: #cbd5e1; margin: 0; line-height: 1.5; }
    .footer { background: #090d16; padding: 20px 24px; text-align: center; font-size: 11px; color: #475569; border-top: 1px solid #1e293b; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo-text">MINDO</div>
      <div class="tagline">"Understand Minds, Connect Hearts."</div>
    </div>
    <div class="content">
      <div class="badge">Account Recovery</div>
      <h1 class="h1">Your Registered Username</h1>
      <p class="p">${greetingName}</p>
      <p class="p">You requested a reminder of your MINDO account username. Here is the registered username associated with this email address:</p>
      
      <div class="username-box">
        <div class="username-text">@${username}</div>
      </div>

      <div class="note">
        <p class="note-text">
          💡 <strong>Quick Sign-In Tip:</strong> You can log in to MINDO using either your unique <strong>@${username}</strong> or your registered email address <strong>${cleanTo}</strong>.
        </p>
      </div>

      <p class="p" style="font-size: 12px; color: #64748b; margin-top: 20px;">
        🔒 If you did not request this reminder, please ensure your email account is secure. No changes were made to your MINDO account.
      </p>
    </div>
    <div class="footer">
      MINDO — Private, Mindful Cross-Platform Messaging Sanctuary<br>
      Automated Security Notification · Please do not reply directly to this email.
    </div>
  </div>
</body>
</html>
    `;

    const textContent = `MINDO — Understand Minds, Connect Hearts.\n\nAccount Recovery: Your Registered Username\n\n${greetingName}\nYour registered MINDO username is: @${username}\n\nYou can sign in using either @${username} or ${cleanTo}.\n\nIf you did not request this, please ignore this email.`;

    const info = await this.dispatchMail({
      from: fromAddress,
      to: cleanTo,
      subject: `Your MINDO username is @${username}`,
      text: textContent,
      html: htmlContent,
    });

    const maskedRecipient = cleanTo.replace(/(?<=.).(?=.*@)/g, '*');
    console.log(`[MINDO Email Service] Forgot username email dispatched to ${maskedRecipient} (MessageId: ${info.messageId})`);

    return {
      success: true,
      messageId: info.messageId,
    };
  }
}

export const emailService = new BackendEmailService();
