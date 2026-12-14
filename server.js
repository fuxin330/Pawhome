import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize } from 'node:path';
import { createDb, seedDatabase } from './db.js';
import { handleApi } from './api.js';
import { HttpError, fail, parseCookies, setCookie, readBody, serveFile } from './lib/http.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(ROOT, 'public');
const DATA_DIR = join(ROOT, 'data');
const DB_PATH = process.env.DB_PATH || join(DATA_DIR, 'app.db');
const PORT = Number(process.env.PORT || 4318);
const HOST = process.env.HOST || '127.0.0.1';

const db = createDb(DB_PATH);
const seeded = seedDatabase(db);
if (seeded) console.log('[db] 已写入演示数据');

function getUser(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies.paw_session;
  if (!token) return { user: null, cookies };
  const row = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token=? AND s.expires_at>? AND u.status='ACTIVE'`).get(token, new Date().toISOString());
  return { user: row || null, cookies };
}

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "connect-src 'self'",
    "font-src 'self' data:",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '));
}

const server = http.createServer(async (req, res) => {
  securityHeaders(res);
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  try {
    if (pathname.startsWith('/api/')) {
      const { user, cookies } = getUser(req);
      let body = {};
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        body = await readBody(req, pathname === '/api/uploads' ? 8 * 1024 * 1024 : 1024 * 1024);
      }
      const result = await handleApi({
        req, res, url, pathname, query: url.searchParams, db, user, cookies, body, rootDir: ROOT,
      });
      if (pathname === '/api/auth/login' && result?.token) {
        setCookie(res, 'paw_session', result.token, { maxAge: 7 * 24 * 3600, httpOnly: true, sameSite: 'Lax' });
      }
      if (res.writableEnded) return;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: true, message: 'ok', data: result }));
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
      res.end('Method Not Allowed');
      return;
    }

    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname.startsWith('/uploads/')) {
      const rel = pathname.slice('/uploads/'.length);
      if (rel.includes('..')) { res.writeHead(400); res.end('Bad Request'); return; }
      const served = await serveFile(res, join(DATA_DIR, 'uploads'), normalize(rel));
      if (!served) { res.writeHead(404); res.end('Not Found'); }
      return;
    }

    const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (rel.startsWith('assets/') || rel === 'index.html' || rel === 'styles.css' || rel === 'app.js') {
      const served = await serveFile(res, PUBLIC_DIR, rel);
      if (served) return;
    }

    // SPA history/hash fallback: any non-file path returns the app shell.
    const served = await serveFile(res, PUBLIC_DIR, 'index.html');
    if (!served) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    }
  } catch (error) {
    if (res.writableEnded) return;
    if (error instanceof HttpError) {
      fail(res, error.status, error.message, error.code, error.details);
    } else {
      console.error('[server]', error);
      fail(res, 500, '服务器内部错误，请稍后重试', 'INTERNAL_ERROR');
    }
  }
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}`;
  console.log('');
  console.log('  爪伴 · 宠物领养与救助信息平台');
  console.log('  ------------------------------------------');
  console.log(`  访问地址: ${url}`);
  console.log(`  数据库:   ${DB_PATH}`);
  console.log('  演示账号: admin / Admin@123       (管理员)');
  console.log('            rescue / Rescue@123     (救助机构)');
  console.log('            adopter / Adopter@123   (领养人)');
  console.log('  按 Ctrl+C 停止服务');
  console.log('');
});

function shutdown() {
  console.log('\n[server] 正在关闭...');
  server.close(() => {
    try { db.close(); } catch { /* ignore */ }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
