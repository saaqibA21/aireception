const buckets = new Map();

export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.path !== '/meet-bot.html') {
    res.setHeader('X-Frame-Options', 'DENY');
  }
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  next();
}

export function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function createRateLimiter({ windowMs, maxRequests, keyPrefix }) {
  return (req, res, next) => {
    const ip = getClientIp(req);
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    let timestamps = buckets.get(key) || [];
    timestamps = timestamps.filter((t) => t > cutoff);

    if (timestamps.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        success: false,
        error: `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
      });
    }

    timestamps.push(now);
    buckets.set(key, timestamps);

    // Prevent unbounded memory growth
    if (buckets.size > 5000) {
      for (const [k, list] of buckets.entries()) {
        if (!list.length || list[list.length - 1] <= cutoff) {
          buckets.delete(k);
        }
      }
    }

    return next();
  };
}

function getAllowedHosts(req) {
  const hosts = new Set();
  const hostHeader = req.headers.host;
  if (hostHeader) hosts.add(hostHeader.toLowerCase());
  if (process.env.VERCEL_URL) hosts.add(process.env.VERCEL_URL.toLowerCase());
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    hosts.add(process.env.VERCEL_PROJECT_PRODUCTION_URL.toLowerCase());
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const entry of process.env.ALLOWED_ORIGINS.split(',')) {
      const cleaned = entry.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (cleaned) hosts.add(cleaned);
    }
  }
  return hosts;
}

export function requireSameOrigin(req, res, next) {
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const allowedHosts = getAllowedHosts(req);

  const checkUrlHost = (rawUrl) => {
    try {
      const u = new URL(rawUrl);
      return allowedHosts.has(u.host.toLowerCase());
    } catch {
      return false;
    }
  };

  if (origin) {
    if (!checkUrlHost(origin)) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: cross-origin access to this endpoint is not allowed.',
      });
    }
    return next();
  }

  if (referer) {
    if (!checkUrlHost(referer)) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: invalid referer.',
      });
    }
    return next();
  }

  // In deployed production (Vercel), require Origin or Referer on token/write routes
  const isLocalHost =
    req.headers.host?.startsWith('localhost:') ||
    req.headers.host?.startsWith('127.0.0.1:') ||
    process.env.NODE_ENV === 'test';

  if (process.env.VERCEL === '1' && !isLocalHost) {
    return res.status(403).json({
      success: false,
      error: 'Forbidden: browser Origin header required.',
    });
  }

  return next();
}

export function sanitizeText(value, maxLen = 160) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLen);
}
