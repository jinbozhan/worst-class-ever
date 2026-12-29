import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const COOKIE = 'session';
const MAX_BODY = 1024;
/** 每个 IP 每分钟最多输错几次，防止穷举简单密码 */
const MAX_FAILURES = 10;
const WINDOW_MS = 60_000;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
};

/** 带密码的静态文件服务：未登录时拿不到任何游戏文件。 */
export function createGameServer(root: string, password: string): Server {
  if (!password) throw new Error('Password must not be empty');
  // 重启后须重新登录
  const token = randomBytes(32).toString('hex');
  const failures = new Map<string, number>();
  setInterval(() => {
    failures.clear();
  }, WINDOW_MS).unref();

  const login = async (req: IncomingMessage, res: ServerResponse) => {
    const ip = req.socket.remoteAddress ?? '';
    const failed = failures.get(ip) ?? 0;
    if (failed >= MAX_FAILURES) {
      sendLogin(res, 429, '输错太多次，请一分钟后再试');
      return;
    }
    // 先计数再等待请求内容，并发尝试也绕不过限制
    failures.set(ip, failed + 1);
    const given = new URLSearchParams(await readBody(req)).get('password') ?? '';
    if (!same(given, password)) {
      sendLogin(res, 401, '密码不对');
      return;
    }
    failures.delete(ip);
    res.writeHead(303, {
      Location: './',
      'Set-Cookie': `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`,
    });
    res.end();
  };

  return createServer((req, res) => {
    const handle = async () => {
      const path = (req.url ?? '/').split('?')[0] ?? '/';
      if (req.method === 'POST' && path === '/login') await login(req, res);
      else if (!same(cookieOf(req), token)) sendLogin(res, 401);
      else await sendFile(res, root, path);
    };
    handle().catch((error: unknown) => {
      console.error('Request failed', error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
}

function same(a: string, b: string): boolean {
  const digest = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
}

function cookieOf(req: IncomingMessage): string {
  const pairs = (req.headers.cookie ?? '').split(';').map((p) => p.trim().split('='));
  return pairs.find(([name]) => name === COOKIE)?.[1] ?? '';
}

async function readBody(req: IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of req) {
    body += String(chunk);
    if (body.length > MAX_BODY) return '';
  }
  return body;
}

async function sendFile(res: ServerResponse, root: string, path: string): Promise<void> {
  const base = resolve(root);
  const file = resolve(base, `.${path === '/' ? '/index.html' : path}`);
  const type = TYPES[extname(file)];
  const content =
    type && file.startsWith(base + sep) ? await readFile(file).catch(() => null) : null;
  if (!type || !content) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'private, no-cache' });
  res.end(content);
}

function sendLogin(res: ServerResponse, status: number, message = ''): void {
  res.writeHead(status, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' });
  res.end(`<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>请输入密码</title>
<style>
  body { display: grid; place-content: center; height: 100vh; margin: 0; background: #1f3b2d; color: #f4f1e4; font-family: system-ui, sans-serif; text-align: center }
  form { display: grid; gap: 1rem }
  input, button { padding: 0.7rem 1.2rem; border: 0; border-radius: 0.4rem; font: inherit }
  button { background: #f2cc8f; color: #1f3b2d }
  p { min-height: 1.5em; margin: 0 }
</style>
<form method="post" action="/login">
  <label for="password">请输入密码进入教室</label>
  <input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
  <button>进入</button>
  <p role="alert">${message}</p>
</form>
</html>`);
}
