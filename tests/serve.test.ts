import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createGameServer } from '../tools/serve/server.ts';

const PASSWORD = '教室 42';
let folder: string;
let server: ReturnType<typeof createGameServer>;
let base: string;

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'serve-'));
  mkdirSync(join(folder, 'site'));
  writeFileSync(join(folder, 'site', 'index.html'), 'GAME');
  writeFileSync(join(folder, 'site', 'game.js'), 'CODE');
  writeFileSync(join(folder, 'outside.js'), 'PRIVATE');
  server = createGameServer(join(folder, 'site'), PASSWORD);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(() => {
  server.close();
  rmSync(folder, { recursive: true });
});

const login = (password: string) =>
  fetch(`${base}/login`, {
    method: 'POST',
    body: new URLSearchParams({ password }),
    redirect: 'manual',
  });

it('没有密码时，页面和代码文件都拿不到', async () => {
  for (const path of ['/', '/game.js']) {
    const res = await fetch(base + path, { headers: { cookie: 'session=guess' } });
    expect(res.status).toBe(401);
    expect(await res.text()).not.toMatch(/GAME|CODE/);
  }
});

it('输对密码后能进入，但仍读不到目录以外的文件', async () => {
  const res = await login(PASSWORD);
  expect(res.status).toBe(303);
  const cookie = res.headers.get('set-cookie')?.split(';')[0] ?? '';
  expect(await (await fetch(base, { headers: { cookie } })).text()).toBe('GAME');
  expect(await (await fetch(`${base}/game.js`, { headers: { cookie } })).text()).toBe('CODE');
  // fetch 会先化简 ..，用底层请求原样发送
  const status = await new Promise((done) => {
    request(base, { path: '/../outside.js', headers: { cookie } }, (r) => {
      r.resume();
      done(r.statusCode);
    }).end();
  });
  expect(status).toBe(404);
});

it('连续输错会被暂时拦下，简单密码才不会被穷举', async () => {
  for (let i = 0; i < 10; i++) expect((await login(`wrong${i}`)).status).toBe(401);
  expect((await login(PASSWORD)).status).toBe(429);
});
