/**
 * 个人主页 · 轻量后端（零依赖，仅 Node 内置模块）
 *
 * 职责：
 *   1) 托管静态站点（保持原有纯静态渲染，前端不依赖后端）
 *   2) 提供内容 API：站点文案 / 作品 / 荣誉 / 联系方式
 *   3) 提供留言板 API（公开读，管理员删除）
 *   4) 提供访问统计
 *   5) /admin 登录后管理上述内容
 *
 * 存储：data/*.json（原子写入），无需数据库
 * 鉴权：scrypt 口令 + HMAC 签名 Cookie（HttpOnly / SameSite=Strict）
 *
 * 启动：PORT=8787 node server.js
 * 首次启动会自动生成管理员口令，写入 data/admin-password.txt
 */

'use strict';

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const ROOT = __dirname;
const BUNDLED_DATA = path.join(ROOT, 'data');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';

/* 运行时数据目录：优先可写的位置（部署环境里项目目录常为只读） */
let DATA = BUNDLED_DATA;
let CONTENT_FILE = path.join(DATA, 'content.json');
let MESSAGES_FILE = path.join(DATA, 'messages.json');
let AUTH_FILE = path.join(DATA, 'auth.json');
let SECRET_FILE = path.join(DATA, 'secret.key');
let STATS_FILE = path.join(DATA, 'stats.json');

async function resolveDataDir() {
  const candidates = [process.env.DATA_DIR, BUNDLED_DATA, path.join(os.tmpdir(), 'portfolio-data')].filter(Boolean);
  let chosen = null;
  for (const dir of candidates) {
    try {
      await fsp.mkdir(dir, { recursive: true });
      const probe = path.join(dir, '.wtest');
      await fsp.writeFile(probe, '1');
      await fsp.unlink(probe);
      chosen = dir;
      break;
    } catch {
      /* 试下一个 */
    }
  }
  if (!chosen) {
    console.error('[警告] 没有可写的数据目录，写操作将失败');
    return;
  }
  DATA = chosen;
  CONTENT_FILE = path.join(DATA, 'content.json');
  MESSAGES_FILE = path.join(DATA, 'messages.json');
  AUTH_FILE = path.join(DATA, 'auth.json');
  SECRET_FILE = path.join(DATA, 'secret.key');
  STATS_FILE = path.join(DATA, 'stats.json');

  if (path.resolve(DATA) !== path.resolve(BUNDLED_DATA)) {
    for (const name of ['content.json', 'auth.json', 'messages.json', 'stats.json', 'secret.key']) {
      const dest = path.join(DATA, name);
      const src = path.join(BUNDLED_DATA, name);
      if (!fs.existsSync(dest) && fs.existsSync(src)) {
        try {
          await fsp.copyFile(src, dest);
        } catch {
          /* 忽略单个文件 */
        }
      }
    }
  }
  return DATA;
}

/* ---------------------------------------------------------------- 存储 */

async function ensureDirs() {
  await fsp.mkdir(DATA, { recursive: true });
}

async function readJSON(file, fallback) {
  try {
    const raw = await fsp.readFile(file, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

let writeQueue = Promise.resolve();
function writeJSON(file, value) {
  // 串行写入 + 先写临时文件再 rename，避免半截文件
  writeQueue = writeQueue.then(async () => {
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
    await fsp.rename(tmp, file);
  });
  return writeQueue;
}

/* ---------------------------------------------------------------- 鉴权 */

let secret = '';
let auth = { salt: '', hash: '' };

function scrypt(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = await scrypt(password, salt);
  return { salt, hash: key.toString('hex') };
}

async function verifyPassword(password) {
  if (!auth.salt || !auth.hash) return false;
  const key = await scrypt(password, auth.salt);
  const stored = Buffer.from(auth.hash, 'hex');
  return key.length === stored.length && crypto.timingSafeEqual(key, stored);
}

function sign(payload) {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

function issueToken(ttlMs = 7 * 24 * 3600 * 1000) {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + ttlMs, v: 1 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token) {
  if (!token || token.indexOf('.') < 0) return false;
  const [payload, sig] = token.split('.');
  const expect = sign(payload);
  if (sig.length !== expect.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.exp > Date.now();
  } catch {
    return false;
  }
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx < 0) return;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return out;
}

function isAdmin(req) {
  return verifyToken(parseCookies(req)['pt_admin']);
}

/* 登录失败限流：每 IP 10 分钟内最多 5 次 */
const loginFails = new Map();
function loginBlocked(ip) {
  const rec = loginFails.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.first > 10 * 60 * 1000) {
    loginFails.delete(ip);
    return false;
  }
  return rec.count >= 5;
}
function noteLoginFail(ip) {
  const rec = loginFails.get(ip);
  if (!rec) loginFails.set(ip, { count: 1, first: Date.now() });
  else rec.count += 1;
}

/* ---------------------------------------------------------------- 工具 */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.csv': 'text/csv; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req, limit = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('invalid json'));
      }
    });
    req.on('error', reject);
  });
}

function sameOrigin(req) {
  // 现代浏览器对 fetch/XHR 一定会带 Sec-Fetch-Site，代理后依然可靠
  const sfs = req.headers['sec-fetch-site'];
  if (sfs) return sfs === 'same-origin' || sfs === 'none';

  const origin = req.headers.origin || req.headers.referer;
  if (!origin) return true; // 同源表单/curl
  let host;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  // 反向代理后 Host 头可能是内部地址，故额外接受 x-forwarded-host 与 PUBLIC_HOST
  const allowed = new Set();
  [req.headers.host, req.headers['x-forwarded-host'], process.env.PUBLIC_HOST]
    .filter(Boolean)
    .map((v) => String(v).split(',')[0].trim())
    .forEach((v) => allowed.add(v));
  return allowed.has(host);
}

function clientIP(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function clean(text, max = 500) {
  return String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, max);
}

/* ---------------------------------------------------------------- 静态资源 */

async function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/' || rel === '') {
    rel = '/index.html';
    bumpVisit();
  }
  if (rel === '/admin' || rel === '/admin/') rel = '/admin/index.html';

  const filePath = path.normalize(path.join(ROOT, rel));
  if (!filePath.startsWith(ROOT)) {
    sendJSON(res, 403, { error: 'forbidden' });
    return;
  }

  // 敏感路径一律不对外提供：数据目录、服务端源码、说明文档、隐藏文件
  const deny = [
    /^\/data(\/|$)/i,
    /^\/server\.js$/i,
    /^\/后端使用说明\.md$/i,
    /^\/(package\.json|package-lock\.json|README\.md)$/i,
    /(^|\/)\.[^/]+$/,
  ];
  if (deny.some((re) => re.test(rel))) {
    sendJSON(res, 403, { error: 'forbidden' });
    return;
  }

  try {
    const stat = await fsp.stat(filePath);
    if (stat.isDirectory()) {
      return serveStatic(req, res, path.join(rel, 'index.html'));
    }
    const ext = path.extname(filePath).toLowerCase();
    const isHTML = ext === '.html';
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': isHTML ? 'no-cache' : 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });
    fs.createReadStream(filePath).pipe(res);
  } catch {
    sendJSON(res, 404, { error: 'not found' });
  }
}

/* ---------------------------------------------------------------- 统计 */

let stats = { visits: 0, since: new Date().toISOString().slice(0, 10) };
let statsDirty = false;

function bumpVisit() {
  stats.visits += 1;
  statsDirty = true;
  if (!stats.timer) {
    stats.timer = setTimeout(async () => {
      stats.timer = null;
      if (!statsDirty) return;
      statsDirty = false;
      await writeJSON(STATS_FILE, { visits: stats.visits, since: stats.since });
    }, 2000);
    stats.timer.unref?.();
  }
}

/* ---------------------------------------------------------------- 留言限流 */

const msgLast = new Map(); // ip -> ts

/* ---------------------------------------------------------------- API */

async function handleAPI(req, res, url) {
  const p = url.pathname;
  const method = req.method;

  /* --- 会话 --- */
  if (p === '/api/session') {
    return sendJSON(res, 200, { admin: isAdmin(req) });
  }

  if (p === '/api/login' && method === 'POST') {
    const ip = clientIP(req);
    if (loginBlocked(ip)) return sendJSON(res, 429, { error: '尝试过多，请 10 分钟后再试' });
    let body;
    try {
      body = await readBody(req);
    } catch {
      return sendJSON(res, 400, { error: 'bad request' });
    }
    const ok = await verifyPassword(String(body.password || ''));
    if (!ok) {
      noteLoginFail(ip);
      return sendJSON(res, 401, { error: '口令不正确' });
    }
    loginFails.delete(ip);
    res.setHeader('Set-Cookie', `pt_admin=${issueToken()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800`);
    return sendJSON(res, 200, { ok: true });
  }

  if (p === '/api/logout' && method === 'POST') {
    res.setHeader('Set-Cookie', 'pt_admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
    return sendJSON(res, 200, { ok: true });
  }

  /* --- 内容 --- */
  if (p === '/api/content' && method === 'GET') {
    const content = await readJSON(CONTENT_FILE, {});
    return sendJSON(res, 200, content);
  }

  if (p === '/api/content' && method === 'PUT') {
    if (!isAdmin(req)) return sendJSON(res, 401, { error: '请先登录' });
    if (!sameOrigin(req)) return sendJSON(res, 403, { error: '跨站请求被拒绝' });
    let body;
    try {
      body = await readBody(req);
    } catch (e) {
      return sendJSON(res, 400, { error: '内容过大或格式错误' });
    }
    if (!body || typeof body !== 'object') return sendJSON(res, 400, { error: '内容格式错误' });
    body.updated = new Date().toISOString();
    await writeJSON(CONTENT_FILE, body);
    return sendJSON(res, 200, { ok: true, updated: body.updated });
  }

  /* --- 留言 --- */
  if (p === '/api/messages' && method === 'GET') {
    const all = isAdmin(req) && url.searchParams.get('all') === '1';
    const list = await readJSON(MESSAGES_FILE, []);
    const data = all ? list : list.filter((m) => !m.hidden);
    return sendJSON(res, 200, { total: data.length, items: data.slice(-50).reverse() });
  }

  if (p === '/api/messages' && method === 'POST') {
    if (!sameOrigin(req)) return sendJSON(res, 403, { error: '跨站请求被拒绝' });
    const ip = clientIP(req);
    const last = msgLast.get(ip) || 0;
    if (Date.now() - last < 60 * 1000) return sendJSON(res, 429, { error: '留言太频繁，歇一分钟' });
    let body;
    try {
      body = await readBody(req, 8 * 1024);
    } catch {
      return sendJSON(res, 400, { error: '内容过长' });
    }
    const name = clean(body.name, 24) || '匿名';
    const text = clean(body.text, 400);
    if (text.length < 2) return sendJSON(res, 400, { error: '说点什么吧' });

    const list = await readJSON(MESSAGES_FILE, []);
    if (list.length > 2000) list.splice(0, list.length - 2000);
    const item = {
      id: crypto.randomBytes(6).toString('hex'),
      name,
      text,
      ts: new Date().toISOString(),
      ip: crypto.createHash('sha256').update(ip + secret).digest('hex').slice(0, 12),
    };
    list.push(item);
    await writeJSON(MESSAGES_FILE, list);
    msgLast.set(ip, Date.now());
    return sendJSON(res, 200, { ok: true, item });
  }

  if (p === '/api/messages' && method === 'DELETE') {
    if (!isAdmin(req)) return sendJSON(res, 401, { error: '请先登录' });
    if (!sameOrigin(req)) return sendJSON(res, 403, { error: '跨站请求被拒绝' });
    const id = url.searchParams.get('id');
    const list = await readJSON(MESSAGES_FILE, []);
    const next = list.filter((m) => m.id !== id);
    await writeJSON(MESSAGES_FILE, next);
    return sendJSON(res, 200, { ok: true, removed: list.length - next.length });
  }

  /* --- 统计 --- */
  if (p === '/api/stats' && method === 'GET') {
    const list = await readJSON(MESSAGES_FILE, []);
    return sendJSON(res, 200, {
      visits: stats.visits,
      since: stats.since,
      messages: list.length,
    });
  }

  /* --- 改口令 --- */
  if (p === '/api/password' && method === 'POST') {
    if (!isAdmin(req)) return sendJSON(res, 401, { error: '请先登录' });
    if (!sameOrigin(req)) return sendJSON(res, 403, { error: '跨站请求被拒绝' });
    let body;
    try {
      body = await readBody(req);
    } catch {
      return sendJSON(res, 400, { error: 'bad request' });
    }
    const oldOk = await verifyPassword(String(body.old || ''));
    if (!oldOk) return sendJSON(res, 403, { error: '原口令不正确' });
    const next = String(body.next || '');
    if (next.length < 8) return sendJSON(res, 400, { error: '新口令至少 8 位' });
    auth = await hashPassword(next);
    await writeJSON(AUTH_FILE, { salt: auth.salt, hash: auth.hash, updated: new Date().toISOString() });
    return sendJSON(res, 200, { ok: true });
  }

  return sendJSON(res, 404, { error: 'no such api' });
}

/* ---------------------------------------------------------------- 启动 */

async function init() {
  const dir = await resolveDataDir();
  await ensureDirs();
  console.log('[数据目录]', dir);

  secret = await fsp.readFile(SECRET_FILE, 'utf8').catch(() => '');
  if (!secret) {
    secret = crypto.randomBytes(32).toString('hex');
    await fsp.writeFile(SECRET_FILE, secret, { mode: 0o600 });
  }

  const stored = await readJSON(AUTH_FILE, null);
  if (stored && stored.hash) {
    auth = stored;
  } else {
    const pwd = process.env.ADMIN_PASSWORD || crypto.randomBytes(6).toString('base64url').slice(0, 10);
    auth = await hashPassword(pwd);
    await writeJSON(AUTH_FILE, { salt: auth.salt, hash: auth.hash, created: new Date().toISOString() });
    const notePath = path.join(DATA, 'admin-password.txt');
    await fsp.writeFile(
      notePath,
      `管理员初始口令：${pwd}\n生成时间：${new Date().toLocaleString('zh-CN')}\n登录地址：/admin\n（首次登录后请在后台修改口令，并删除本文件）\n`,
      'utf8'
    );
    console.log(`\n[初始化] 管理员口令：${pwd}`);
    console.log(`[初始化] 已写入 ${notePath}\n`);
  }

  stats = await readJSON(STATS_FILE, { visits: 0, since: new Date().toISOString().slice(0, 10) });
  if (!(await readJSON(CONTENT_FILE, null))) {
    console.warn('[提示] data/content.json 不存在，前台将回退到 HTML 静态文案');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) return await handleAPI(req, res, url);
    return await serveStatic(req, res, url.pathname);
  } catch (err) {
    console.error('[error]', err && err.message);
    if (!res.headersSent) sendJSON(res, 500, { error: 'server error' });
  }
});

init()
  .then(() => {
    server.listen(PORT, HOST, () => {
      console.log(`个人主页服务已启动：http://localhost:${PORT}  （后台 /admin）`);
    });
  })
  .catch((err) => {
    console.error('启动失败：', err);
    process.exit(1);
  });
