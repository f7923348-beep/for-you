'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// ---------------------------------------------------------------------------
// Load local .env file (without overriding real environment variables)
// ---------------------------------------------------------------------------
function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1);
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}
loadDotEnv();

// ---------------------------------------------------------------------------
// Configuration (secrets read strictly from environment variables)
// ---------------------------------------------------------------------------
const PORT = Number(process.env.PORT || 8000);
const TIMEZONE = 'Asia/Kolkata';
const BIRTHDAY_MONTH = 1; // January
const BIRTHDAY_DAY = 17;
const ALLOW_TEST_CLOCK = process.env.ALLOW_TEST_CLOCK === '1' && process.env.NODE_ENV !== 'production';

const NORMAL_PASSWORD = process.env.NORMAL_ENTRY_PASSWORD || '';
const NORMAL_PASSWORD_ALT = process.env.NORMAL_ENTRY_PASSWORD_ALT || '';
const OVERRIDE_PASSWORD = process.env.CLOCK_OVERRIDE_PASSWORD || '';
const OVERRIDE_PASSWORD_ALT = process.env.CLOCK_OVERRIDE_PASSWORD_ALT || '';

const SESSION_SECRET = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
  ? process.env.SESSION_SECRET
  : crypto.randomBytes(32).toString('hex');

const SESSION_COOKIE = 'ayesha_session';
const OVERRIDE_ASSET_TTL_MS = 30 * 60 * 1000; // 30 minutes max for one loaded early-access page
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_FAILURES = 8;

const GATE_DIR = path.resolve(__dirname, 'gate');
const PROTECTED_DIR = path.resolve(__dirname, 'protected');

if (!NORMAL_PASSWORD || !OVERRIDE_PASSWORD) {
  console.warn('[warn] NORMAL_ENTRY_PASSWORD or CLOCK_OVERRIDE_PASSWORD is not set in environment.');
}
if (!process.env.SESSION_SECRET) {
  console.warn('[warn] SESSION_SECRET not set; using ephemeral per-process secret.');
}

// ---------------------------------------------------------------------------
// Canonical IANA timezone calculation (Asia/Kolkata — NO fixed UTC offset!)
// ---------------------------------------------------------------------------
const tzFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

function getZonedParts(epochMs) {
  const parts = tzFormatter.formatToParts(new Date(epochMs));
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second
  };
}

// Convert a wall-clock date/time in Asia/Kolkata to exact UTC epoch milliseconds
// using iterative offset refinement against Intl.DateTimeFormat.
function zonedTimeToEpochMs(year, month, day, hour = 0, minute = 0, second = 0) {
  const targetUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = targetUtc;
  for (let i = 0; i < 4; i++) {
    const zp = getZonedParts(guess);
    const asUtc = Date.UTC(zp.year, zp.month - 1, zp.day, zp.hour, zp.minute, zp.second);
    const diff = targetUtc - asUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

function getBirthdayStatus(nowMs) {
  const zp = getZonedParts(nowMs);
  const startThisYear = zonedTimeToEpochMs(zp.year, BIRTHDAY_MONTH, BIRTHDAY_DAY, 0, 0, 0);
  const endThisYear = zonedTimeToEpochMs(zp.year, BIRTHDAY_MONTH, BIRTHDAY_DAY + 1, 0, 0, 0);
  const eligible = nowMs >= startThisYear && nowMs < endThisYear;

  let nextStartMs;
  if (nowMs < startThisYear) {
    nextStartMs = startThisYear;
  } else if (eligible) {
    nextStartMs = zonedTimeToEpochMs(zp.year + 1, BIRTHDAY_MONTH, BIRTHDAY_DAY, 0, 0, 0);
  } else {
    nextStartMs = zonedTimeToEpochMs(zp.year + 1, BIRTHDAY_MONTH, BIRTHDAY_DAY, 0, 0, 0);
  }

  return {
    timezone: TIMEZONE,
    serverNowMs: nowMs,
    eligible,
    birthdayStartMs: startThisYear,
    birthdayEndMs: endThisYear,
    nextBirthdayMs: nextStartMs,
    msUntilBirthday: eligible ? 0 : Math.max(0, nextStartMs - nowMs),
    zonedNow: zp
  };
}

function getNowMs(reqUrl) {
  if (ALLOW_TEST_CLOCK) {
    if (reqUrl) {
      const testParam = reqUrl.searchParams.get('__testNow');
      if (testParam) {
        const parsed = Date.parse(testParam);
        if (Number.isFinite(parsed)) return parsed;
      }
    }
    if (process.env.TEST_NOW_ISO) {
      const parsed = Date.parse(process.env.TEST_NOW_ISO);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return Date.now();
}

// ---------------------------------------------------------------------------
// Constant-time secret verification & rate limiting
// ---------------------------------------------------------------------------
function sha256(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest();
}

function safeEqual(input, expected) {
  if (!expected || typeof input !== 'string' || input.length === 0) return false;
  return crypto.timingSafeEqual(sha256(input), sha256(expected));
}

function verifyNormalPassword(input) {
  if (safeEqual(input, NORMAL_PASSWORD)) return true;
  if (NORMAL_PASSWORD_ALT && safeEqual(input, NORMAL_PASSWORD_ALT)) return true;
  return false;
}

function verifyOverridePassword(input) {
  if (safeEqual(input, OVERRIDE_PASSWORD)) return true;
  if (OVERRIDE_PASSWORD_ALT && safeEqual(input, OVERRIDE_PASSWORD_ALT)) return true;
  return false;
}

const failureLog = new Map(); // ip -> number[] timestamps

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function isRateLimited(ip) {
  const now = Date.now();
  const list = (failureLog.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  failureLog.set(ip, list);
  return list.length >= RATE_MAX_FAILURES;
}

function recordFailure(ip) {
  const now = Date.now();
  const list = (failureLog.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  list.push(now);
  failureLog.set(ip, list);
}

function clearFailures(ip) {
  failureLog.delete(ip);
}

// ---------------------------------------------------------------------------
// Signed HttpOnly session cookies & one-time override HTML entry tickets
// ---------------------------------------------------------------------------
const overrideEntries = new Map(); // entryId -> { consumed, assetId, expiresAt }
const overrideAssets = new Map();  // assetId -> expiresAt

function pruneSessions() {
  const now = Date.now();
  for (const [k, v] of overrideEntries) {
    if (now > v.expiresAt) overrideEntries.delete(k);
  }
  for (const [k, exp] of overrideAssets) {
    if (now > exp) overrideAssets.delete(k);
  }
  for (const [ip, list] of failureLog) {
    const recent = list.filter((ts) => now - ts < RATE_WINDOW_MS);
    if (recent.length === 0) failureLog.delete(ip);
    else failureLog.set(ip, recent);
  }
}
setInterval(pruneSessions, 5 * 60 * 1000).unref();

function signPayload(payloadObj) {
  const data = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const data = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const obj = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!obj || typeof obj !== 'object') return null;
    if (typeof obj.exp === 'number' && Date.now() > obj.exp) return null;
    return obj;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const raw = req.headers.cookie;
  const out = {};
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function isHttpsRequest(req) {
  if (process.env.NODE_ENV === 'production') return true;
  if (req.socket && req.socket.encrypted) return true;
  const proto = req.headers['x-forwarded-proto'];
  return typeof proto === 'string' && proto.split(',')[0].trim() === 'https';
}

function buildCookie(name, value, req, maxAgeSec) {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (typeof maxAgeSec === 'number') attrs.push(`Max-Age=${maxAgeSec}`);
  if (isHttpsRequest(req)) attrs.push('Secure');
  return attrs.join('; ');
}

function getSession(req) {
  const cookies = parseCookies(req);
  return verifyToken(cookies[SESSION_COOKIE]);
}

function hasValidAssetAccess(session, bday) {
  if (!session) return false;
  if (session.mode === 'normal') {
    return bday.eligible === true;
  }
  if (session.mode === 'override' && session.assetId) {
    const exp = overrideAssets.get(session.assetId);
    return typeof exp === 'number' && Date.now() <= exp;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Response & static file helpers (with HTTP Range 206 support)
// ---------------------------------------------------------------------------
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.bin': 'application/octet-stream',
  '.ico': 'image/x-icon'
};

function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  applySecurityHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.writeHead(statusCode);
  res.end(JSON.stringify(payload));
}

function redirect(res, location, extraHeaders = {}) {
  applySecurityHeaders(res);
  res.setHeader('Location', location);
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.writeHead(302);
  res.end();
}

function resolveSafe(baseDir, relPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(relPath);
  } catch {
    return null;
  }
  const cleaned = decoded.replace(/^\/+/, '');
  const full = path.resolve(baseDir, cleaned);
  if (full !== baseDir && !full.startsWith(baseDir + path.sep)) return null;
  return full;
}

function streamFile(req, res, filePath, overrideHeaders = {}) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    applySecurityHeaders(res);
    const ext = path.extname(filePath).toLowerCase();
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    for (const [k, v] of Object.entries(overrideHeaders)) res.setHeader(k, v);

    const range = req.headers.range;
    if (range && range.startsWith('bytes=')) {
      const [startStr, endStr] = range.slice(6).split('-');
      let start;
      let end;
      if (startStr === '' && endStr) {
        const suffix = Number(endStr);
        if (!Number.isInteger(suffix) || suffix <= 0) {
          res.setHeader('Content-Range', `bytes */${stat.size}`);
          res.writeHead(416);
          res.end();
          return;
        }
        start = Math.max(0, stat.size - suffix);
        end = stat.size - 1;
      } else {
        start = startStr === '' ? NaN : Number(startStr);
        end = endStr ? Number(endStr) : stat.size - 1;
      }
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end >= stat.size || start > end) {
        res.setHeader('Content-Range', `bytes */${stat.size}`);
        res.writeHead(416);
        res.end();
        return;
      }
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      res.writeHead(206);
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(stat.size));
    res.writeHead(200);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

function readJsonBody(req, maxBytes = 4096) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

// ---------------------------------------------------------------------------
// HTTP Request Router
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  let reqUrl;
  try {
    reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  } catch {
    return sendJson(res, 400, { error: 'Bad request' });
  }
  const pathname = reqUrl.pathname;
  const nowMs = getNowMs(reqUrl);
  const bday = getBirthdayStatus(nowMs);
  const session = getSession(req);

  // Health check for Render / hosting
  if (pathname === '/healthz') {
    return sendJson(res, 200, { ok: true });
  }

  // API: Trusted server status (never exposes passwords or protected data)
  if (pathname === '/api/status' && req.method === 'GET') {
    const canEnter = hasValidAssetAccess(session, bday);
    return sendJson(res, 200, {
      ...bday,
      authenticated: !!(session && (session.mode === 'normal' || session.mode === 'override' || session.mode === 'gate')),
      sessionMode: session ? session.mode : null,
      authorized: !!(canEnter && (session.mode !== 'override' || (overrideEntries.get(session.entryId) && !overrideEntries.get(session.entryId).consumed))),
      earlyAccess: !!(session && session.mode === 'override')
    });
  }

  // API: Authenticate (Mode 1 = Normal Entry, Mode 2 = Break Down Clock)
  if (pathname === '/api/auth' && req.method === 'POST') {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      return sendJson(res, 429, {
        ok: false,
        error: 'Too many attempts. Please wait a minute and try again.'
      });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Invalid request.' });
    }

    const mode = body.mode === 'override' ? 'override' : 'normal';
    const password = typeof body.password === 'string' ? body.password : '';

    if (password.length === 0) {
      return sendJson(res, 400, { ok: false, error: 'Please enter the passphrase.' });
    }

    if (mode === 'normal') {
      if (!verifyNormalPassword(password)) {
        recordFailure(ip);
        return sendJson(res, 401, {
          ok: false,
          error: 'That passphrase doesn’t seem right. Please try again.'
        });
      }
      clearFailures(ip);

      // Normal entry NEVER bypasses the birthday schedule!
      const token = signPayload({
        mode: 'normal',
        exp: Date.now() + 24 * 60 * 60 * 1000
      });
      const cookie = buildCookie(SESSION_COOKIE, token, req, 24 * 60 * 60);
      return sendJson(res, 200, {
        ok: true,
        mode: 'normal',
        ...bday,
        authorized: bday.eligible,
        earlyAccess: false,
        redirectUrl: bday.eligible ? '/universe' : null
      }, { 'Set-Cookie': cookie });
    }

    // Explicit separate Mode 2 — Break Down Clock override
    if (!verifyOverridePassword(password)) {
      recordFailure(ip);
      return sendJson(res, 401, {
        ok: false,
        error: 'That override passphrase doesn’t seem right. Please try again.'
      });
    }
    clearFailures(ip);

    const entryId = crypto.randomBytes(24).toString('hex');
    const assetId = crypto.randomBytes(24).toString('hex');
    const assetExp = Date.now() + OVERRIDE_ASSET_TTL_MS;
    overrideEntries.set(entryId, { consumed: false, assetId, expiresAt: Date.now() + 5 * 60 * 1000 });
    overrideAssets.set(assetId, assetExp);

    const token = signPayload({
      mode: 'override',
      entryId,
      assetId,
      exp: assetExp
    });
    // Session cookie (no Max-Age -> clears when browser closes; entryId is single-use -> refresh resets to gate!)
    const cookie = buildCookie(SESSION_COOKIE, token, req);
    return sendJson(res, 200, {
      ok: true,
      mode: 'override',
      ...bday,
      authorized: true,
      earlyAccess: true,
      redirectUrl: '/universe'
    }, { 'Set-Cookie': cookie });
  }

  // API: Logout / lock gate
  if (pathname === '/api/logout' && req.method === 'POST') {
    if (session && session.mode === 'override') {
      if (session.entryId) overrideEntries.delete(session.entryId);
      if (session.assetId) overrideAssets.delete(session.assetId);
    }
    const clearCookie = buildCookie(SESSION_COOKIE, '', req, 0);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearCookie });
  }

  // Public Gate assets (/ and /gate/*)
  if (pathname === '/' || pathname === '/index.html') {
    return streamFile(req, res, path.join(GATE_DIR, 'index.html'));
  }
  if (pathname.startsWith('/gate/')) {
    const target = resolveSafe(GATE_DIR, pathname.slice('/gate/'.length));
    if (!target) return sendJson(res, 403, { error: 'Forbidden' });
    return streamFile(req, res, target);
  }

  // Block raw /protected/* path traversal completely
  if (pathname === '/protected' || pathname.startsWith('/protected/')) {
    return sendJson(res, 403, { error: 'Forbidden' });
  }

  // Redirect trailing slash so relative URLs inside protected/index.html always resolve from /
  if (pathname === '/universe/') {
    return redirect(res, '/universe');
  }

  // Protected Birthday Universe HTML entry (/universe)
  if (pathname === '/universe') {
    if (!session) {
      return redirect(res, '/');
    }

    let isEarlyAccess = false;
    if (session.mode === 'normal') {
      if (!bday.eligible) {
        return redirect(res, '/');
      }
    } else if (session.mode === 'override') {
      const ticket = overrideEntries.get(session.entryId);
      if (!ticket || ticket.consumed || Date.now() > ticket.expiresAt) {
        // Refresh, Back/Forward, or direct re-entry restores the normal countdown gate!
        return redirect(res, '/', {
          'Set-Cookie': buildCookie(SESSION_COOKIE, '', req, 0)
        });
      }
      ticket.consumed = true;
      isEarlyAccess = true;
    } else {
      return redirect(res, '/');
    }

    const htmlPath = path.join(PROTECTED_DIR, 'index.html');
    fs.readFile(htmlPath, 'utf8', (err, html) => {
      if (err) return sendJson(res, 500, { error: 'Failed to load universe.' });
      const injected = isEarlyAccess
        ? html.replace('<body', '<body data-early-access="true"')
        : html;
      applySecurityHeaders(res);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.writeHead(200);
      res.end(injected);
    });
    return;
  }

  // Public theme song (/assets/B'Day.mp3) so music plays whenever the website opens
  // All other files under /assets/ (including /assets/vault/*.bin) remain strictly protected.
  let decodedPath = '';
  try {
    decodedPath = decodeURIComponent(pathname).toLowerCase();
  } catch {
    decodedPath = '';
  }
  if ((req.method === 'GET' || req.method === 'HEAD') && decodedPath === "/assets/b'day.mp3") {
    return streamFile(req, res, path.join(PROTECTED_DIR, 'assets', "B'Day.mp3"));
  }

  // Protected application assets (/styles.css, /wallpaper.js, /assets/vault/*.bin, /garden/*)
  const assetPrefixes = [
    '/styles.css', '/memory-styles.css', '/portrait-data.js', '/wallpaper.js',
    '/type-garden.js', '/galaxy.js', '/memory-vault.js', '/memory-data.js',
    '/memory-decoder.js', '/memory-controller.js', '/golden-bloom.js',
    '/audio-controller.js', '/assets/', '/garden/'
  ];
  const isProtectedAsset = assetPrefixes.some((p) => pathname === p || pathname.startsWith(p));
  if (isProtectedAsset) {
    if (!hasValidAssetAccess(session, bday)) {
      return sendJson(res, 401, { error: 'Unauthorized' });
    }
    const target = resolveSafe(PROTECTED_DIR, pathname);
    if (!target) return sendJson(res, 403, { error: 'Forbidden' });
    return streamFile(req, res, target);
  }

  // Any unknown route redirects cleanly to the Sunflower Countdown Gate
  if (req.method === 'GET') {
    return redirect(res, '/');
  }
  return sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`Ayesha Birthday Gate server listening on http://localhost:${PORT}`);
});
