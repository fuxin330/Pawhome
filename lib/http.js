import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

export class HttpError extends Error {
  constructor(status, message, code = 'ERROR', details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

export function ok(res, data = null, message = 'ok', status = 200) {
  sendJson(res, status, { ok: true, message, data });
}

export function fail(res, status, message, code = 'ERROR', details = null) {
  sendJson(res, status, { ok: false, message, code, details });
}

export async function readBody(req, limit = 6 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, '请求体过大（最大 6MB）', 'PAYLOAD_TOO_LARGE');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  const raw = Buffer.concat(chunks).toString('utf8');
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, '请求体不是合法 JSON', 'BAD_JSON');
  }
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

export function setCookie(res, name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path || '/'}`);
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
  if (options.httpOnly !== false) parts.push('HttpOnly');
  parts.push(`SameSite=${options.sameSite || 'Lax'}`);
  if (options.secure) parts.push('Secure');
  const prior = res.getHeader('Set-Cookie');
  const list = prior ? (Array.isArray(prior) ? prior : [prior]) : [];
  list.push(parts.join('; '));
  res.setHeader('Set-Cookie', list);
}

export function clearCookie(res, name) {
  setCookie(res, name, '', { maxAge: 0 });
}

export function requireString(value, name, { min = 1, max = 2000 } = {}) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (s.length < min) throw new HttpError(400, `${name}不能为空`, 'VALIDATION_ERROR', { field: name });
  if (s.length > max) throw new HttpError(400, `${name}不能超过 ${max} 个字符`, 'VALIDATION_ERROR', { field: name });
  return s;
}

export function optionalString(value, name, { max = 2000 } = {}) {
  if (value === undefined || value === null) return '';
  const s = String(value).trim();
  if (s.length > max) throw new HttpError(400, `${name}不能超过 ${max} 个字符`, 'VALIDATION_ERROR', { field: name });
  return s;
}

export function requireEnum(value, allowed, name) {
  if (!allowed.includes(value)) {
    throw new HttpError(400, `${name}取值不合法`, 'VALIDATION_ERROR', { field: name, allowed });
  }
  return value;
}

export function numberParam(value, fallback, { min = 0, max = 100000 } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

export function parsePage(query) {
  const page = Math.max(1, Number(query.get('page') || 1) || 1);
  const size = Math.min(50, Math.max(1, Number(query.get('size') || 9) || 9));
  return { page, size, offset: (page - 1) * size };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export async function serveFile(res, root, relativePath) {
  const clean = normalize(relativePath).replace(/^(\.\.[/\\])+/, '');
  const target = join(root, clean);
  if (!target.startsWith(normalize(root))) return false;
  try {
    const info = await stat(target);
    if (!info.isFile()) return false;
    const ext = extname(target).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': ['.html', '.js', '.css'].includes(ext) ? 'no-cache' : 'public, max-age=3600',
    });
    createReadStream(target).pipe(res);
    return true;
  } catch {
    return false;
  }
}
