// =========================================================================
// TATWEER SAS ENTERPRISE CYBERSECURITY SHIELD (SQLi, XSS, Brute-Force, CSP)
// =========================================================================
import { createHmac, createHash, timingSafeEqual, randomBytes } from 'crypto';

// -------- Signed session tokens (HMAC-SHA256, no external deps) --------
// AUTH_SECRET must be set in the Vercel project env. As a fallback the
// BLOB_READ_WRITE_TOKEN is used so a single required secret is enough.
function sessionSecret() {
  return process.env.AUTH_SECRET || process.env.BLOB_READ_WRITE_TOKEN || '';
}

export function issueSession(payload, ttlMs = 30 * 24 * 60 * 60 * 1000) {
  const body = { ...payload, exp: Date.now() + ttlMs };
  const data = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = createHmac('sha256', sessionSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySession(token) {
  try {
    if (!token || !sessionSecret()) return null;
    const [data, sig] = String(token).split('.');
    if (!data || !sig) return null;
    const expected = createHmac('sha256', sessionSecret()).update(data).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const body = JSON.parse(Buffer.from(data, 'base64url').toString());
    if (!body.exp || Date.now() > body.exp) return null;
    return body;
  } catch {
    return null;
  }
}

export function safeCompare(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  if (x.length !== y.length) return false;
  return timingSafeEqual(x, y);
}

export function hashOtp(code) {
  return createHash('sha256').update(String(code)).digest('hex');
}

export function generateOtp() {
  // Cryptographically random 6-digit code
  return (randomBytes(4).readUInt32BE(0) % 900000 + 100000).toString();
}

// Wrap the SQLi probe input decoding so malformed input cannot crash the handler

// Rate-limiting in-memory store for IP protection
const rateLimitMap = new Map();

/**
 * 1. HTTP Security Headers (OWASP Top 10 Standard)
 * Hardens responses against Clickjacking, MIME-sniffing, XSS, and unauthorized framing.
 */
export function setSecurityHeaders(res) {
  // Prevent browsers from MIME-sniffing a response away from declared content-type
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // Completely deny embedding inside iframes to prevent Clickjacking attacks
  res.setHeader('X-Frame-Options', 'DENY');

  // Enable browser XSS filtering
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // Control referrer information sent in HTTP requests
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Force HTTPS for all future requests (HSTS)
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');

  // Granular Content Security Policy
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self' https: data: blob: 'unsafe-inline' 'unsafe-eval'; " +
    "frame-ancestors 'none'; " +
    "object-src 'none'; " +
    "base-uri 'self';"
  );

  // Hardware permission policy (camera and geolocation allowed only for self)
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
}

/**
 * 2. Cross-Site Scripting (XSS) Sanitizer & HTML Entity Encoder
 * Strips executable script tags, event handlers (onload, onerror), and encodes HTML characters.
 */
export function sanitizeString(val) {
  if (typeof val !== 'string') return val;

  // 1. Strip javascript: and vbscript: URIs
  let cleaned = val.replace(/(javascript|vbscript|data):/gi, '$1_safe:');

  // 2. Strip inline event handlers like onclick=, onerror=, onload=
  cleaned = cleaned.replace(/on\w+\s*=\s*["'][^"']*["']/gi, '');
  cleaned = cleaned.replace(/on\w+\s*=\s*[^\s>]+/gi, '');

  // 3. Strip <script>...</script> blocks
  cleaned = cleaned.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');

  // 4. Encode critical HTML characters into secure HTML entities
  cleaned = cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');

  return cleaned.trim();
}

/**
 * Recursively sanitizes any incoming payload (objects, arrays, strings)
 */
export function deepSanitize(input) {
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') return sanitizeString(input);
  if (Array.isArray(input)) return input.map(deepSanitize);
  if (typeof input === 'object') {
    const sanitizedObj = {};
    for (const [key, value] of Object.entries(input)) {
      // Passwords shouldn't be HTML entity encoded to preserve user's literal password characters,
      // but they are strictly isolated from any SQL query evaluation.
      if (key.toLowerCase().includes('password') || key.toLowerCase().includes('pass')) {
        sanitizedObj[key] = typeof value === 'string' ? value.trim() : value;
      } else {
        sanitizedObj[key] = deepSanitize(value);
      }
    }
    return sanitizedObj;
  }
  return input;
}

/**
 * 3. SQL Injection (SQLi) Detection & Defense Engine
 * Identifies malicious SQL syntax injection patterns in authentication & search fields.
 */
const SQLI_PATTERNS = [
  /(\b(SELECT|UNION|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|EXEC|DECLARE)\b)/i,
  /('|\b)(OR|AND)\s+['"]?\w+['"]?\s*=\s*['"]?\w+/i,
  /--/,
  /\/\*/,
  /;\s*(DROP|SELECT|DELETE|UPDATE)/i,
  /UNION(\s+ALL)?\s+SELECT/i,
  /'\s*OR\s*'1'\s*=\s*'1/i,
  /"\s*OR\s*"1"\s*=\s*"1/i,
];

export function detectSqlInjection(input) {
  if (typeof input !== 'string') return false;
  let decoded = '';
  try { decoded = decodeURIComponent(input); } catch { decoded = ''; }
  return SQLI_PATTERNS.some(regex => regex.test(input) || (decoded && regex.test(decoded)));
}

/**
 * 4. Brute-Force & Credential Stuffing Rate Limiter
 * Limits requests per IP within a sliding time window.
 */
export function checkRateLimit(ip, maxRequests = 15, windowMs = 60000) {
  const now = Date.now();
  const clientKey = ip || 'unknown_ip';

  const record = rateLimitMap.get(clientKey);
  if (!record) {
    rateLimitMap.set(clientKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }

  if (now > record.resetAt) {
    record.count = 1;
    record.resetAt = now + windowMs;
    return { allowed: true, remaining: maxRequests - 1 };
  }

  record.count += 1;
  if (record.count > maxRequests) {
    const retryAfterSec = Math.ceil((record.resetAt - now) / 1000);
    return { allowed: false, retryAfterSec };
  }

  return { allowed: true, remaining: maxRequests - record.count };
}
