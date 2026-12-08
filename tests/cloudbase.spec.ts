import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { returnToIsland } from './island-actions';
import { openTodos } from './task-actions';
import { openPeriod, recordClosedPeriod } from './period-actions';
import { addAnniversary, anniversaryCard, chooseDate, openAnniversary, openAnniversaryDetails } from './anniversary-actions';
import { mergeThreeWay } from '../src/data/conflictMerge';
import { validRecoveryEntries } from '../src/data/recoveryArchive';
import { buildLunarValidationSql } from '../scripts/generate-lunar-sql.mjs';

import { mockShell, type Fixture } from '../tests-android/support/shell-fixture';

const gateway = '**/vicarious-cardinal-d6c5m0ec4d9c0.api.tcloudbasegateway.com/**';
const room = 'cf1390bd-8749-4c04-a975-c4994c871f62';
const users = ['10000000000000001', '10000000000000002', '10000000000000003'];
const email = (n: number) => 'tester' + n + '@example.test';

async function fixture() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id bigint primary key, email text, email_verified boolean, created_from text);
    create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims', true), '')::jsonb
    $$;
    create function auth.uid() returns text language sql stable as $$ select auth.jwt()->>'sub' $$;
    create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
    insert into auth.users values (${users[0]}, '${email(0)}', null, 'email'), (${users[1]}, '${email(1)}', true, 'email'),
      (${users[2]}, '${email(2)}', true, 'email'), (4, 'unverified@example.test', null, 'admin'),
      (5, 'explicitly-unverified@example.test', false, 'email');
  `);
  await db.exec(await readFile(new URL('../cloudbase/001_shared_space.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../cloudbase/002_email_signup_identity.sql', import.meta.url), 'utf8'));
  await db.exec(buildLunarValidationSql());
  const { rows: invitations } = await db.query<{ code: string }>(
    await readFile(new URL('../cloudbase/issue_invitations.sql', import.meta.url), 'utf8'));

  function rpc(user: string | null, name: 'space' | 'pull' | 'push', args: unknown[]) {
    return db.transaction(async tx => {
      const role = user ? 'authenticated' : 'anon';
      await tx.exec('set local role ' + role);
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub:user, role })]);
      const placeholders = args.map((_, i) => '$' + (i + 1)).join(',');
      return (await tx.query<{ value: any }>(`select public.cozy_days_${name}(${placeholders}) as value`, args)).rows[0].value;
    });
  }
  let dropNext = false;
  let dropped = 0;
  let failSignup = false;
  let tokenVersion = 1;
  const expiredTokens = new Set<string>();
  const issuedTokens = new Map<string, string>();
  const registered = new Set<string>();
  const passwords = new Map<string, string>();
  const reauthCodeRequested = new Set<string>();
  const requests = { verify: 0, signup: 0, signin: 0, signout: 0, reauthenticate: 0, password: 0, rpc: 0 };
  const resolveTokenUser = (token: string | null) => {
    if (!token) return null;
    if (expiredTokens.has(token)) return null;
    return issuedTokens.get(token) ?? token;
  };
  const issueTokens = (sub: string) => {
    const token = `${sub}:v${tokenVersion++}`;
    issuedTokens.set(token, sub);
    return { sub, access_token: token, refresh_token: token, expires_in: 3600 };
  };
  async function install(context: BrowserContext, shellOptions: Parameters<typeof mockShell>[1] = {}) {
    if (test.info().project.metadata.androidShell) {
      for (const page of context.pages()) await mockShell(page, { current: true, ...shellOptions }, false);
      // Model the APK asset server: bundled resources remain available without a network.
      await context.route('http://127.0.0.1:4193/**', async route => {
        const url = new URL(route.request().url());
        const file = resolve('dist-android', '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
        if (!file.startsWith(resolve('dist-android') + sep)) return route.abort();
        const contentType = ({ '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' } as Record<string, string>)[extname(file)];
        try {
          await route.fulfill({ body: await readFile(file), contentType });
        } catch {
          await route.fulfill({ status: 404 });
        }
      });
    }
    await context.route(gateway, async route => {
      const req = route.request();
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, PATCH, OPTIONS',
        'access-control-allow-headers': 'content-type, authorization, x-device-id, apikey' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status:204, headers });
      const body = req.postDataJSON();
      const path = new URL(req.url()).pathname;
      const rawToken = req.headers().authorization?.slice(7) || null;
      const tokenExpired = !!rawToken && expiredTokens.has(rawToken);
      const user = resolveTokenUser(rawToken);
      let data: unknown;
      try {
        if (path.endsWith('/verification')) {
          const exists = registered.has(body.email);
          if (body.target === 'USER' && !exists) return route.fulfill({ status:400, headers,
            json:{ code:'FAILED_PRECONDITION', error:'failed_precondition', error_description:'账号不存在' } });
          data = { verification_id:body.email, is_user:exists };
        } else if (path.endsWith('/verify')) {
          requests.verify++;
          if (body.verification_code !== '123456') return route.fulfill({ status:400, headers,
            json:{ error:'invalid_verification_code' } });
          data = { verification_token:body.verification_id };
        }
        else if (path.endsWith('/signup') || path.endsWith('/signin') || path.endsWith('/token')) {
          if (path.endsWith('/signup')) {
            requests.signup++;
            if (failSignup) {
              failSignup = false;
              return route.fulfill({ status:503, headers, json:{ error:'unavailable' } });
            }
            registered.add(body.email);
            if (typeof body.password === 'string' && body.password.length >= 8) {
              passwords.set(body.email, body.password);
            }
          }
          if (path.endsWith('/signin')) {
            requests.signin++;
            if (typeof body.username === 'string' && typeof body.password === 'string') {
              if (!registered.has(body.username)) return route.fulfill({ status:400, headers,
                json:{ error:'failed_precondition', error_description:'账号不存在' } });
              const stored = passwords.get(body.username);
              if (!stored) return route.fulfill({ status:400, headers, json:{ error:'password_not_set' } });
              if (stored !== body.password) return route.fulfill({ status:400, headers, json:{ error:'invalid_username_or_password' } });
              const sub = users.find((_, i) => email(i) === body.username);
              if (!sub) return route.fulfill({ status:400, headers, json:{ error:'user_not_found' } });
              data = issueTokens(sub);
            } else {
              if (!registered.has(body.verification_token)) return route.fulfill({ status:400, headers,
                json:{ error:'failed_precondition', error_description:'账号不存在' } });
              const sub = users.find((_, i) => email(i) === body.verification_token);
              if (!sub) return route.fulfill({ status:401, headers, json:{ error:'invalid_grant' } });
              data = issueTokens(sub);
            }
          } else if (path.endsWith('/token')) {
            if (expiredTokens.has(body.refresh_token)) {
              return route.fulfill({ status:401, headers, json:{ error:'invalid_grant' } });
            }
            const sub = resolveTokenUser(body.refresh_token);
            if (!sub) return route.fulfill({ status:401, headers, json:{ error:'invalid_grant' } });
            data = issueTokens(sub);
          } else {
            const sub = users.find((_, i) => email(i) === body.verification_token);
            if (!sub) return route.fulfill({ status:401, headers, json:{ error:'invalid_grant' } });
            data = issueTokens(sub);
          }
        } else if (path.endsWith('/user/reauthenticate')) {
          requests.reauthenticate++;
          if (req.method() !== 'POST') return route.fulfill({ status:405, headers, json:{ error:'method_not_allowed' } });
          if (tokenExpired || !user) return route.fulfill({ status:401, headers, json:{ error:'invalid_token' } });
          if (body.verify_opt !== 'email_code') return route.fulfill({ status:400, headers, json:{ error:'invalid_argument' } });
          reauthCodeRequested.add(user);
          data = { sent: true };
        } else if (path.endsWith('/user/password')) {
          requests.password++;
          if (req.method() !== 'PATCH') return route.fulfill({ status:405, headers, json:{ error:'method_not_allowed' } });
          if (tokenExpired || !user) return route.fulfill({ status:401, headers, json:{ error:'invalid_token' } });
          if (!reauthCodeRequested.has(user) || body.verify_code !== '123456') {
            return route.fulfill({ status:400, headers, json:{ error:'invalid_verification_code' } });
          }
          const userEmail = users.map((_, i) => email(i))[users.indexOf(user)];
          const existing = passwords.get(userEmail);
          if (existing && body.old_password && body.old_password !== existing) {
            return route.fulfill({ status:400, headers, json:{ error:'invalid_password' } });
          }
          if (typeof body.new_password !== 'string' || body.new_password.length < 8) {
            return route.fulfill({ status:400, headers, json:{ error:'weak_password' } });
          }
          reauthCodeRequested.delete(user);
          passwords.set(userEmail, body.new_password);
          data = { updated: true };
        } else if (path.endsWith('/signout')) { requests.signout++; data = {}; }
        else if (path.endsWith('cozy_days_space')) {
          requests.rpc++;
          if (tokenExpired) return route.fulfill({ status:401, headers, json:{ error:'invalid_token' } });
          data = await rpc(user, 'space', [body.p_invite]);
        } else if (path.endsWith('cozy_days_pull')) {
          requests.rpc++;
          if (tokenExpired) return route.fulfill({ status:401, headers, json:{ error:'invalid_token' } });
          data = await rpc(user, 'pull', [body.p_user, body.p_space, body.p_after]);
        } else if (path.endsWith('cozy_days_push')) {
          requests.rpc++;
          if (tokenExpired) return route.fulfill({ status:401, headers, json:{ error:'invalid_token' } });
          data = await rpc(user, 'push', [body.p_user, body.p_space, body.p_kind, body.p_id,
            body.p_operation, body.p_base, body.p_value]);
          if (dropNext) { dropNext = false; dropped++; return route.abort(); }
        } else throw new Error('Unexpected gateway request ' + path);
      } catch (error) { return route.fulfill({ status:403, headers, json:{ message:(error as Error).message } }); }
      return route.fulfill({ status:200, headers, json:data });
    });
  }
  return { db, rpc, invitations, install, requests, failNextSignup: () => { failSignup = true; },
    dropNext: () => { dropNext = true; }, dropped: () => dropped,
    expireTokens: () => { for (const token of issuedTokens.keys()) expiredTokens.add(token); },
    registerEmail: (addr: string) => { registered.add(addr); } };
}

test('PostgreSQL enforces two verified members and isolates private records', async () => {
  const { db, rpc, invitations } = await fixture();
  try {
    const [a, b, outsider] = users;
    await expect(rpc(null, 'space', [null])).rejects.toThrow();
    await expect(rpc('4', 'space', [invitations[0].code])).rejects.toThrow('COZY_AUTH_REQUIRED');
    await expect(rpc('5', 'space', [invitations[0].code])).rejects.toThrow('COZY_AUTH_REQUIRED');
    await expect(rpc(a, 'space', [invitations[0].code])).resolves.toMatchObject({ userId:a, members:1 });
    await expect(rpc(outsider, 'space', [invitations[0].code])).rejects.toThrow('COZY_INVITE_INVALID');
    await expect(rpc(b, 'space', [invitations[1].code])).resolves.toMatchObject({ userId:b, members:2 });
    await expect(rpc(a, 'pull', [b, room, 0])).rejects.toThrow('COZY_SPACE_REQUIRED');
    await expect(rpc(outsider, 'pull', [outsider, room, 0])).rejects.toThrow('COZY_SPACE_REQUIRED');
    const push = (user: string, kind: string, id: string, op: string, version: number, content: unknown) =>
      rpc(user, 'push', [user, room, kind, id, op.repeat(32), version, content]);
    const task = { id:42, text:'只给自己看', date:'2026-11-20', completed:false, createdAt:1 };
    const unscheduledTask = { id:44, text:'无日期待办', date:'2026-11-20', unscheduled:true, completed:false, createdAt:2 };
    expect(await push(a, 'todo', '42', 'a', 0, task)).toMatchObject({ status:'applied' });
    expect(await push(a, 'todo', '44', 'f', 0, unscheduledTask)).toMatchObject({ status:'applied' });
    expect(await rpc(a, 'pull', [a, room, 0])).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind:'todo', id:'42', value:task }),
      expect.objectContaining({ kind:'todo', id:'44', value:unscheduledTask }),
    ]));
    const anniversary = { id:43, name:'合成纪念日', date:'2023-03-22', calendar:'lunar',
      lunarDate:{year:2023,month:-2,day:1}, note:'', icon:'', theme:'生活', color:'pink', yearly:true, createdAt:1, updatedAt:1 };
    const savedAnniversary = await push(a, 'anniversary', '43', '1', 0, anniversary);
    expect(savedAnniversary).toMatchObject({ status:'applied' });
    const oldClientEdit = { ...anniversary, date:'2023-03-23', unknown:'preserved' };
    expect(await push(a, 'anniversary', '43', '2', savedAnniversary.version, oldClientEdit))
      .toMatchObject({ status:'conflict', reason:'invalid', value:anniversary });
    expect(await push(a, 'anniversary', '43', '2', savedAnniversary.version, oldClientEdit))
      .toMatchObject({ status:'conflict', reason:'invalid', value:anniversary });
    expect(await rpc(b, 'pull', [b, room, 0])).not.toEqual(expect.arrayContaining([expect.objectContaining({ kind:'todo' })]));
    const day = { date:'2026-11-20', symptoms:['腰酸'] };
    const saved = await push(a, 'day', day.date, 'b', 0, day);
    expect(saved).toMatchObject({ status:'applied' });
    expect(await rpc(b, 'pull', [b, room, 0])).toEqual(expect.arrayContaining([expect.objectContaining({ kind:'day', value:day })]));
    const removed = await push(b, 'day', day.date, 'c', saved.version, null);
    expect(removed).toMatchObject({ status:'applied', value:null });
    expect(await push(a, 'day', day.date, 'd', saved.version, day)).toMatchObject({ status:'conflict', reason:'version', value:null });
    expect(await push(b, 'day', day.date, 'c', saved.version, null)).toEqual(removed);
    await expect(push(b, 'day', day.date, 'c', saved.version, day)).rejects.toThrow('COZY_OPERATION_REUSED');
    const overlaps = [{ id:'p1', start:'2026-11-10' }, { id:'p2', start:'2026-11-20' }];
    expect(await push(a, 'periods', 'main', 'e', 0, overlaps)).toMatchObject({ status:'conflict', reason:'period' });
    await expect(db.transaction(async tx => { await tx.exec('set local role authenticated');
      await tx.exec('select * from cozy_days_private.record'); })).rejects.toThrow('permission denied');
  } finally { await db.close(); }
});

async function join(page: Page, index: number, invite?: string) {
  await page.goto('/');
  await page.getByRole('button', { name:invite ? '首次使用，注册账号' : '已有账号，登录' }).click();
  await page.getByLabel('邮箱', { exact:true }).fill(email(index));
  if (invite) await page.getByLabel('邀请码').fill(invite);
  await page.getByRole('button', { name:'发送验证码' }).click();
  await page.getByLabel('邮箱验证码').fill('123456');
  await page.getByRole('button', { name:invite ? '注册并加入空间' : '验证并登录' }).click();
  await expect(page.getByRole('button', { name:'打开应用设置' })).toBeVisible();
}

test('unregistered email can register and retry OTP, account creation and invitation without losing the form', async ({ page, context }) => {
  const f = await fixture();
  try {
    await f.install(context);
    await page.goto('/');
    await expect(page.getByRole('heading', { name:'欢迎来到双人空间' })).toBeVisible();
    await page.getByRole('button', { name:'已有账号，登录' }).click();
    const mailbox = page.getByLabel('邮箱', { exact:true });
    await mailbox.fill(email(0));
    await page.getByRole('button', { name:'发送验证码' }).click();
    await expect(page.getByRole('alert')).toContainText('这个邮箱还没有账号');
    expect(f.requests.signin).toBe(0);
    await page.getByRole('button', { name:'用此邮箱注册' }).click();
    await expect(mailbox).toHaveValue(email(0));

    const invalidInvite = '0'.repeat(32);
    const invite = page.getByLabel('邀请码');
    await invite.fill(invalidInvite);
    await page.getByRole('button', { name:'发送验证码' }).click();
    const code = page.getByLabel('邮箱验证码');
    await code.fill('000000');
    await page.getByRole('button', { name:'注册并加入空间' }).click();
    await expect(page.getByRole('alert')).toContainText('邮箱验证码有误');
    await expect(code).toHaveValue('000000');
    await expect(invite).toHaveValue(invalidInvite);
    expect(f.requests.signup).toBe(0);

    f.failNextSignup();
    await code.fill('123456');
    await page.getByRole('button', { name:'注册并加入空间' }).click();
    await expect(page.getByRole('alert')).toContainText('请求没有完成');
    await expect(code).toHaveValue('123456');
    await expect(mailbox).toHaveValue(email(0));
    await page.getByRole('button', { name:'注册并加入空间' }).click();
    await expect(page.getByRole('alert')).toContainText('邀请码无效');
    await expect(page.getByRole('heading', { name:'注册账号' })).toBeVisible();
    await expect(invite).toHaveValue(invalidInvite);
    await expect(code).toHaveValue('123456');
    await expect(f.rpc(users[0], 'space', [null])).resolves.toBeNull();

    await invite.fill(f.invitations[0].code);
    await page.getByRole('button', { name:'重试加入空间' }).click();
    await expect(page.getByRole('button', { name:'打开应用设置' })).toBeVisible();
    await expect(f.rpc(users[0], 'space', [null])).resolves.toMatchObject({ members:1 });
    expect(f.requests).toMatchObject({ verify:2, signup:2, signin:0, signout:0 });
    await page.reload();
    await expect(page.getByRole('button', { name:'打开应用设置' })).toBeVisible();
  } finally { await f.db.close(); }
});
async function go(page: Page, name: '首页' | '待办' | '纪念日') {
  if (name === '首页') await returnToIsland(page);
  else if (name === '待办') await openTodos(page);
  else await openAnniversary(page);
}

test('CloudBase registration and reload preserve all existing single-user databases', async ({ page, context }) => {
  const f = await fixture();
  async function legacy(seed = false) {
    return page.evaluate(async seed => {
      const result: Record<string, unknown> = {};
      for (const [name, version, stores] of [
        ['little-days', 40, ['todos', 'categories', 'anniversaries']],
        ['cozy-days-period', 10, ['state']],
      ] as const) {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(name, version);
          request.onupgradeneeded = () => {
            for (const store of stores) request.result.createObjectStore(store, { keyPath:'id' });
          };
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        try {
          if (seed) await new Promise<void>((resolve, reject) => {
            const tx = db.transaction([...stores], 'readwrite');
            for (const store of stores) tx.objectStore(store).put({
              id: store === 'state' ? 'local' : 1,
              text: '旧单机记录-' + store,
              value: { periods:[{ id:'legacy', start:'2026-10-01', end:'2026-10-04' }],
                days:{ '2026-10-02':{ date:'2026-10-02', flow:'medium', symptoms:['疲惫'] } },
                settings:{ cycleLength:28, periodLength:5 } },
            });
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
          });
          result[name] = await Promise.all([...stores].map(store => new Promise((resolve, reject) => {
            const request = db.transaction(store).objectStore(store).getAll();
            request.onsuccess = () => resolve([store, request.result]);
            request.onerror = () => reject(request.error);
          })));
        } finally { db.close(); }
      }
      return result;
    }, seed);
  }
  try {
    await f.install(context);
    await page.goto('/');
    const before = await legacy(true);
    await join(page, 0, f.invitations[0].code);
    expect(await legacy()).toEqual(before);
    await page.reload();
    await expect(page.getByRole('button', { name:'打开应用设置' })).toBeVisible();
    expect(await legacy()).toEqual(before);
    await go(page, '待办');
    await expect(page.getByText('旧单机记录-todos', { exact:true })).toHaveCount(0);
  } finally { await f.db.close(); }
});

const kick = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));
const detail = (page: Page, name: string) => anniversaryCard(page, name);
async function anniversary(page: Page, name: string, previous?: string) {
  if (previous) {
    const card = await openAnniversaryDetails(page, previous);
    await card.getByRole('button', { name: '编辑', exact: true }).click();
  } else await addAnniversary(page).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('纪念日名称').fill(name);
  await chooseDate(form, '2026-11-21');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  await expect(form).toHaveCount(0);
}
async function settings(page: Page) {
  await go(page, '首页');
  await page.getByRole('button', { name:'打开应用设置' }).click();
  await page.getByRole('button', { name:/账号与同步/ }).click();
}

test('browser syncs after reconnect, retries a committed write and preserves a conflicting draft', async ({ browser }) => {
  const f = await fixture();
  const aContext = await browser.newContext({ viewport:{ width:393, height:852 } });
  const bContext = await browser.newContext({ viewport:{ width:393, height:852 } });
  const a = await aContext.newPage(), b = await bContext.newPage();
  const remote = async () => (await f.rpc(users[1], 'pull', [users[1], room, 0]))
    .find((row: any) => row.kind === 'anniversary')?.value?.name;
  try {
    await Promise.all([f.install(aContext), f.install(bContext)]);
    await join(a, 0, f.invitations[0].code);
    await join(b, 1, f.invitations[1].code);
    if (!test.info().project.metadata.androidShell) await a.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout:20000 });
    await go(a, '纪念日');
    await aContext.setOffline(true);
    await anniversary(a, '离线创建');
    await a.reload();
    await go(a, '纪念日');
    await expect(detail(a, '离线创建')).toBeVisible();
    expect(await remote()).toBeUndefined();
    f.dropNext();
    await aContext.setOffline(false);
    await expect.poll(f.dropped).toBe(1);
    await a.reload();
    await go(a, '纪念日');
    await expect(detail(a, '离线创建')).toBeVisible();
    await go(b, '纪念日');
    await kick(b);
    await expect(detail(b, '离线创建')).toBeVisible();
    await aContext.setOffline(true);
    await anniversary(a, '设备 A 修改', '离线创建');
    await anniversary(b, '设备 B 先保存', '离线创建');
    await expect.poll(remote).toBe('设备 B 先保存');
    await aContext.setOffline(false);
    await settings(a);
    await expect(a.getByRole('heading', { name:'同步冲突' })).toBeVisible();
    await a.getByText('比较两个版本', { exact:true }).click();
    await expect(a.getByText(/设备 A 修改/)).toBeVisible();
    await a.getByRole('button', { name:'保留云端版本' }).click();
    const confirmDiscard = a.getByRole('dialog', { name: '放弃这份本机修改？' });
    await expect(confirmDiscard).toBeVisible();
    await confirmDiscard.getByRole('button', { name: '确认放弃修改' }).click();
    await expect(a.getByRole('heading', { name:'同步冲突' })).toHaveCount(0);
    await a.getByRole('button', { name: '返回设置', exact: true }).click();
    await a.getByRole('button', { name: '返回上一页', exact: true }).click();
    await go(a, '纪念日');
    await expect(detail(a, '设备 B 先保存')).toBeVisible();

    const [start, end] = await b.evaluate(() => [-3, -1].map(offset => {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')].join('-');
    }));
    await openPeriod(b);
    await recordClosedPeriod(b, start, end);
    await expect.poll(async () => (await f.rpc(users[0], 'pull', [users[0], room, 0]))
      .find((row: any) => row.kind === 'periods')?.value?.[0]?.start).toBe(start);
    await openPeriod(a);
    await kick(a);
    await expect(a.locator('.period-calendar').first().locator('button.actual').first()).toBeVisible();

    await go(a, '待办');
    await a.getByRole('button', { name:'新增待办', exact:true }).click();
    const form = a.getByRole('dialog');
    await form.getByRole('textbox').first().fill('A 的私密待办');
    await form.getByRole('button', { name:'保存', exact:true }).click();
    await expect(a.getByRole('button', { name:'编辑：A 的私密待办' })).toBeVisible();
    await settings(a);
    await a.getByRole('button', { name:'退出登录', exact:true }).click();
    await a.getByRole('button', { name:'确认退出', exact:true }).click();
    await expect(a.getByRole('heading', { name:'欢迎来到双人空间' })).toBeVisible();
    await join(a, 1);
    await go(a, '待办');
    await expect(a.getByRole('button', { name:'编辑：A 的私密待办' })).toHaveCount(0);
  } finally {
    await Promise.all([aContext.close(), bContext.close()]);
    await f.db.close();
  }
});


test('unified Android retains formal update checks through login and offline reload', async ({ page, context }, info) => {
  test.skip(!info.project.metadata.androidShell, 'Android bridge integration');
  const f = await fixture();
  try {
    await f.install(context);
    await join(page, 0, f.invitations[0].code);
    await page.getByRole('button', { name: '打开应用设置' }).click();
    await expect(page.getByRole('checkbox', { name: '接收预发布网页更新' })).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.prereleaseChecks)).toEqual([false]);
    await page.getByRole('button', { name: '检查更新' }).click();
    await expect(page.getByText('当前已是最新版本。')).toBeVisible();
    await page.evaluate(() => { (window as unknown as { fixture: Fixture }).fixture.offers = true; });
    await page.getByRole('button', { name: '检查更新' }).click();
    await page.getByRole('button', { name: '立即更新' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.installs)).toEqual([3]);
    await page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.update('downloading', 4194304));
    await expect(page.getByRole('progressbar')).toHaveAttribute('value', '4194304');
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('button', { name: '打开应用设置' })).toBeVisible();
    await expect(page.locator('.android-update-frame')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.readyAcknowledged)).toBe(1);
    expect(await page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.readyCalls)).toHaveLength(1);
  } finally { await context.setOffline(false).catch(() => {}); await f.db.close(); }
});

test('unified Android does not confirm a signed-in loading placeholder or failed account cache', async ({ page, context }, info) => {
  test.skip(!info.project.metadata.androidShell, 'Android startup bridge integration');
  const f = await fixture();
  let releasePull: (() => void) | undefined;
  try {
    await f.install(context);
    await join(page, 0, f.invitations[0].code);
    await page.route('**/startup-empty', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Isolated startup fixture</title>' }));
    await page.goto('/startup-empty');
    // Only the synthetic account created by this test is reset; historical stores are untouched.
    await page.evaluate(name => new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve(); request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Synthetic cache is still open'));
    }), `little-days-cloud-${room}-${users[0]}`);
    const held = new Promise<void>(resolve => { releasePull = resolve; });
    let pulled = false;
    await page.route(gateway, async route => {
      if (new URL(route.request().url()).pathname.endsWith('cozy_days_pull')) { pulled = true; await held; }
      await route.fallback();
    });
    await page.goto('/');
    await expect.poll(() => pulled).toBe(true);
    await expect(page.getByText('正在打开双人空间…', { exact: true })).toBeVisible();
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
    expect(await page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.readyCalls)).toEqual([]);
    releasePull?.();
    await expect(page.getByRole('button', { name: '打开应用设置' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.readyAcknowledged)).toBe(1);
    await page.addInitScript(name => {
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function(database, version) {
        if (database === name) throw new Error('Synthetic account cache open failure');
        return version === undefined ? open.call(this, database) : open.call(this, database, version);
      };
    }, `little-days-cloud-${room}-${users[0]}`);
    await page.reload();
    await expect(page.getByRole('button', { name: '重试连接', exact: true })).toBeVisible();
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
    expect(await page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.readyCalls)).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.checks)).toEqual([]);
  } finally { releasePull?.(); await f.db.close(); }
});

test('unified Android ready rejection preserves trial protection and blocks automatic update checks', async ({ page, context }, info) => {
  test.skip(!info.project.metadata.androidShell, 'Android startup ACK integration');
  const f = await fixture();
  try {
    await f.install(context, { readyError: true });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '欢迎来到双人空间' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.readyCalls.length)).toBe(1);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
    expect(await page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.readyAcknowledged)).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { fixture: Fixture }).fixture.checks)).toEqual([]);
  } finally { await f.db.close(); }
});

test('initial synchronization quarantines malformed anniversaries and reads the next page', async ({ page, context }) => {
  const f = await fixture();
  try {
    await f.rpc(users[0], 'space', [f.invitations[0].code]);
    const good = {id:202,name:'next page',date:'2023-03-22',calendar:'lunar',lunarDate:{year:2023,month:-2,day:1},
      note:'',icon:'',theme:'生活',color:'pink',yearly:true,createdAt:1,updatedAt:1};
    const insert = (kind: string, id: string, version: number, value: unknown) => f.db.query(
      'insert into cozy_days_private.record(space_id,owner,kind,record_id,version,value) values ($1,$2,$3,$4,$5,$6::jsonb)',
      [room,'',kind,id,version,JSON.stringify(value)]);
    // Simulate pre-existing bad data directly in the isolated database; the new RPC would reject it.
    await insert('anniversary','201',5,{...good,id:201,date:'2023-03-23',unknown:'raw'});
    await insert('anniversary','203',6,'raw scalar');
    for (let i=1;i<=14;i++) {
      const date=`2026-11-${String(i).padStart(2,'0')}`;
      await insert('day',date,i+6,{date,symptoms:[]});
    }
    await insert('anniversary','202',21,good);
    await f.db.query('update cozy_days_private.space set revision=21 where id=$1',[room]);
    await f.install(context);
    await join(page,0,f.invitations[0].code);
    const snapshot = async () => page.evaluate(async ({room,user}) => {
      const request=indexedDB.open(`little-days-cloud-${room}-${user}`);
      const db=await new Promise<IDBDatabase>((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
      const tx=db.transaction(['state','syncConflicts','anniversaries'],'readonly');
      const read=(req: IDBRequest) => new Promise<any>((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
      const [cursor,conflicts,good]=await Promise.all([read(tx.objectStore('state').get('cloud:cursor')),
        read(tx.objectStore('syncConflicts').getAll()),read(tx.objectStore('anniversaries').get(202))]);
      db.close(); return {cursor:cursor?.value,conflicts,good};
    }, {room,user:users[0]});
    await expect.poll(async () => (await snapshot()).cursor).toBe(21);
    const result = await snapshot();
    expect(result.good).toMatchObject({id:202,name:'next page'});
    expect(result.conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({remoteVersion:5,attempted:expect.objectContaining({unknown:'raw'})}),
      expect.objectContaining({remoteVersion:6,attempted:'raw scalar'}),
    ]));
  } finally { await f.db.close(); }
});

test('expired auth pauses sync in place, preserves drafts, resumes on same-account reauth, and guards account switch', async ({ browser }) => {
  const f = await fixture();
  const context = await browser.newContext({ viewport: { width: 393, height: 852 } });
  const page = await context.newPage();
  try {
    await f.install(context);
    f.registerEmail(email(1));
    f.registerEmail(email(2));
    await join(page, 0, f.invitations[0].code);
    await page.evaluate(() => { (window as unknown as { __p21aAlive?: boolean }).__p21aAlive = true; });

    // Start drafting a quick-add todo on HomePage before token expires.
    await page.getByRole('button', { name: '快速记一条待办' }).click();
    const quickInput = page.getByLabel('快速待办内容');
    await quickInput.fill('过期前写到一半的草稿');

    // Expire tokens and trigger sync; page must NOT reload and draft must remain intact.
    f.expireTokens();
    await kick(page);
    const banner = page.locator('.auth-paused-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('登录已过期，同步已暂停');
    await expect(quickInput).toHaveValue('过期前写到一半的草稿');
    expect(await page.evaluate(() => (window as unknown as { __p21aAlive?: boolean }).__p21aAlive)).toBe(true);
    const persisted = await page.evaluate(key => window.localStorage.getItem(key), `cozy-days:page-session:${room}:${users[0]}`);
    expect(persisted).toContain('过期前写到一半的草稿');

    // Local writes continue working offline/paused while network sync stays frozen.
    const rpcCountAtPause = f.requests.rpc;
    await page.getByRole('button', { name: '添加', exact: true }).click();
    await expect(page.getByRole('button', { name: '进入待办手账，今日已完成 0 / 1' })).toBeVisible();
    await openTodos(page);
    await expect(page.getByRole('button', { name: '编辑：过期前写到一半的草稿' })).toBeVisible();
    await returnToIsland(page);
    await kick(page);
    await page.waitForTimeout(300);
    expect(f.requests.rpc).toBe(rpcCountAtPause);

    // Settings and CloudAccount reflect paused state clearly.
    await page.getByRole('button', { name: '打开应用设置' }).click();
    await expect(page.getByRole('button', { name: /账号与同步/ })).toContainText('需重新验证');
    await page.getByRole('button', { name: /账号与同步/ }).click();
    await expect(page.getByText(/登录已过期，同步已暂停 · 1 条待同步/)).toBeVisible();

    // Open reauth modal and test different-account guard first.
    await page.getByRole('button', { name: '重新验证以恢复同步' }).click();
    const modal = page.getByRole('dialog', { name: '重新验证以恢复同步' });
    await expect(modal).toBeVisible();
    await modal.getByLabel('邮箱', { exact: true }).fill(email(1));
    await modal.getByRole('button', { name: '发送验证码' }).click();
    await modal.getByLabel('邮箱验证码').fill('123456');
    await modal.getByRole('button', { name: '验证并恢复同步' }).click();
    const switchDialog = page.getByRole('dialog', { name: '确认切换账号？' });
    await expect(switchDialog).toBeVisible();
    await expect(switchDialog).toContainText(email(1));
    await switchDialog.getByRole('button', { name: '保留当前账号' }).click();
    expect(await page.evaluate(() => (window as unknown as { __p21aAlive?: boolean }).__p21aAlive)).toBe(true);

    // Re-submitting the same email right after resetting verification must NOT bypass the 30s cooldown.
    await modal.getByRole('button', { name: '发送验证码' }).click();
    await expect(modal.getByRole('alert')).toContainText('请等待');
    await modal.getByRole('button', { name: '稍后验证' }).click();
    await expect(modal).toHaveCount(0);

    // Cross-tab same-account reauth automatically unpauses the first tab without reload and uploads pending todo.
    const page2 = await context.newPage();
    if (test.info().project.metadata.androidShell) await mockShell(page2, { current: true }, false);
    await page2.goto('/');
    await expect(page2.getByRole('button', { name: '打开应用设置' })).toBeVisible();
    await kick(page2);
    await expect(page2.locator('.auth-paused-banner')).toBeVisible();
    await page2.locator('.auth-paused-banner').getByRole('button', { name: '重新验证' }).click();
    const modal2 = page2.getByRole('dialog', { name: '重新验证以恢复同步' });
    await modal2.getByRole('button', { name: '发送验证码' }).click();
    await modal2.getByLabel('邮箱验证码').fill('123456');
    await modal2.getByRole('button', { name: '验证并恢复同步' }).click();
    await expect(page2.locator('.auth-paused-banner')).toHaveCount(0);
    await expect(banner).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __p21aAlive?: boolean }).__p21aAlive)).toBe(true);
    await expect.poll(async () => (await f.rpc(users[0], 'pull', [users[0], room, 0]))
      .find((row: any) => row.kind === 'todo')?.value?.text).toBe('过期前写到一半的草稿');
    // Confirming account switch (from page2 while page has an open TodoForm draft) preserves user A's isolated draft.
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await page.getByRole('button', { name: '返回上一页', exact: true }).click();
    await go(page, '待办');
    await page.getByRole('button', { name: '新增待办', exact: true }).click();
    await page.getByRole('textbox', { name: '待办内容' }).fill('A 的未提交待办草稿');
    f.expireTokens();
    await kick(page);
    await kick(page2);
    await expect(page2.locator('.auth-paused-banner')).toBeVisible();
    await page2.locator('.auth-paused-banner').getByRole('button', { name: '重新验证' }).click();
    const switchModal = page2.getByRole('dialog', { name: '重新验证以恢复同步' });
    await switchModal.getByLabel('邮箱', { exact: true }).fill(email(2));
    await switchModal.getByRole('button', { name: '发送验证码' }).click();
    await switchModal.getByLabel('邮箱验证码').fill('123456');
    await switchModal.getByRole('button', { name: '验证并恢复同步' }).click();
    const confirmSwitch = page2.getByRole('dialog', { name: '确认切换账号？' });
    await expect(confirmSwitch).toBeVisible();
    await confirmSwitch.getByRole('button', { name: '切换到此账号' }).click();
    await expect(page2.getByRole('heading', { name: '加入双人空间' })).toBeVisible();
    // Cross-tab account switch reloads tab 1 to isolate account B, while A's draft stays isolated in localStorage for A.
    await expect(page.getByRole('heading', { name: '加入双人空间' })).toBeVisible();
    await page2.close();
    const draftForA = await page.evaluate(key => window.localStorage.getItem(key), `cozy-days:page-session:${room}:${users[0]}`);
    expect(draftForA).toContain('A 的未提交待办草稿');
    await page.getByRole('button', { name: '退出登录' }).click();
    await expect(page.getByRole('heading', { name: '欢迎来到双人空间' })).toBeVisible();
    await join(page, 0);
    await go(page, '待办');
    await page.getByRole('button', { name: '新增待办', exact: true }).click();
    await expect(page.getByRole('textbox', { name: '待办内容' })).toHaveValue('A 的未提交待办草稿');
  } finally {
    await context.close();
    await f.db.close();
  }
});

test('email password login, password setup/update, forgot-password OTP fallback, and password reauth work end-to-end', async ({ page, context }) => {
  const f = await fixture();
  try {
    await f.install(context);
    await join(page, 0, f.invitations[0].code);

    // Set login password from CloudAccount settings (with CloudBase reauthenticate verify_code flow).
    await page.getByRole('button', { name: '打开应用设置' }).click();
    await page.getByRole('button', { name: /账号与同步/ }).click();
    await page.getByRole('button', { name: '设置或修改登录密码' }).click();
    await page.getByRole('button', { name: '发送邮箱验证码' }).click();
    await expect(page.getByText(/安全验证码已发送/)).toBeVisible();
    await page.getByLabel('邮箱安全验证码').fill('123456');
    await page.getByLabel('新密码（8–64 位）').fill('CozyPass2026');
    await page.getByLabel('确认新密码').fill('Mismatch2026');
    await page.getByRole('button', { name: '保存登录密码' }).click();
    await expect(page.getByRole('alert')).toContainText('两次输入的新密码不一致');
    await page.getByLabel('确认新密码').fill('CozyPass2026');
    await page.getByRole('button', { name: '保存登录密码' }).click();
    await expect(page.getByText(/登录密码已保存/)).toBeVisible();
    expect(f.requests.reauthenticate).toBe(1);
    expect(f.requests.password).toBe(1);

    // Sign out and sign back in with password (verifying standard autoComplete attributes & forgot-password fallback).
    await page.getByRole('button', { name: '退出登录', exact: true }).click();
    await page.getByRole('button', { name: '确认退出', exact: true }).click();
    await expect(page.getByRole('heading', { name: '欢迎来到双人空间' })).toBeVisible();
    await page.getByRole('button', { name: '已有账号，登录' }).click();
    await page.getByRole('button', { name: '密码登录' }).click();
    const emailInput = page.getByLabel('邮箱', { exact: true });
    const passwordInput = page.getByLabel('密码', { exact: true });
    await expect(emailInput).toHaveAttribute('autocomplete', 'username');
    await expect(passwordInput).toHaveAttribute('autocomplete', 'current-password');
    await emailInput.fill(email(0));
    await passwordInput.fill('WrongPass123');
    await page.getByRole('button', { name: '密码登录', exact: true }).last().click();
    await expect(page.getByRole('alert')).toContainText('邮箱或密码有误');

    // Forgot password switches back to email OTP while preserving entered email.
    await page.getByRole('button', { name: '忘记密码？改用邮箱验证码登录' }).click();
    await expect(page.getByLabel('邮箱', { exact: true })).toHaveValue(email(0));
    await expect(page.getByRole('button', { name: '发送验证码' })).toBeVisible();

    // Switch back to password mode and sign in cleanly.
    await page.getByRole('button', { name: '密码登录' }).click();
    await page.getByLabel('密码', { exact: true }).fill('CozyPass2026');
    await page.getByRole('button', { name: '密码登录', exact: true }).last().click();
    await expect(page.getByRole('button', { name: '打开应用设置' })).toBeVisible();

    // Token expiry -> in-place password reauth resumes without reload or draft loss.
    await page.evaluate(() => { (window as unknown as { __p21bAlive?: boolean }).__p21bAlive = true; });
    await page.getByRole('button', { name: '快速记一条待办' }).click();
    await page.getByLabel('快速待办内容').fill('密码续登期间的草稿');
    f.expireTokens();
    await kick(page);
    await expect(page.locator('.auth-paused-banner')).toBeVisible();
    await page.locator('.auth-paused-banner').getByRole('button', { name: '重新验证' }).click();
    const modal = page.getByRole('dialog', { name: '重新验证以恢复同步' });
    await modal.getByRole('button', { name: '密码验证' }).click();
    await expect(modal.getByLabel('邮箱', { exact: true })).toHaveAttribute('autocomplete', 'username');
    await expect(modal.getByLabel('密码', { exact: true })).toHaveAttribute('autocomplete', 'current-password');
    await modal.getByLabel('密码', { exact: true }).fill('CozyPass2026');
    await modal.getByRole('button', { name: '验证并恢复同步' }).click();
    await expect(modal).toHaveCount(0);
    await expect(page.locator('.auth-paused-banner')).toHaveCount(0);
    await expect(page.getByLabel('快速待办内容')).toHaveValue('密码续登期间的草稿');
    expect(await page.evaluate(() => (window as unknown as { __p21bAlive?: boolean }).__p21bAlive)).toBe(true);
  } finally {
    await f.db.close();
  }
});

test('mergeThreeWay merges disjoint edits, preserves unknown fields, and blocks coupled or destructive conflicts', () => {
  const baseAnn = {
    id: 101, name: '相识日', date: '2024-05-20', note: '旧备注', theme: '生活',
    icon: '♡', color: 'pink', yearly: true, createdAt: 10, updatedAt: 100, unknownLegacy: { keep: 1 },
  };
  const localAnn = { ...baseAnn, note: 'A 新备注', updatedAt: 200 };
  const remoteAnn = { ...baseAnn, theme: '恋爱', updatedAt: 150, futureField: 'v9' };
  const disjoint = mergeThreeWay('anniversary', baseAnn, localAnn, remoteAnn);
  expect(disjoint).toMatchObject({
    merged: true,
    value: {
      id: 101, name: '相识日', note: 'A 新备注', theme: '恋爱',
      updatedAt: 200, unknownLegacy: { keep: 1 }, futureField: 'v9',
    },
  });

  // Coupled calendar fields must conflict even when different keys were touched.
  const coupled = mergeThreeWay(
    'anniversary',
    baseAnn,
    { ...baseAnn, date: '2024-05-21' },
    { ...baseAnn, yearly: false },
  );
  expect(coupled.merged).toBe(false);

  // Deletion vs edit and periods arrays must never auto-merge.
  expect(mergeThreeWay('todo', { id: 1, text: 'a' }, null, { id: 1, text: 'b' }).merged).toBe(false);
  expect(mergeThreeWay('periods', [{ id: 'p1', start: '2026-11-01' }], [{ id: 'p1', start: '2026-11-02' }], [{ id: 'p1', start: '2026-11-03' }]).merged).toBe(false);

  // Convergent identical edits merge cleanly.
  const sameEdit = mergeThreeWay('day', { date: '2026-11-20', flow: 'light' }, { date: '2026-11-20', flow: 'heavy' }, { date: '2026-11-20', flow: 'heavy' });
  expect(sameEdit).toMatchObject({ merged: true, value: { date: '2026-11-20', flow: 'heavy' } });

  // Own __proto__ unknown JSON property must survive three-way merge and serialization intact.
  const protoBase = JSON.parse('{"id":7,"text":"base","__proto__":{"keep":true}}');
  const protoLocal = JSON.parse('{"id":7,"text":"local","__proto__":{"keep":true}}');
  const protoRemote = JSON.parse('{"id":7,"text":"base","completed":true,"__proto__":{"keep":true}}');
  const protoMerged = mergeThreeWay('todo', protoBase, protoLocal, protoRemote);
  expect(protoMerged.merged).toBe(true);
  if (protoMerged.merged) {
    expect(Object.prototype.hasOwnProperty.call(protoMerged.value, '__proto__')).toBe(true);
    expect(JSON.stringify(protoMerged.value)).toContain('"__proto__":{"keep":true}');
  }

  // Recovery archive validation rejects mismatched inner/outer archive IDs.
  expect(validRecoveryEntries([{
    scope: { spaceId: 's', userId: 'u' },
    cursor: 1,
    syncRecords: [],
    syncConflicts: [],
    categorySnapshots: [],
    resolvedConflicts: [{
      id: 'cloud:resolved-conflict:op1:1',
      value: {
        id: 'cloud:resolved-conflict:wrong',
        resolution: 'keep_remote',
        resolvedAt: 1,
        conflict: { operation: 'op1', kind: 'todo', recordId: '1', attempted: {}, latest: {}, reason: 'version', at: 1 },
      },
    }],
  }])).toBe(false);
});

test('disjoint concurrent edits auto-merge while true conflicts archive on resolution and can be restored', async ({ browser }) => {
  const f = await fixture();
  const aContext = await browser.newContext({ viewport: { width: 393, height: 852 } });
  const bContext = await browser.newContext({ viewport: { width: 393, height: 852 } });
  const a = await aContext.newPage(), b = await bContext.newPage();
  const remoteAnn = async () => (await f.rpc(users[1], 'pull', [users[1], room, 0]))
    .find((row: any) => row.kind === 'anniversary')?.value;
  try {
    await Promise.all([f.install(aContext), f.install(bContext)]);
    await join(a, 0, f.invitations[0].code);
    await join(b, 1, f.invitations[1].code);

    // Create shared anniversary on A and pull on B.
    await go(a, '纪念日');
    await anniversary(a, '周年纪念');
    await expect.poll(async () => (await remoteAnn())?.name).toBe('周年纪念');
    await go(b, '纪念日');
    await kick(b);
    await expect(detail(b, '周年纪念')).toBeVisible();

    // Disjoint edits: A edits note offline; B edits theme online.
    await aContext.setOffline(true);
    const cardA = await openAnniversaryDetails(a, '周年纪念');
    await cardA.getByRole('button', { name: '编辑', exact: true }).click();
    const formA = a.getByRole('dialog');
    await formA.getByLabel('备注').fill('A 的新备注');
    await formA.getByRole('button', { name: '保存', exact: true }).click();
    await expect(formA).toHaveCount(0);
    await cardA.getByRole('button', { name: '翻回正面', exact: true }).click();

    const cardB = await openAnniversaryDetails(b, '周年纪念');
    await cardB.getByRole('button', { name: '编辑', exact: true }).click();
    const formB = b.getByRole('dialog');
    await formB.getByRole('group', { name: '主题' }).getByRole('button', { name: '恋爱' }).click();
    await formB.getByRole('button', { name: '保存', exact: true }).click();
    await expect(formB).toHaveCount(0);
    await cardB.getByRole('button', { name: '翻回正面', exact: true }).click();
    await expect.poll(async () => (await remoteAnn())?.theme).toBe('恋爱');

    // A reconnects -> auto-merges without conflict; cloud receives both note and theme.
    await aContext.setOffline(false);
    await kick(a);
    await expect.poll(async () => {
      const value = await remoteAnn();
      return value ? { note: value.note, theme: value.theme } : null;
    }).toEqual({ note: 'A 的新备注', theme: '恋爱' });
    await settings(a);
    await expect(a.getByRole('heading', { name: '同步冲突' })).toHaveCount(0);
    await a.getByRole('button', { name: '返回设置', exact: true }).click();
    await a.getByRole('button', { name: '返回上一页', exact: true }).click();

    // True same-field conflict: A and B both rename the anniversary concurrently.
    await go(b, '纪念日');
    await kick(b);
    await aContext.setOffline(true);
    await go(a, '纪念日');
    await anniversary(a, 'A 冲突标题', '周年纪念');
    await anniversary(b, 'B 冲突标题', '周年纪念');
    await expect.poll(async () => (await remoteAnn())?.name).toBe('B 冲突标题');

    await aContext.setOffline(false);
    await settings(a);
    await expect(a.getByRole('heading', { name: '同步冲突' })).toBeVisible();
    await a.getByRole('button', { name: '保留云端版本' }).click();
    const confirmDiscard = a.getByRole('dialog', { name: '放弃这份本机修改？' });
    await expect(confirmDiscard).toContainText('可恢复归档');
    await confirmDiscard.getByRole('button', { name: '确认放弃修改' }).click();
    await expect(a.getByRole('heading', { name: '同步冲突' })).toHaveCount(0);

    // Resolved conflict moved into recoverable archive and can be restored back to conflicts.
    const archiveSummary = a.getByText('已解决冲突归档（1 条）');
    await expect(archiveSummary).toBeVisible();
    await archiveSummary.click();
    await expect(a.getByText(/A 冲突标题/)).toBeVisible();
    await a.getByRole('button', { name: '恢复到冲突列表' }).click();
    await expect(a.getByRole('heading', { name: '同步冲突' })).toBeVisible();
    await expect(a.getByText('已解决冲突归档（1 条）')).toHaveCount(0);
  } finally {
    await Promise.all([aContext.close(), bContext.close()]);
    await f.db.close();
  }
});
