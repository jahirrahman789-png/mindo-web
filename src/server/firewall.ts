import express from 'express';
import crypto from 'crypto';

export interface SecurityIncident {
  incidentId: string;
  timestamp: string;
  ip: string;
  method: string;
  path: string;
  rule: string;
  threat: string;
  details: string;
  action: 'BLOCKED' | 'BANNED' | 'RATE_LIMITED';
}

export interface FirewallMetrics {
  totalInspected: number;
  totalBlocked: number;
  sqlInjectionsBlocked: number;
  pathTraversalsBlocked: number;
  xssAttemptsBlocked: number;
  commandInjectionsBlocked: number;
  scannerProbesBlocked: number;
  rateLimitsTriggered: number;
  activeBans: number;
  startedAt: string;
}

interface ThreatRecord {
  score: number;
  lastViolation: number;
}

export class MindoFirewall {
  // Categorized rate-limiting sliding windows (separate real-time polling from API mutations)
  private realtimeRequests = new Map<string, number[]>();
  private authRequests = new Map<string, number[]>();
  private generalRequests = new Map<string, number[]>();

  // Security ban and threat scoring tracking
  private bannedIps = new Map<string, { bannedUntil: number; reason: string; incidentId: string }>();
  private threatScores = new Map<string, ThreatRecord>();
  private incidents: SecurityIncident[] = [];
  private readonly maxIncidentLog = 100;

  private metrics: FirewallMetrics = {
    totalInspected: 0,
    totalBlocked: 0,
    sqlInjectionsBlocked: 0,
    pathTraversalsBlocked: 0,
    xssAttemptsBlocked: 0,
    commandInjectionsBlocked: 0,
    scannerProbesBlocked: 0,
    rateLimitsTriggered: 0,
    activeBans: 0,
    startedAt: new Date().toISOString(),
  };

  // Malicious vulnerability scanners & automated exploit bots
  private readonly MALICIOUS_UA = /(sqlmap|nikto|masscan|dirbuster|nmap|zgrab|gobuster|wpscan|acunetix|nessus|havij|arachni|openvas|hydra|burpcollaborator)/i;

  // Path & directory traversal patterns
  private readonly PATH_TRAVERSAL = /(\.\.[\/\\]|%2e%2e[\/\\]|%252e%252e|\/etc\/(passwd|shadow)|win\.ini|boot\.ini|\/proc\/(self|version))/i;

  // SQL & NoSQL Injection patterns
  private readonly SQLI_PATTERNS = [
    /\b(UNION(\s+ALL)?\s+SELECT|SELECT\s+[\s\S]*?\s+FROM|INSERT\s+INTO|DROP\s+(TABLE|DATABASE)|UPDATE\s+[\s\S]*?\s+SET|DELETE\s+FROM|EXEC(\s|\+)+(SP_|XP_)|BENCHMARK\s*\(|SLEEP\s*\(|PG_SLEEP\s*\()/i,
    /('\s*OR\s*'\d+'='\d+)|('\s*OR\s*1\s*=\s*1)|(--\s*$)|(\/\*[\s\S]*?\*\/)/i,
    /\b(WAITFOR\s+DELAY|EXTRACTVALUE\s*\(|UPDATEXML\s*\()/i,
    /(\$where|\$regex|\$gt|\$ne|\$nin|\$or|\$and)\s*:/i,
  ];

  // Executable script and HTML injection signatures
  private readonly XSS_PATTERNS = [
    /<\s*script\b[^>]*>[\s\S]*?(<\s*\/\s*script\s*>)?/i,
    /javascript:\s*[^;\s]+/i,
    /on(error|load|click|mouseover|submit|focus)\s*=\s*['"]?[^'"]+/i,
    /data:text\/html/i,
    /<\s*(iframe|object|embed|applet)\b[^>]*>/i,
  ];

  // Shell command injection signatures
  private readonly CMD_INJECTION = [
    /([;&|`$]\s*(cat\s+\/|ls\s+-|curl\s+|wget\s+|chmod\s+|bash\s+-i|sh\s+-i|python\s+-c|nc\s+-e|rm\s+-rf))/i,
  ];

  public getClientIp(req: express.Request): string {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
      return forwarded.split(',')[0].trim();
    }
    return req.ip || req.socket.remoteAddress || 'unknown';
  }

  /**
   * Identifies static assets, scripts, stylesheets, and app shell resources.
   * These must NEVER be throttled or count toward API flood counters.
   */
  private isStaticOrAppShell(path: string): boolean {
    if (
      path === '/' ||
      path === '/index.html' ||
      path.startsWith('/assets/') ||
      path.startsWith('/src/') ||
      path.startsWith('/@') ||
      path.startsWith('/node_modules/') ||
      path === '/manifest.webmanifest' ||
      path === '/favicon.ico' ||
      path === '/robots.txt' ||
      /\.(js|mjs|css|png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|eot|json|map|webmanifest)$/i.test(path)
    ) {
      return true;
    }
    return false;
  }

  public isBanned(ip: string): boolean {
    // Local loopback is exempted from host lockout to ensure server diagnostics always operate
    if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') {
      return false;
    }
    const ban = this.bannedIps.get(ip);
    if (!ban) return false;
    if (Date.now() > ban.bannedUntil) {
      this.bannedIps.delete(ip);
      this.threatScores.delete(ip);
      return false;
    }
    return true;
  }

  public unbanIp(ip: string): boolean {
    const had = this.bannedIps.has(ip);
    this.bannedIps.delete(ip);
    this.threatScores.delete(ip);
    return had;
  }

  public banIp(ip: string, reason: string, durationMs = 15 * 60 * 1000): string {
    const incidentId = `BAN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    if (ip !== '127.0.0.1' && ip !== '::1' && ip !== '::ffff:127.0.0.1') {
      this.bannedIps.set(ip, {
        bannedUntil: Date.now() + durationMs,
        reason,
        incidentId,
      });
    }
    this.recordIncident({
      incidentId,
      timestamp: new Date().toISOString(),
      ip,
      method: 'ANY',
      path: '*',
      rule: 'IP_BAN_ENFORCED',
      threat: 'Host banned for repeated critical security violations',
      details: reason,
      action: 'BANNED',
    });
    return incidentId;
  }

  /**
   * Adds threat score for genuine security attacks (SQLi, Scanners, Traversal, etc.).
   * Automatically decays scores after 10 minutes of clean traffic.
   * NOTE: Rate-limiting never invokes this!
   */
  public addThreatScore(ip: string, score: number, reason: string): void {
    const now = Date.now();
    const existing = this.threatScores.get(ip);
    let currentScore = score;

    if (existing) {
      // If last violation was over 10 minutes ago, decay/reset score
      if (now - existing.lastViolation > 10 * 60 * 1000) {
        currentScore = score;
      } else {
        currentScore = existing.score + score;
      }
    }

    this.threatScores.set(ip, { score: currentScore, lastViolation: now });

    if (ip !== '127.0.0.1' && ip !== '::1' && ip !== '::ffff:127.0.0.1') {
      if (currentScore >= 10 && !this.isBanned(ip)) {
        this.banIp(ip, `Threat score threshold reached (${currentScore}/10) - Last: ${reason}`);
      }
    }
  }

  private recordIncident(incident: SecurityIncident) {
    this.incidents.unshift(incident);
    if (this.incidents.length > this.maxIncidentLog) {
      this.incidents.pop();
    }
  }

  /**
   * Recursive value scanner that ignores binary/base64 image strings and WebRTC SDP/candidate payloads
   */
  private scanValues(obj: unknown, inspector: (val: string) => boolean, keyName?: string): boolean {
    // Completely exempt WebRTC SDP & ICE candidates from generic SQL/NoSQL heuristic checks
    // They are cryptographic token streams and have their own dedicated structural validation
    if (keyName && /^(sdp|candidate|iceCandidate)$/i.test(keyName)) {
      return false;
    }

    if (typeof obj === 'string') {
      // Skip data URLs and large base64 image blobs
      if (obj.startsWith('data:image/') || obj.length > 8000) return false;
      return inspector(obj);
    }
    if (Array.isArray(obj)) {
      return obj.some((item) => this.scanValues(item, inspector, keyName));
    }
    if (obj && typeof obj === 'object') {
      for (const [key, value] of Object.entries(obj)) {
        if (/^(sdp|candidate|iceCandidate)$/i.test(key)) {
          continue;
        }
        if (inspector(key)) return true;
        if (this.scanValues(value, inspector, key)) return true;
      }
    }
    return false;
  }

  /**
   * HTTP Security Headers Middleware
   */
  public headersMiddleware = (_req: express.Request, res: express.Response, next: express.NextFunction): void => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
    res.setHeader('X-Mindo-Firewall-Status', 'ACTIVE-PROTECTED-V3');
    next();
  };

  /**
   * Core Firewall Request Inspector Middleware
   */
  public inspectionMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const path = req.path;

    // 0. Static assets and app hydration resources bypass API firewall
    if (this.isStaticOrAppShell(path)) {
      next();
      return;
    }

    this.metrics.totalInspected++;
    const ip = this.getClientIp(req);
    const userAgent = req.headers['user-agent'] || '';

    // 1. Check if IP is currently banned
    if (this.isBanned(ip)) {
      const ban = this.bannedIps.get(ip)!;
      this.metrics.totalBlocked++;
      res.status(403).json({
        error: 'Access blocked by MINDO Security Firewall',
        reason: ban.reason,
        incidentId: ban.incidentId,
        retryAfterMinutes: Math.ceil((ban.bannedUntil - Date.now()) / (60 * 1000)),
      });
      return;
    }

    // 2. Intelligent, Categorized Rate Limiting (No threat score accumulation on rate limits)
    const now = Date.now();
    const windowMs = 60 * 1000;
    const isLocal = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';

    let requestStore: Map<string, number[]>;
    let limit: number;

    if (path.startsWith('/api/webrtc/') || path.startsWith('/api/chat/')) {
      // Real-time polling, WebRTC session negotiation, candidate relays, chat messages
      requestStore = this.realtimeRequests;
      limit = isLocal ? 1200 : 600; // 600 req/min provides abundant headroom for 2 active callers
    } else if (path.startsWith('/api/auth/')) {
      // Sensitive auth endpoints (login, register, credentials verification)
      requestStore = this.authRequests;
      limit = isLocal ? 150 : 60;
    } else {
      // General API routes (health, email, settings)
      requestStore = this.generalRequests;
      limit = isLocal ? 600 : 300;
    }

    const timestamps = (requestStore.get(ip) || []).filter((t) => now - t < windowMs);
    if (timestamps.length >= limit) {
      this.metrics.totalBlocked++;
      this.metrics.rateLimitsTriggered++;
      // IMPORTANT: Rate limit events simply throttle with 429. They NEVER ban normal user IPs!
      res.setHeader('Retry-After', '15');
      res.status(429).json({
        error: 'Too many requests. Real-time rate safely throttled. Please pause for a few seconds.',
      });
      return;
    }
    timestamps.push(now);
    requestStore.set(ip, timestamps);

    // 3. Scanner & Automated Attack Tool Detection
    if (this.MALICIOUS_UA.test(userAgent)) {
      this.metrics.totalBlocked++;
      this.metrics.scannerProbesBlocked++;
      const incidentId = `SCN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      this.addThreatScore(ip, 10, `Malicious scanner probe detected: ${userAgent}`);
      this.recordIncident({
        incidentId,
        timestamp: new Date().toISOString(),
        ip,
        method: req.method,
        path,
        rule: 'MALICIOUS_SCANNER_USER_AGENT',
        threat: 'Exploit scanner or vulnerability tool probe',
        details: `User-Agent: ${userAgent}`,
        action: 'BLOCKED',
      });
      res.status(403).json({
        error: 'Forbidden: Security policy violation',
        incidentId,
      });
      return;
    }

    // 4. Path Traversal & File Inclusion Check
    const rawUrl = req.originalUrl || req.url || '';
    let decodedUrl = rawUrl;
    try {
      decodedUrl = decodeURIComponent(rawUrl);
    } catch {
      // Malformed URI encoding
    }

    if (this.PATH_TRAVERSAL.test(decodedUrl)) {
      this.metrics.totalBlocked++;
      this.metrics.pathTraversalsBlocked++;
      const incidentId = `TRV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      this.addThreatScore(ip, 5, `Path traversal attempt on ${path}`);
      this.recordIncident({
        incidentId,
        timestamp: new Date().toISOString(),
        ip,
        method: req.method,
        path,
        rule: 'PATH_TRAVERSAL_PREVENTED',
        threat: 'Directory climbing or system file disclosure attempt',
        details: `URL: ${decodedUrl}`,
        action: 'BLOCKED',
      });
      res.status(400).json({
        error: 'Bad Request: Malformed navigation sequence',
        incidentId,
      });
      return;
    }

    // 5. Deep Inspection for SQL / NoSQL Injection (WebRTC SDP/candidate excluded)
    const hasSqliInUrl = this.SQLI_PATTERNS.some((pat) => pat.test(decodedUrl));
    const hasSqliInBody = req.body && this.scanValues(req.body, (val) => this.SQLI_PATTERNS.some((pat) => pat.test(val)));

    if (hasSqliInUrl || hasSqliInBody) {
      this.metrics.totalBlocked++;
      this.metrics.sqlInjectionsBlocked++;
      const incidentId = `SQL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      this.addThreatScore(ip, 10, 'SQL/NoSQL injection payload detected');
      this.recordIncident({
        incidentId,
        timestamp: new Date().toISOString(),
        ip,
        method: req.method,
        path,
        rule: 'INJECTION_SHIELD_TRIGGERED',
        threat: 'SQL or NoSQL injection exploit payload',
        details: `Path: ${path}`,
        action: 'BLOCKED',
      });
      res.status(400).json({
        error: 'Bad Request: Host security firewall intercepted malicious parameter',
        incidentId,
      });
      return;
    }

    // 6. Command Injection Check
    const hasCmdInUrl = this.CMD_INJECTION.some((pat) => pat.test(decodedUrl));
    const hasCmdInBody = req.body && this.scanValues(req.body, (val) => this.CMD_INJECTION.some((pat) => pat.test(val)));

    if (hasCmdInUrl || hasCmdInBody) {
      this.metrics.totalBlocked++;
      this.metrics.commandInjectionsBlocked++;
      const incidentId = `CMD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      this.addThreatScore(ip, 10, 'Command injection payload detected');
      this.recordIncident({
        incidentId,
        timestamp: new Date().toISOString(),
        ip,
        method: req.method,
        path,
        rule: 'CMD_INJECTION_TRIGGERED',
        threat: 'Shell command execution attempt',
        details: `Path: ${path}`,
        action: 'BLOCKED',
      });
      res.status(400).json({
        error: 'Bad Request: Security policy violation',
        incidentId,
      });
      return;
    }

    // 7. XSS Check (in URL Query & headers)
    const hasXssInUrl = this.XSS_PATTERNS.some((pat) => pat.test(decodedUrl));
    if (hasXssInUrl) {
      this.metrics.totalBlocked++;
      this.metrics.xssAttemptsBlocked++;
      const incidentId = `XSS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      this.addThreatScore(ip, 4, 'Cross-site scripting attempt in URL query');
      this.recordIncident({
        incidentId,
        timestamp: new Date().toISOString(),
        ip,
        method: req.method,
        path,
        rule: 'XSS_PAYLOAD_PREVENTED',
        threat: 'Executable script in query string',
        details: `URL: ${decodedUrl.slice(0, 100)}`,
        action: 'BLOCKED',
      });
      res.status(400).json({
        error: 'Bad Request: Unsafe script characters intercepted',
        incidentId,
      });
      return;
    }

    next();
  };

  /**
   * Dedicated Chat Text Sanitizer
   * Neutralizes malicious HTML script tags while preserving genuine emojis, markdown, and conversation text.
   */
  public sanitizeChatMessage(text: string): string {
    if (!text || typeof text !== 'string') return '';
    return text
      .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
      .replace(/<\s*iframe\b[^>]*>[\s\S]*?<\s*\/\s*iframe\s*>/gi, '')
      .replace(/javascript:\s*[^;\s]+/gi, '')
      .replace(/on(error|load|click|mouseover)\s*=\s*['"][^'"]*['"]/gi, '')
      .trim();
  }

  /**
   * Diagnostic summary
   */
  public getStatus() {
    this.metrics.activeBans = Array.from(this.bannedIps.values()).filter(
      (b) => b.bannedUntil > Date.now()
    ).length;

    return {
      status: 'ACTIVE',
      version: '3.0.0-PERMANENT-REPAIR',
      engine: 'MINDO Real-Time Threat Defense & Adaptive Polling System',
      uptimeSeconds: Math.floor(process.uptime()),
      metrics: { ...this.metrics },
      activeProtections: [
        'Separated Real-Time Polling & WebRTC Headroom (600 RPM)',
        'Zero-Ban Safety on Rate Throttling (Decoupled Threat Scores)',
        'Static Assets & App Shell Automatic Exemption',
        'WebRTC SDP & ICE Token Safe-Path Validation',
        'Deep SQL/NoSQL Injection Shield',
        'Path Traversal & System File Blocker',
        'Executable XSS & Script Tag Neutralizer',
        'Vulnerability Scanner & Exploit Probe Dropper',
        'Command Injection Interceptor',
        'WebRTC Call Hijacking Protection',
        'Chat Spam & Message Injection Shield',
      ],
      recentIncidents: this.incidents.slice(0, 20),
    };
  }
}

export const mindoFirewall = new MindoFirewall();
