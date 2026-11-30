import { localId } from './localId';
import type { CloudRecord, CloudScope, PushResponse, SyncAttempt } from './cloudTypes';
import { resolveCloudbaseGateway } from './cloudbaseGateway';

const envId = 'vicarious-cardinal-d6c5m0ec4d9c0';
const defaultGateway = 'https://' + envId + '.api.tcloudbasegateway.com';
const gateway = resolveCloudbaseGateway(import.meta.env.MODE, import.meta.env.VITE_CLOUDBASE_API_BASE, defaultGateway);
const authKey = 'cozy-days:cloud-auth:' + envId;
const deviceKey = authKey + ':device';
const publishableKey = import.meta.env.VITE_CLOUDBASE_PUBLISHABLE_KEY?.trim();

export type Session = {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  generation?: string;
  scope?: CloudScope;
};

export function sessionGeneration(value: Session | null | undefined): string | undefined {
  return value ? (value.generation ?? value.refreshToken) : undefined;
}

function withAuthLock<T>(task: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request(authKey, task) : task();
}

type TokenResponse = {
  sub?: string;
  access_token: string;
  refresh_token: string;
  expires_in: number;
};

export class CloudError extends Error {
  constructor(public status: number, public code: string, public authGeneration?: string) { super(code); }
  get retryable() { return !this.status || this.status >= 500 || this.status === 429; }
  get authRequired() {
    return this.status === 401 || this.code === 'COZY_AUTH_REQUIRED' || this.code === 'COZY_SPACE_REQUIRED';
  }
}

function getDeviceId() {
  const existing = localStorage.getItem(deviceKey);
  if (existing) return existing;
  const id = localId();
  localStorage.setItem(deviceKey, id);
  return id;
}

async function request<T>(
  path: string,
  body: object,
  token?: string,
  keepalive = false,
  method: 'POST' | 'PATCH' = 'POST',
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'x-device-id': getDeviceId() };
  if (publishableKey) headers.apikey = publishableKey;
  if (token) headers.Authorization = 'Bearer ' + token;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(gateway + path, {
      method, headers, body: JSON.stringify(body), signal: controller.signal,
      cache: 'no-store', credentials: 'omit', keepalive,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || data?.error) {
      const message = typeof data?.message === 'string' ? data.message : '';
      const cozyCode = /^COZY_[A-Z_]+$/.test(message) ? message : '';
      const description = typeof data?.error_description === 'string' ? data.error_description : message;
      const providerCode = String(data?.error ?? data?.code ?? 'CLOUD_REQUEST_FAILED').toLowerCase();
      const missing = providerCode === 'user_not_found' ||
        (providerCode === 'failed_precondition' && /账号不存在|未绑定账号|user (?:does not exist|not found)/i.test(description));
      const exists = providerCode === 'already_exists' || providerCode === 'user_already_exists' ||
        (providerCode === 'failed_precondition' && /账号已存在|已绑定账号|already (?:registered|exists)/i.test(description));
      const badCredentials = providerCode === 'invalid_username_or_password' || providerCode === 'invalid_credentials'
        || providerCode === 'invalid_password' || /密码错误|用户名或密码|invalid (?:username|password|credentials)/i.test(description);
      const weakPassword = providerCode === 'weak_password' || providerCode === 'invalid_password_format'
        || /密码强度|密码长度|password.*(?:weak|short|complexity)/i.test(description);
      const passwordUnavailable = providerCode === 'password_not_set' || providerCode === 'proxy_path_denied'
        || providerCode === 'proxy_method_denied' || /未设置密码|未开启密码|password.*(?:disabled|not set)/i.test(description);
      const mapped = missing ? 'ACCOUNT_NOT_FOUND'
        : exists ? 'ACCOUNT_EXISTS'
        : badCredentials ? 'INVALID_CREDENTIALS'
        : weakPassword ? 'WEAK_PASSWORD'
        : passwordUnavailable ? 'PASSWORD_UNAVAILABLE'
        : providerCode;
      throw new CloudError(response.status, cozyCode || mapped);
    }
    return data as T;
  } catch (error) {
    if (error instanceof CloudError) throw error;
    throw new CloudError(0, 'NETWORK_UNAVAILABLE');
  } finally {
    clearTimeout(timeout);
  }
}

export function session(): Session | null {
  const raw = localStorage.getItem(authKey);
  if (!raw) return null;
  try {
    const value: Session = JSON.parse(raw);
    return typeof value.userId === 'string' && typeof value.accessToken === 'string'
      && typeof value.refreshToken === 'string' && Number.isFinite(value.expiresAt) ? value : null;
  } catch { return null; }
}
const saveSession = (value: Session) => localStorage.setItem(authKey, JSON.stringify(value));

export function watchSession(read: (next: Session | null) => void) {
  const listener = (event: StorageEvent) => { if (event.key === authKey || event.key === null) read(session()); };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

function fromTokens(value: TokenResponse, email: string): Session {
  const userId = value?.sub;
  if (typeof userId !== 'string' || !userId.length || userId.length > 64
    || typeof value.access_token !== 'string' || !value.access_token || typeof value.refresh_token !== 'string' || !value.refresh_token
    || !Number.isFinite(value.expires_in) || value.expires_in <= 0) throw new CloudError(502, 'INVALID_TOKEN_RESPONSE');
  return { userId, accessToken: value.access_token, refreshToken: value.refresh_token,
    expiresAt: Date.now() + value.expires_in * 1000, generation: localId(), email };
}

export async function sendEmailCode(email: string, register: boolean) {
  const data = await request<{ verification_id: string; is_user?: boolean }>('/auth/v1/verification', {
    email, target: register ? 'ANY' : 'USER',
  });
  if (register && data?.is_user === true) throw new CloudError(409, 'ACCOUNT_EXISTS');
  if (!register && data?.is_user === false) throw new CloudError(400, 'ACCOUNT_NOT_FOUND');
  if (!data?.verification_id) throw new CloudError(502, 'INVALID_VERIFICATION_RESPONSE');
  return data.verification_id;
}

export async function verifyEmailCode(verificationId: string, code: string) {
  const verified = await request<{ verification_token: string }>('/auth/v1/verification/verify', {
    verification_id: verificationId, verification_code: code,
  });
  if (!verified?.verification_token) throw new CloudError(502, 'INVALID_VERIFICATION_RESPONSE');
  return verified.verification_token;
}

export async function authenticate(email: string, verificationToken: string, register: boolean, password?: string) {
  const start = sessionGeneration(session());
  const body = {
    verification_token: verificationToken,
    ...(register ? { email } : {}),
    ...(register && password ? { password } : {}),
  };
  const next = fromTokens(await request<TokenResponse>(register ? '/auth/v1/signup' : '/auth/v1/signin', body), email);
  return withAuthLock(async () => {
    if (sessionGeneration(session()) !== start) throw new CloudError(401, 'SESSION_CHANGED');
    saveSession(next);
    return next;
  });
}

export async function authenticateWithPassword(email: string, password: string) {
  const start = sessionGeneration(session());
  const next = fromTokens(await request<TokenResponse>('/auth/v1/signin', {
    username: email,
    password,
  }), email);
  return withAuthLock(async () => {
    if (sessionGeneration(session()) !== start) throw new CloudError(401, 'SESSION_CHANGED');
    saveSession(next);
    return next;
  });
}

export async function reauthenticate(email: string, verificationToken: string, expectedUserId: string) {
  const start = session();
  const startGeneration = sessionGeneration(start);
  if (start?.userId !== expectedUserId || !startGeneration) throw new CloudError(401, 'SESSION_CHANGED');
  const next = fromTokens(await request<TokenResponse>('/auth/v1/signin', {
    verification_token: verificationToken,
  }), email);
  return withAuthLock(async () => {
    const current = session();
    if (current?.userId !== expectedUserId || sessionGeneration(current) !== startGeneration) {
      throw new CloudError(401, 'SESSION_CHANGED');
    }
    if (next.userId !== expectedUserId) {
      return { matched: false as const, session: next, expectedGeneration: startGeneration };
    }
    const saved: Session = { ...next, scope: current.scope };
    saveSession(saved);
    return { matched: true as const, session: saved };
  });
}

export async function reauthenticateWithPassword(email: string, password: string, expectedUserId: string) {
  const start = session();
  const startGeneration = sessionGeneration(start);
  if (start?.userId !== expectedUserId || !startGeneration) throw new CloudError(401, 'SESSION_CHANGED');
  const next = fromTokens(await request<TokenResponse>('/auth/v1/signin', {
    username: email,
    password,
  }), email);
  return withAuthLock(async () => {
    const current = session();
    if (current?.userId !== expectedUserId || sessionGeneration(current) !== startGeneration) {
      throw new CloudError(401, 'SESSION_CHANGED');
    }
    if (next.userId !== expectedUserId) {
      return { matched: false as const, session: next, expectedGeneration: startGeneration };
    }
    const saved: Session = { ...next, scope: current.scope };
    saveSession(saved);
    return { matched: true as const, session: saved };
  });
}

export async function sendPasswordVerifyCode(userId: string) {
  const path = '/auth/v1/user/reauthenticate';
  const auth = await tokenFor(userId);
  try {
    await request(path, { verify_opt: 'email_code' }, auth.token, false, 'POST');
  } catch (error) {
    if (error instanceof CloudError && error.status === 401 && !error.code.startsWith('COZY_')) {
      if (sessionGeneration(session()) !== auth.generation) throw new CloudError(401, 'SESSION_CHANGED');
      const refreshed = await tokenFor(userId, auth.token);
      await request(path, { verify_opt: 'email_code' }, refreshed.token, false, 'POST');
      return;
    }
    throw error;
  }
}

export async function updatePassword(userId: string, options: {
  newPassword: string;
  verifyCode: string;
  oldPassword?: string;
}) {
  const path = '/auth/v1/user/password';
  const body = {
    new_password: options.newPassword,
    confirm_password: options.newPassword,
    verify_code: options.verifyCode,
    ...(options.oldPassword ? { old_password: options.oldPassword } : {}),
  };
  const auth = await tokenFor(userId);
  try {
    await request(path, body, auth.token, false, 'PATCH');
  } catch (error) {
    if (error instanceof CloudError && error.status === 401 && !error.code.startsWith('COZY_')) {
      // Never replay a password update across a different login generation.
      if (sessionGeneration(session()) !== auth.generation) throw new CloudError(401, 'SESSION_CHANGED');
      const refreshed = await tokenFor(userId, auth.token);
      await request(path, body, refreshed.token, false, 'PATCH');
      return;
    }
    throw error;
  }
}

export async function commitSession(next: Session, expectedUserId: string, expectedGeneration: string) {
  const previousToken = await withAuthLock(async () => {
    const current = session();
    if (current?.userId !== expectedUserId || sessionGeneration(current) !== expectedGeneration) {
      throw new CloudError(401, 'SESSION_CHANGED');
    }
    saveSession({ ...next, generation: localId() });
    return current.userId !== next.userId ? current.accessToken : undefined;
  });
  if (previousToken && navigator.onLine) {
    await request('/auth/v1/user/signout', {}, previousToken, true).catch(() => {});
  }
}

// A device can have multiple tabs. Serialize refresh-token rotation and re-read
// the shared value inside the lock. A late response cannot undo sign-out.
let refreshTask: Promise<{ token: string; generation: string }> | undefined;
function tokenFor(userId: string, rejectedToken?: string): Promise<{ token: string; generation: string }> {
  const refresh = async () => {
    const current = session();
    const currentGen = sessionGeneration(current);
    if (current?.userId !== userId || !currentGen) throw new CloudError(401, 'SESSION_CHANGED');
    if (current.expiresAt > Date.now() + 45000 && (!rejectedToken || current.accessToken !== rejectedToken)) {
      return { token: current.accessToken, generation: currentGen };
    }
    let refreshed: Session;
    try {
      refreshed = fromTokens(await request<TokenResponse>('/auth/v1/token', {
        grant_type: 'refresh_token', refresh_token: current.refreshToken,
      }), current.email);
    } catch (error) {
      const newer = session();
      const newerGen = sessionGeneration(newer);
      if (newer?.userId === userId && newerGen && newerGen !== currentGen) {
        return { token: newer.accessToken, generation: newerGen };
      }
      if (error instanceof CloudError && [400, 401, 403].includes(error.status)) {
        throw new CloudError(401, 'SESSION_EXPIRED', currentGen);
      }
      throw error;
    }
    const active = session();
    const activeGen = sessionGeneration(active);
    if (active?.userId !== userId || refreshed.userId !== userId || !activeGen) {
      throw new CloudError(401, 'SESSION_CHANGED');
    }
    if (activeGen !== currentGen) return { token: active.accessToken, generation: activeGen };
    const saved: Session = { ...refreshed, scope: active.scope };
    saveSession(saved);
    return { token: saved.accessToken, generation: sessionGeneration(saved)! };
  };
  if (refreshTask) return refreshTask;
  refreshTask = withAuthLock(refresh).finally(() => { refreshTask = undefined; });
  return refreshTask;
}

async function rpc<T>(userId: string, name: string, body: object): Promise<T> {
  const path = '/v1/rdb/rest/rpc/' + name;
  let auth = await tokenFor(userId);
  try { return await request<T>(path, body, auth.token); }
  catch (error) {
    if (error instanceof CloudError && error.status === 401 && !error.code.startsWith('COZY_')) {
      auth = await tokenFor(userId, auth.token);
      try { return await request<T>(path, body, auth.token); }
      catch (retryError) {
        if (retryError instanceof CloudError && retryError.authRequired && !retryError.authGeneration) {
          retryError.authGeneration = auth.generation;
        }
        throw retryError;
      }
    }
    if (error instanceof CloudError && error.authRequired && !error.authGeneration) {
      error.authGeneration = auth.generation;
    }
    throw error;
  }
}

export async function lookupSpace(userId: string, invite?: string): Promise<CloudScope | null> {
  const scope = await rpc<CloudScope | null>(userId, 'cozy_days_space', { p_invite: invite ?? null });
  if (scope === null) return null;
  if (scope.userId !== userId || typeof scope.spaceId !== 'string' || ![1, 2].includes(scope.members)) {
    throw new CloudError(502, 'INVALID_SPACE_RESPONSE');
  }
  const current = session();
  if (current?.userId !== userId) throw new CloudError(401, 'SESSION_CHANGED');
  saveSession({ ...current, scope });
  return scope;
}

export function pullCloud(scope: CloudScope, cursor: number) {
  return rpc<CloudRecord[]>(scope.userId, 'cozy_days_pull', {
    p_user: scope.userId, p_space: scope.spaceId, p_after: cursor,
  });
}
export function pushCloud(scope: CloudScope, kind: CloudRecord['kind'], id: string, attempt: SyncAttempt) {
  return rpc<PushResponse>(scope.userId, 'cozy_days_push', {
    p_user: scope.userId, p_space: scope.spaceId, p_kind: kind, p_id: id,
    p_operation: attempt.operation, p_base: attempt.version, p_value: attempt.value,
  });
}

export async function forgetSession() {
  const current = session();
  localStorage.removeItem(authKey);
  if (current && navigator.onLine) {
    await request('/auth/v1/user/signout', {}, current.accessToken, true).catch(() => {});
  }
}
