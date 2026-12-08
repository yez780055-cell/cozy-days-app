import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Asset } from '../../components/Asset';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { persistPageSession } from '../../app/pageSession';
import {
  authenticate, authenticateWithPassword, CloudError, commitSession, forgetSession, lookupSpace,
  reauthenticate, reauthenticateWithPassword, sendEmailCode, session, sessionGeneration,
  verifyEmailCode, watchSession, type Session,
} from '../../data/cloudbase';
import { cloudScope, openCloudDatabase } from '../../data/localDatabase';
import { useCloudPeriodDatabase } from '../../data/periodDatabase';
import { watchCloudCache } from '../../data/cloudStore';
import { initializeCloudCache, startCloudSync, type SyncStatus } from '../../data/cloudSync';
import type { CloudScope } from '../../data/cloudTypes';
import { setPeriodRecoveryScope } from '../period/recovery';
import { AccountContext } from './CloudAccount';
import './cloud.css';
import { publishStartupSurface } from '../../native/startupReadiness';

type Page = 'loading' | 'welcome' | 'signin' | 'signup' | 'invite' | 'ready' | 'retry' | 'exiting';
type Setup = { invitation?: string; retryPage?: 'signup' | 'invite' };
type AuthMode = 'code' | 'password';
type ProofCache = { verification: string; code: string; token: string };
let opening: Promise<void> | undefined;

async function openScope(scope: CloudScope) {
  if (!opening) {
    opening = (async () => {
      await openCloudDatabase(scope);
      useCloudPeriodDatabase();
      const key = scope.spaceId + ':' + scope.userId;
      setPeriodRecoveryScope(key);
      watchCloudCache(key);
    })().catch(error => { opening = undefined; throw error; });
  }
  await opening;
  if (cloudScope?.userId !== scope.userId || cloudScope?.spaceId !== scope.spaceId) {
    throw new CloudError(401, 'SESSION_CHANGED');
  }
  await initializeCloudCache(scope);
}

function message(error: unknown) {
  if (!(error instanceof CloudError)) return '暂时无法读取本机记录，请检查浏览器的存储设置。';
  if (error.code === 'ACCOUNT_NOT_FOUND') return '这个邮箱还没有账号。可以用此邮箱注册。';
  if (error.code === 'ACCOUNT_EXISTS') return '这个邮箱已经注册。请登录后继续。';
  if (error.code === 'INVALID_CREDENTIALS') return '邮箱或密码有误。请检查后重试，或改用邮箱验证码登录。';
  if (error.code === 'WEAK_PASSWORD') return '密码需为 8–64 位，建议包含字母和数字。';
  if (error.code === 'PASSWORD_UNAVAILABLE') return '当前账号尚未设置密码或云端暂未开启密码登录，请改用邮箱验证码登录。';
  if (error.code === 'COZY_INVITE_INVALID') return '邀请码无效、已使用或已过期。';
  if (error.code === 'invalid_verification_code') return '邮箱验证码有误或已过期。请检查后重试，或重新发送。';
  if (error.status === 429) return '操作太频繁，请稍后重试。';
  if (error.code === 'captcha_required') return '云端暂时限制验证码请求，请稍后重试。';
  if (error.code === 'COZY_AUTH_REQUIRED') return '云端暂时无法确认邮箱验证状态。可重试，或重新验证邮箱。';
  if (error.authRequired) return '登录已过期，请重新验证邮箱。';
  if (error.status === 0) return '暂时无法连接，请在联网后重试。';
  if (error.status === 404 || error.code === 'pgrst202') return '云端空间尚未初始化。';
  return '请求没有完成，请检查输入后重试。';
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

async function resolveVerifiedProof(
  proofRef: { current?: ProofCache },
  verificationId: string,
  rawCode: string,
) {
  const trimmedCode = rawCode.trim();
  if (proofRef.current?.verification !== verificationId || proofRef.current.code !== trimmedCode) {
    proofRef.current = {
      verification: verificationId,
      code: trimmedCode,
      token: await verifyEmailCode(verificationId, trimmedCode),
    };
  }
  return proofRef.current.token;
}

function useEmailCooldown(
  targetEmail: string,
  cooldownUntilByEmail: { current: Map<string, number> },
) {
  const [seconds, setSeconds] = useState(0);

  const remainingFor = useCallback((email: string) => {
    const until = cooldownUntilByEmail.current.get(normalizeEmail(email)) ?? 0;
    return Math.max(0, Math.ceil((until - Date.now()) / 1000));
  }, [cooldownUntilByEmail]);

  const sync = useCallback((email: string) => {
    setSeconds(remainingFor(email));
  }, [remainingFor]);

  const start = useCallback((email: string) => {
    cooldownUntilByEmail.current.set(normalizeEmail(email), Date.now() + 30000);
    setSeconds(30);
  }, [cooldownUntilByEmail]);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => sync(targetEmail), 1000);
    return () => clearTimeout(timer);
  }, [seconds, targetEmail, sync]);

  return { seconds, remainingFor, sync, start };
}

function AuthModeToggle({
  label,
  mode,
  passwordLabel,
  disabled,
  onSelectCode,
  onSelectPassword,
}: {
  label: string;
  mode: AuthMode;
  passwordLabel: string;
  disabled: boolean;
  onSelectCode: () => void;
  onSelectPassword: () => void;
}) {
  return (
    <div className="cloud-auth-mode" role="group" aria-label={label}>
      <button type="button" aria-pressed={mode === 'code'} disabled={disabled} onClick={onSelectCode}>邮箱验证码</button>
      <button type="button" aria-pressed={mode === 'password'} disabled={disabled} onClick={onSelectPassword}>{passwordLabel}</button>
    </div>
  );
}

function SecretField({
  id,
  label,
  shown,
  onToggle,
  inputClassName,
  name,
  autoComplete,
  required,
  minLength,
  maxLength,
  pattern,
  placeholder,
  value,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  shown: boolean;
  onToggle: () => void;
  inputClassName?: string;
  name?: string;
  autoComplete: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  placeholder?: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="cloud-invite-field">
      <div className="cloud-invite-label">
        <label htmlFor={id}>{label}</label>
        <button type="button" className="cloud-invite-toggle" onClick={onToggle}>
          {shown ? '隐藏' : '显示'}
        </button>
      </div>
      <input
        id={id}
        className={inputClassName}
        name={name}
        type={shown ? 'text' : 'password'}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        pattern={pattern}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={event => onChange(event.currentTarget.value)}
      />
    </div>
  );
}

function VerificationActions({
  cooldown,
  disabled,
  onResend,
  onSwitchEmail,
}: {
  cooldown: number;
  disabled: boolean;
  onResend: () => void;
  onSwitchEmail: () => void;
}) {
  return (
    <div className="cloud-actions">
      <Button type="button" variant="soft" disabled={disabled || cooldown > 0} onClick={onResend}>
        {cooldown > 0 ? `重新发送 (${cooldown}s)` : '重新发送验证码'}
      </Button>
      <Button type="button" variant="ghost" disabled={disabled} onClick={onSwitchEmail}>更换邮箱</Button>
    </div>
  );
}

export function CloudGate({ children }: { children: ReactNode }) {
  const [page, setPage] = useState<Page>('loading');
  const [stepDir, setStepDir] = useState<'' | 'forward' | 'backward'>('');
  const entrySurface = useRef<HTMLElement>(null);
  const [email, setEmail] = useState('');
  const [signinMode, setSigninMode] = useState<AuthMode>('code');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [verification, setVerification] = useState('');
  const [verificationEmail, setVerificationEmail] = useState('');
  const [code, setCode] = useState('');
  const [invite, setInvite] = useState('');
  const [showInvite, setShowInvite] = useState(true);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scope, setScope] = useState<CloudScope>();
  const [status, setStatus] = useState<SyncStatus>({ phase: 'waiting', pending: 0, conflicts: [] });
  const [authPaused, setAuthPaused] = useState(false);
  const [authPauseReason, setAuthPauseReason] = useState('');
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthMode, setReauthMode] = useState<AuthMode>('code');
  const [reauthEmail, setReauthEmail] = useState('');
  const [reauthPassword, setReauthPassword] = useState('');
  const [showReauthPassword, setShowReauthPassword] = useState(false);
  const [reauthVerification, setReauthVerification] = useState('');
  const [reauthVerificationEmail, setReauthVerificationEmail] = useState('');
  const [reauthCode, setReauthCode] = useState('');
  const [reauthError, setReauthError] = useState('');
  const [reauthBusy, setReauthBusy] = useState(false);
  const [pendingSwitch, setPendingSwitch] = useState<{ session: Session; expectedGeneration: string } | null>(null);
  const engine = useRef<ReturnType<typeof startCloudSync>>();
  const openingAccount = useRef<Promise<void>>();
  const exiting = useRef(false);
  const submitting = useRef(false);
  const reauthSubmitting = useRef(false);
  const authPausedRef = useRef(false);
  const pausedSessionKey = useRef<string | undefined>(undefined);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const reauthCodeInputRef = useRef<HTMLInputElement>(null);
  const cooldownUntilByEmail = useRef(new Map<string, number>());
  const proof = useRef<ProofCache>();
  const reauthProof = useRef<ProofCache>();
  const cooldown = useEmailCooldown(email, cooldownUntilByEmail);
  const reauthCooldown = useEmailCooldown(reauthEmail, cooldownUntilByEmail);

  const signOut = useCallback(() => {
    if (exiting.current) return;
    exiting.current = true;
    engine.current?.stop();
    persistPageSession();
    setReauthOpen(false);
    setPage('exiting');
    void forgetSession().finally(() => location.reload());
  }, []);

  const resetReauthVerification = useCallback(() => {
    setReauthVerification('');
    setReauthVerificationEmail('');
    setReauthCode('');
    setReauthPassword('');
    setShowReauthPassword(false);
    reauthProof.current = undefined;
    setReauthError('');
    setPendingSwitch(null);
  }, []);

  const closeReauthModal = useCallback(() => {
    setReauthOpen(false);
    setReauthPassword('');
    setShowReauthPassword(false);
    setPendingSwitch(null);
    setReauthError('');
  }, []);

  const pauseAuth = useCallback((reason: CloudError, failedGeneration?: string) => {
    persistPageSession();
    pausedSessionKey.current = failedGeneration ?? sessionGeneration(session());
    authPausedRef.current = true;
    setAuthPaused(true);
    setAuthPauseReason(message(reason));
  }, []);

  const resumeFromPause = useCallback((nextEmail?: string) => {
    pausedSessionKey.current = undefined;
    authPausedRef.current = false;
    setAuthPaused(false);
    setAuthPauseReason('');
    setReauthOpen(false);
    resetReauthVerification();
    if (nextEmail) setEmail(nextEmail);
    engine.current?.resume();
  }, [resetReauthVerification]);

  const openReauth = useCallback(() => {
    setReauthEmail(current => current || email);
    setReauthError('');
    setPendingSwitch(null);
    setReauthOpen(true);
  }, [email]);

  const openAccount = useCallback(({ invitation, retryPage }: Setup = {}) => {
    if (openingAccount.current) return openingAccount.current;
    openingAccount.current = (async () => {
      const current = session();
      if (!current) { setPage('welcome'); return; }
      setEmail(current.email);
      try {
        const linked = current.scope ?? await lookupSpace(current.userId, invitation);
        if (exiting.current || session()?.userId !== current.userId) return;
        if (!linked) { setPage('invite'); return; }
        await openScope(linked);
        if (exiting.current || session()?.userId !== current.userId) return;
        setScope(linked);
        setPage('ready');
      } catch (reason) {
        if (exiting.current) return;
        setError(message(reason));
        setErrorCode(reason instanceof CloudError ? reason.code : '');
        setPage(retryPage ?? 'retry');
      }
    })().finally(() => { openingAccount.current = undefined; });
    return openingAccount.current;
  }, []);

  useEffect(() => {
    if (!window.isSecureContext) return;
    void openAccount();
    return watchSession(next => {
      if (exiting.current) return;
      if (!next || (cloudScope && next.userId !== cloudScope.userId)) {
        exiting.current = true;
        engine.current?.stop();
        persistPageSession();
        setReauthOpen(false);
        setPage('exiting');
        location.reload();
      } else if (cloudScope && next.userId === cloudScope.userId) {
        const nextGen = sessionGeneration(next);
        if (authPausedRef.current && nextGen && nextGen !== pausedSessionKey.current) {
          resumeFromPause(next.email);
        }
      } else if (!cloudScope) {
        void openAccount();
      }
    });
  }, [openAccount, resumeFromPause]);

  const activeSpaceId = scope?.spaceId;
  const activeUserId = scope?.userId;
  useEffect(() => {
    if (!activeSpaceId || !activeUserId || page !== 'ready') return;
    const syncScope: CloudScope = { spaceId: activeSpaceId, userId: activeUserId, members: 1 };
    const sync = startCloudSync(syncScope, setStatus, pauseAuth);
    engine.current = sync;
    const updateMembers = () => {
      if (!navigator.onLine || authPausedRef.current) return;
      const reqGen = sessionGeneration(session());
      void lookupSpace(activeUserId).then(next => {
        if (!next || exiting.current || authPausedRef.current) return;
        if (sessionGeneration(session()) !== reqGen) return;
        setScope(current => current && current.spaceId === next.spaceId && current.userId === next.userId && current.members === next.members
          ? current : next);
      }).catch(() => {});
    };
    const timer = window.setInterval(updateMembers, 30000);
    return () => { sync.stop(); clearInterval(timer); };
  }, [activeSpaceId, activeUserId, page, pauseAuth]);

  function resetVerification() {
    setVerification('');
    setVerificationEmail('');
    setCode('');
    setPassword('');
    setShowPassword(false);
    proof.current = undefined;
    setError('');
    setErrorCode('');
  }

  useEffect(() => {
    if (reauthOpen && reauthVerification && !pendingSwitch) {
      reauthCooldown.sync(reauthEmail);
      reauthCodeInputRef.current?.focus();
    }
  }, [reauthOpen, reauthVerification, pendingSwitch, reauthEmail, reauthCooldown.sync]);

  async function sendReauthCode(target: string) {
    const remaining = reauthCooldown.remainingFor(target);
    if (remaining > 0) {
      reauthCooldown.sync(target);
      setReauthError(`请等待 ${remaining} 秒后再重新发送验证码。`);
      return;
    }
    const nextId = await sendEmailCode(target, false);
    setReauthVerification(nextId);
    setReauthVerificationEmail(normalizeEmail(target));
    setReauthCode('');
    reauthProof.current = undefined;
    reauthCooldown.start(target);
  }

  async function resendReauthCode() {
    const target = reauthEmail.trim();
    if (reauthSubmitting.current || !target) return;
    reauthSubmitting.current = true;
    setReauthBusy(true);
    setReauthError('');
    try {
      await sendReauthCode(target);
    } catch (reason) {
      setReauthError(message(reason));
    } finally {
      reauthSubmitting.current = false;
      setReauthBusy(false);
    }
  }

  async function submitReauth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reauthSubmitting.current || !scope) return;
    const target = reauthEmail.trim();
    if (!target) return;
    reauthSubmitting.current = true;
    setReauthBusy(true);
    setReauthError('');
    try {
      if (reauthMode === 'password') {
        const result = await reauthenticateWithPassword(target, reauthPassword, scope.userId);
        setReauthPassword('');
        setShowReauthPassword(false);
        if (result.matched) resumeFromPause(result.session.email);
        else setPendingSwitch({ session: result.session, expectedGeneration: result.expectedGeneration });
      } else if (!reauthVerification || reauthVerificationEmail !== normalizeEmail(target)) {
        await sendReauthCode(target);
      } else {
        const token = await resolveVerifiedProof(reauthProof, reauthVerification, reauthCode);
        const result = await reauthenticate(target, token, scope.userId);
        if (result.matched) resumeFromPause(result.session.email);
        else setPendingSwitch({ session: result.session, expectedGeneration: result.expectedGeneration });
      }
    } catch (reason) {
      if (reauthMode === 'password') {
        setReauthPassword('');
        setShowReauthPassword(false);
      }
      setReauthError(message(reason));
    } finally {
      reauthSubmitting.current = false;
      setReauthBusy(false);
    }
  }

  async function confirmSwitchAccount() {
    if (!pendingSwitch || !scope || exiting.current) return;
    exiting.current = true;
    engine.current?.stop();
    persistPageSession();
    setReauthOpen(false);
    setPage('exiting');
    try {
      await commitSession(pendingSwitch.session, scope.userId, pendingSwitch.expectedGeneration);
    } finally {
      location.reload();
    }
  }

  useEffect(() => {
    if (verification && !emailVerified) {
      cooldown.sync(email);
      codeInputRef.current?.focus();
    }
  }, [verification, emailVerified, email, cooldown.sync]);

  async function resendCode() {
    if (submitting.current || !email.trim()) return;
    if (cooldown.remainingFor(email) > 0) {
      cooldown.sync(email);
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    setErrorCode('');
    try {
      const nextId = await sendEmailCode(email.trim(), page === 'signup');
      setVerification(nextId);
      setVerificationEmail(normalizeEmail(email));
      setCode('');
      proof.current = undefined;
      cooldown.start(email);
    } catch (reason) {
      setError(message(reason));
      setErrorCode(reason instanceof CloudError ? reason.code : '');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function choose(next: 'signin' | 'signup' | 'welcome') {
    resetVerification();
    setPassword('');
    setStepDir(next === 'welcome' ? 'backward' : 'forward');
    setPage(next);
  }

  async function reverify() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      await forgetSession();
      const next = page === 'signup' ? 'signin' : page === 'invite' ? 'signin' : 'welcome';
      setEmailVerified(false);
      choose(next);
    } catch (reason) {
      setError(message(reason));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError(''); setErrorCode('');
    const invitation = normalizeEmail(invite);
    try {
      if (page === 'invite' || (page === 'signup' && emailVerified)) {
        await openAccount({ invitation, retryPage: page });
      } else if (page === 'retry') {
        await openAccount();
      } else if (page === 'signin' && signinMode === 'password') {
        await authenticateWithPassword(email.trim(), password);
        setPassword('');
        setShowPassword(false);
        await openAccount(invitation ? { invitation, retryPage: 'invite' } : {});
      } else if (!verification || verificationEmail !== normalizeEmail(email)) {
        setVerification(await sendEmailCode(email.trim(), page === 'signup'));
        setVerificationEmail(normalizeEmail(email));
        cooldown.start(email);
      } else {
        const token = await resolveVerifiedProof(proof, verification, code);
        await authenticate(email.trim(), token, page === 'signup', page === 'signup' && password ? password : undefined);
        setPassword('');
        setShowPassword(false);
        if (page === 'signup') {
          setEmailVerified(true);
          await openAccount({ invitation, retryPage: 'signup' });
        } else {
          await openAccount(invitation ? { invitation, retryPage: 'invite' } : {});
        }
      }
    } catch (reason) {
      if (page === 'signin' && signinMode === 'password') {
        setPassword('');
        setShowPassword(false);
      }
      setError(message(reason));
      setErrorCode(reason instanceof CloudError ? reason.code : '');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  useLayoutEffect(() => {
    if (!window.isSecureContext || busy || error || !entrySurface.current ||
        !['welcome', 'signin', 'signup', 'invite'].includes(page)) return;
    return publishStartupSurface(entrySurface.current);
  }, [page, busy, error]);

  const registering = page === 'signup';
  const signedUp = registering && emailVerified;
  const inviteField = <SecretField
    id="cloud-invite"
    label="邀请码"
    shown={showInvite}
    onToggle={() => setShowInvite(show => !show)}
    inputClassName="cloud-invite-input"
    autoComplete="off"
    required
    minLength={32}
    maxLength={32}
    pattern="[0-9A-Fa-f]{32}"
    value={invite}
    disabled={busy}
    onChange={setInvite}
  />;

  if (!window.isSecureContext) return <div className="app-shell"><section className="phone cloud-gate">
    <h1>小饱日常</h1><p role="alert">双人空间需要安全连接。请使用 HTTPS 版本或 Android 应用打开。</p>
  </section></div>;

  if (page === 'ready' && scope) return <AccountContext.Provider value={{
    email, scope, status, authPaused, authPauseReason, openReauth, signOut, retry: () => engine.current?.retry(),
  }}>
    {children}
    {reauthOpen && <Modal
      title={pendingSwitch ? '确认切换账号？' : '重新验证以恢复同步'}
      canClose={() => !reauthBusy}
      onClose={() => { if (!reauthBusy) closeReauthModal(); }}
    >
      {pendingSwitch ? <div className="cloud-reauth-form">
        <p>你验证的邮箱（<strong>{pendingSwitch.session.email}</strong>）对应另一个账号。</p>
        <p className="settings-intro">切换到该账号将重新打开应用。当前账号（{email}）未同步的本机修改与未提交草稿仍会按账号隔离安全保留在这台设备，不会丢失。</p>
        <div className="confirm-actions">
          <Button type="button" variant="soft" data-autofocus onClick={resetReauthVerification}>保留当前账号</Button>
          <Button type="button" variant="danger" onClick={() => void confirmSwitchAccount()}>切换到此账号</Button>
        </div>
      </div> : <form className="cloud-reauth-form" onSubmit={submitReauth}>
        <p className="settings-intro">{authPauseReason || '登录已过期，同步已暂停。'} 重新验证当前账号后将原位恢复同步，不会丢失页面上的未提交内容。</p>
        <AuthModeToggle
          label="重新验证方式"
          mode={reauthMode}
          passwordLabel="密码验证"
          disabled={reauthBusy}
          onSelectCode={() => { setReauthMode('code'); setReauthPassword(''); setShowReauthPassword(false); setReauthError(''); }}
          onSelectPassword={() => { setReauthMode('password'); resetReauthVerification(); }}
        />
        <label>邮箱<input type="email" name="username" autoComplete="username" required value={reauthEmail} readOnly={reauthMode === 'code' && !!reauthVerification} disabled={reauthBusy}
          onChange={event => {
            const nextEmail = event.currentTarget.value;
            setReauthEmail(nextEmail);
            if (reauthVerification && normalizeEmail(nextEmail) !== reauthVerificationEmail) {
              setReauthVerification('');
              setReauthVerificationEmail('');
              setReauthCode('');
              reauthProof.current = undefined;
            }
          }}/></label>
        {reauthMode === 'password' ? <SecretField
          id="cloud-reauth-password"
          label="密码"
          shown={showReauthPassword}
          onToggle={() => setShowReauthPassword(show => !show)}
          name="password"
          autoComplete="current-password"
          required
          minLength={8}
          maxLength={64}
          value={reauthPassword}
          disabled={reauthBusy}
          onChange={setReauthPassword}
        /> : <>
          {reauthVerification && <p role="status">验证码已发送，请查收邮件。</p>}
          {reauthVerification && <label>邮箱验证码<input ref={reauthCodeInputRef} inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}"
            maxLength={6} value={reauthCode} disabled={reauthBusy} onChange={event => setReauthCode(event.currentTarget.value)}/></label>}
        </>}
        <Button type="submit" disabled={reauthBusy}>{reauthBusy ? '请稍候…'
          : reauthMode === 'password' ? '验证并恢复同步'
            : reauthVerification ? '验证并恢复同步' : '发送验证码'}</Button>
        {reauthMode === 'password' && <Button type="button" variant="soft" disabled={reauthBusy}
          onClick={() => { setReauthMode('code'); setReauthPassword(''); setReauthError(''); }}>忘记密码？改用邮箱验证码</Button>}
        {reauthMode === 'code' && reauthVerification && <VerificationActions
          cooldown={reauthCooldown.seconds}
          disabled={reauthBusy}
          onResend={() => void resendReauthCode()}
          onSwitchEmail={resetReauthVerification}
        />}
        {reauthError && <p className="error-message" role="alert">{reauthError}</p>}
        <div className="cloud-actions">
          <Button type="button" variant="ghost" disabled={reauthBusy} onClick={closeReauthModal}>稍后验证</Button>
          <Button type="button" variant="ghost" disabled={reauthBusy} onClick={signOut}>退出登录</Button>
        </div>
      </form>}
    </Modal>}
  </AccountContext.Provider>;

  return <div className="app-shell"><main ref={entrySurface} className="phone cloud-gate">
    <div className="cloud-gate-content">
      <Asset name="cat" className="cloud-gate-art"/>
      <h1>小饱日常</h1>
      {(page === 'loading' || page === 'exiting') && <p className="loading-message" role="status">{page === 'loading' ? '正在打开双人空间…' : '正在退出…'}</p>}
      <div key={page} className={stepDir ? `view-stage--${stepDir}` : undefined}>
      {page === 'welcome' && <div className="cloud-entry">
        <h2>欢迎来到双人空间</h2>
        <p>第一次使用？请准备你的邮箱和一次性邀请码。</p>
        <Button onClick={() => choose('signup')}>首次使用，注册账号</Button>
        <Button variant="soft" onClick={() => choose('signin')}>已有账号，登录</Button>
      </div>}
      {(page === 'signin' || registering) && <form onSubmit={submit}>
        <h2>{registering ? '注册账号' : '登录双人空间'}</h2>
        {!registering && <AuthModeToggle
          label="登录方式"
          mode={signinMode}
          passwordLabel="密码登录"
          disabled={busy}
          onSelectCode={() => { setSigninMode('code'); setPassword(''); setShowPassword(false); setError(''); setErrorCode(''); }}
          onSelectPassword={() => { setSigninMode('password'); resetVerification(); }}
        />}
        {registering && <p>{signedUp ? '邮箱已验证。可以在这里重试加入空间。' : '用自己的邮箱接收验证码，并输入分配给你的一次性邀请码。'}</p>}
        <label>邮箱<input type="email" name="username" autoComplete="username" required value={email}
          readOnly={(registering || signinMode === 'code') && (!!verification || signedUp)} disabled={busy}
          onChange={event => {
            const nextEmail = event.currentTarget.value;
            setEmail(nextEmail);
            if (verification && normalizeEmail(nextEmail) !== verificationEmail) {
              setVerification('');
              setVerificationEmail('');
              setCode('');
              proof.current = undefined;
            }
          }}/></label>
        {!registering && signinMode === 'password' && <SecretField
          id="cloud-signin-password"
          label="密码"
          shown={showPassword}
          onToggle={() => setShowPassword(show => !show)}
          name="password"
          autoComplete="current-password"
          required
          minLength={8}
          maxLength={64}
          value={password}
          disabled={busy}
          onChange={setPassword}
        />}
        {registering && inviteField}
        {registering && !signedUp && <SecretField
          id="cloud-signup-password"
          label="登录密码（选填，8–64 位）"
          shown={showPassword}
          onToggle={() => setShowPassword(show => !show)}
          name="new-password"
          autoComplete="new-password"
          minLength={8}
          maxLength={64}
          placeholder="可留空，之后在设置中设置"
          value={password}
          disabled={busy}
          onChange={setPassword}
        />}
        {(registering || signinMode === 'code') && verification && !signedUp && <p role="status">验证码已发送，请查收邮件。</p>}
        {(registering || signinMode === 'code') && verification && <label>邮箱验证码<input ref={codeInputRef} inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}"
          maxLength={6} value={code} readOnly={signedUp} disabled={busy} onChange={event => setCode(event.currentTarget.value)}/></label>}
        <Button type="submit" disabled={busy}>{busy ? '请稍候…' : signedUp ? '重试加入空间' :
          !registering && signinMode === 'password' ? '密码登录' :
            verification ? (registering ? '注册并加入空间' : '验证并登录') : '发送验证码'}</Button>
        {!registering && signinMode === 'password' && <Button type="button" variant="soft" disabled={busy}
          onClick={() => { setSigninMode('code'); setPassword(''); setError(''); setErrorCode(''); }}>忘记密码？改用邮箱验证码登录</Button>}
        {!signedUp && (registering || signinMode === 'code') && verification && <VerificationActions
          cooldown={cooldown.seconds}
          disabled={busy}
          onResend={() => void resendCode()}
          onSwitchEmail={resetVerification}
        />}
        {!signedUp && <Button variant="soft" disabled={busy} onClick={() => choose(registering ? 'signin' : 'signup')}>
          {registering ? '已有账号，返回登录' : errorCode === 'ACCOUNT_NOT_FOUND' ? '用此邮箱注册' : '首次使用，注册账号'}
        </Button>}
        {signedUp && error && <Button variant="soft" disabled={busy} onClick={() => void reverify()}>重新验证邮箱</Button>}
        {!signedUp && <Button variant="ghost" disabled={busy} onClick={() => choose('welcome')}>返回</Button>}
      </form>}
      {page === 'invite' && <form onSubmit={submit}>
        <h2>加入双人空间</h2>
        <p>邮箱已验证，请输入分配给你的邀请码。</p>
        {inviteField}
        <Button type="submit" disabled={busy}>{busy ? '正在加入…' : '加入空间'}</Button>
        {error && <Button variant="soft" onClick={() => void reverify()} disabled={busy}>重新验证邮箱</Button>}
        <Button variant="ghost" onClick={signOut} disabled={busy}>退出登录</Button>
      </form>}
      {page === 'retry' && <form onSubmit={submit}>
        <Button type="submit" disabled={busy}>重试连接</Button>
        <Button variant="ghost" onClick={signOut} disabled={busy}>退出登录</Button>
      </form>}
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
    </div>
  </main></div>;
}
