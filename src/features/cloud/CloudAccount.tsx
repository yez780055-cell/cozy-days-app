import { createContext, useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { describeConflictDiff } from '../../data/businessDiff';
import { CloudError, sendPasswordVerifyCode, updatePassword } from '../../data/cloudbase';
import { readResolvedConflictArchives, resolveSyncConflict, restoreArchivedConflict } from '../../data/cloudStore';
import type { SyncStatus } from '../../data/cloudSync';
import { cloudChanged, type CloudScope, type ResolvedConflictArchive, type SyncConflict } from '../../data/cloudTypes';
import { saveJsonFile } from '../../data/fileExport';
import { SettingsHeader } from '../settings/SettingsHeader';

type Account = {
  email: string;
  scope: CloudScope;
  status: SyncStatus;
  authPaused: boolean;
  authPauseReason: string;
  openReauth: () => void;
  retry: () => void;
  signOut: () => void;
};
export const AccountContext = createContext<Account | null>(null);
export const useCloudAccount = () => useContext(AccountContext);

const phaseLabels = {
  waiting: '等待同步', offline: '离线 · 更改保存在本机', syncing: '正在同步…',
  current: '已连接', error: '连接暂时失败，稍后自动重试', paused: '登录已过期，同步已暂停',
};
const recordLabels = { todo: '待办', category: '待办分类', anniversary: '纪念日', periods: '经期记录',
  day: '生理期每日记录', cycle: '周期设置' };
const conflictLabels: Record<string, string> = {
  version: '另一设备已先保存这条记录。', category: '已有同名分类。请查看副本，再用其他名称新建。',
  period: '经期日期发生重叠。请查看副本，再到生理期页面调整。', invalid: '此副本未通过云端记录格式校验。',
  calendar: '云端纪念日或日期字段无效，原始记录已隔离；请先导出副本并联系支持。',
};

export function CloudAccount({ onBack }: { onBack: () => void }) {
  const account = useCloudAccount();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{ conflict: SyncConflict; reapply: boolean } | null>(null);
  const [rawOpen, setRawOpen] = useState<Record<string, boolean>>({});
  const [archives, setArchives] = useState<ResolvedConflictArchive[]>([]);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [codeCooldown, setCodeCooldown] = useState(0);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordNotice, setPasswordNotice] = useState('');
  const passwordSubmitting = useRef(false);
  const codeCooldownUntil = useRef(0);
  useEffect(() => {
    if (codeCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setCodeCooldown(Math.max(0, Math.ceil((codeCooldownUntil.current - Date.now()) / 1000)));
    }, 1000);
    return () => clearTimeout(timer);
  }, [codeCooldown]);
  useEffect(() => {
    let active = true;
    const refreshArchives = () => {
      void readResolvedConflictArchives().then(rows => {
        if (active) setArchives(rows);
      }).catch(() => {});
    };
    refreshArchives();
    window.addEventListener(cloudChanged, refreshArchives);
    return () => {
      active = false;
      window.removeEventListener(cloudChanged, refreshArchives);
    };
  }, [account?.scope.spaceId, account?.scope.userId]);
  if (!account) return null;
  const { status, email, scope, authPaused, authPauseReason, openReauth, signOut, retry } = account;

  function clearPasswordSecrets() {
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setVerifyCode('');
  }

  async function requestPasswordCode() {
    if (passwordSubmitting.current || authPaused) return;
    const remaining = Math.ceil((codeCooldownUntil.current - Date.now()) / 1000);
    if (remaining > 0) {
      setCodeCooldown(remaining);
      return;
    }
    passwordSubmitting.current = true;
    setPasswordBusy(true);
    setPasswordError('');
    setPasswordNotice('');
    try {
      await sendPasswordVerifyCode(scope.userId);
      codeCooldownUntil.current = Date.now() + 30000;
      setCodeCooldown(30);
      setCodeSent(true);
    } catch (reason) {
      if (reason instanceof CloudError) {
        if (reason.status === 429) setPasswordError('操作太频繁，请稍后重试。');
        else if (reason.code === 'PASSWORD_UNAVAILABLE') setPasswordError('当前代理尚未更新二次验证通道，你仍可正常使用邮箱验证码登录。');
        else if (reason.authRequired) setPasswordError('登录状态已过期，请先完成重新验证。');
        else if (reason.status === 0) setPasswordError('暂时无法连接，请在联网后重试。');
        else setPasswordError('验证码暂未发送成功，请稍后重试。');
      } else {
        setPasswordError('验证码暂未发送成功，请稍后重试。');
      }
    } finally {
      passwordSubmitting.current = false;
      setPasswordBusy(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordSubmitting.current || authPaused) return;
    setPasswordError('');
    setPasswordNotice('');
    if (newPassword.length < 8 || newPassword.length > 64) {
      setPasswordError('新密码长度需为 8–64 位。');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('两次输入的新密码不一致。');
      return;
    }
    if (!/^[0-9]{6}$/.test(verifyCode.trim())) {
      setPasswordError('请先发送并输入 6 位邮箱验证码。');
      return;
    }
    passwordSubmitting.current = true;
    setPasswordBusy(true);
    try {
      await updatePassword(scope.userId, {
        newPassword,
        verifyCode: verifyCode.trim(),
        oldPassword: oldPassword || undefined,
      });
      clearPasswordSecrets();
      setCodeSent(false);
      setPasswordOpen(false);
      setPasswordNotice('登录密码已保存。下次登录或重新验证时可使用密码与系统密码库自动填充。');
    } catch (reason) {
      clearPasswordSecrets();
      if (reason instanceof CloudError) {
        if (reason.code === 'invalid_verification_code') setPasswordError('邮箱验证码有误或已过期，请检查后重试。');
        else if (reason.code === 'WEAK_PASSWORD') setPasswordError('密码强度不足，建议使用 8–64 位字母与数字组合。');
        else if (reason.code === 'INVALID_CREDENTIALS') setPasswordError('当前密码有误。如忘记旧密码，可在退出后通过邮箱验证码重新登录。');
        else if (reason.code === 'PASSWORD_UNAVAILABLE') setPasswordError('当前云端环境暂未开启密码登录或代理未同步更新，你仍可正常使用邮箱验证码登录。');
        else if (reason.authRequired) setPasswordError('登录状态已过期，请先完成重新验证后再设置密码。');
        else if (reason.status === 0) setPasswordError('暂时无法连接，请在联网后重试。');
        else setPasswordError('密码暂未保存成功，请稍后重试。');
      } else {
        setPasswordError('密码暂未保存成功，请稍后重试。');
      }
    } finally {
      passwordSubmitting.current = false;
      setPasswordBusy(false);
    }
  }
  async function exportConflict(conflict: SyncConflict) {
    setError('');
    setNotice('');
    try {
      const filename = `cozy-days-conflict-${conflict.remoteVersion ?? conflict.operation}.json`;
      const result = await saveJsonFile(filename, JSON.stringify(conflict, null, 2), {
        saved: '已保存冲突副本。',
        cancelled: '已取消保存。',
        requested: '已请求下载冲突副本，请在设备中确认文件已保存。',
      });
      setNotice(result.message);
    } catch {
      setError('暂时无法导出冲突副本，请重试。');
    }
  }
  async function executeResolve(conflict: SyncConflict, reapply: boolean) {
    setBusy(conflict.operation); setError(''); setNotice('');
    try {
      await resolveSyncConflict(conflict.operation, reapply);
      setConfirmAction(null);
      setNotice(reapply
        ? '已重新应用本机修改，原冲突副本已转入可恢复归档。'
        : '已保留云端版本，本机修改副本已转入可恢复归档，可在下方查看或导出。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '暂时无法处理冲突，请重试。');
    } finally {
      setBusy('');
    }
  }
  async function exportArchived(item: ResolvedConflictArchive) {
    setError('');
    setNotice('');
    try {
      const filename = `cozy-days-resolved-conflict-${item.conflict.operation}.json`;
      const result = await saveJsonFile(filename, JSON.stringify(item, null, 2), {
        saved: '已保存归档冲突副本。',
        cancelled: '已取消保存。',
        requested: '已请求下载归档冲突副本，请在设备中确认文件已保存。',
      });
      setNotice(result.message);
    } catch {
      setError('暂时无法导出归档副本，请重试。');
    }
  }
  async function executeRestoreArchive(archiveId: string) {
    setBusy(archiveId); setError(''); setNotice('');
    try {
      const outcome = await restoreArchivedConflict(archiveId);
      if (outcome === 'missing') setError('未找到该归档副本，可能已被移除。');
      else if (outcome === 'deduplicated') setNotice('冲突列表中已有相同副本，已清理重复归档。');
      else setNotice('已将该副本恢复到同步冲突列表，可重新对比处理。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '暂时无法恢复归档副本，请重试。');
    } finally {
      setBusy('');
    }
  }
  return <section className="settings-page" aria-label="账号与同步">
    <SettingsHeader title="账号与同步" onBack={onBack}/>
    <div className="settings-group cloud-panel">
      <strong>{email}</strong>
      <p>双人空间 · {scope.members} / 2 位成员</p>
      <p>纪念日和生理期由双方共同管理。待办和分类仅自己可见。</p>
      <p role="status">{phaseLabels[status.phase]}{status.pending > 0 && ` · ${status.pending} 条待同步`}</p>
      {authPaused ? <>
        <p className="settings-intro">{authPauseReason || '登录已过期，请重新验证邮箱。'} 本机修改已安全保留，验证同一账号后将自动继续同步。</p>
        <Button onClick={openReauth}>重新验证以恢复同步</Button>
      </> : <Button variant="soft" onClick={retry} disabled={status.phase === 'syncing' || status.phase === 'offline'}>立即同步</Button>}
    </div>
    <div className="settings-group cloud-panel">
      <strong>登录密码</strong>
      <p className="settings-intro">设置密码后，登录和重新验证可配合系统密码库自动填充；忘记密码时仍可随时用邮箱验证码登录。</p>
      {passwordNotice && <p className="settings-notice" role="status">{passwordNotice}</p>}
      {passwordOpen ? <form className="cloud-reauth-form" onSubmit={savePassword}>
        <input type="email" name="username" autoComplete="username" value={email} readOnly tabIndex={-1} className="sr-only" aria-hidden="true"/>
        <label>当前密码（首次设置可留空）<input type="password" name="current-password" autoComplete="current-password" maxLength={64}
          value={oldPassword} disabled={passwordBusy} onChange={event => setOldPassword(event.currentTarget.value)}/></label>
        <label>新密码（8–64 位）<input type="password" name="new-password" autoComplete="new-password" required minLength={8} maxLength={64}
          value={newPassword} disabled={passwordBusy} onChange={event => setNewPassword(event.currentTarget.value)}/></label>
        <label>确认新密码<input type="password" name="confirm-password" autoComplete="new-password" required minLength={8} maxLength={64}
          value={confirmPassword} disabled={passwordBusy} onChange={event => setConfirmPassword(event.currentTarget.value)}/></label>
        <div className="cloud-actions">
          <Button type="button" variant="soft" disabled={passwordBusy || authPaused || codeCooldown > 0} onClick={() => void requestPasswordCode()}>
            {codeCooldown > 0 ? `重新发送 (${codeCooldown}s)` : codeSent ? '重新发送邮箱验证码' : '发送邮箱验证码'}
          </Button>
        </div>
        {codeSent && <p role="status">安全验证码已发送至 {email}，请查收邮件。</p>}
        <label>邮箱安全验证码<input inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6}
          value={verifyCode} disabled={passwordBusy} onChange={event => setVerifyCode(event.currentTarget.value)}/></label>
        {passwordError && <p className="error-message" role="alert">{passwordError}</p>}
        <div className="cloud-actions">
          <Button type="submit" disabled={passwordBusy || authPaused}>{passwordBusy ? '正在保存…' : '保存登录密码'}</Button>
          <Button type="button" variant="soft" disabled={passwordBusy} onClick={() => {
            setPasswordOpen(false);
            clearPasswordSecrets();
            setCodeSent(false);
            setPasswordError('');
          }}>取消</Button>
        </div>
      </form> : <Button type="button" variant="soft" disabled={authPaused} onClick={() => { setPasswordError(''); setPasswordNotice(''); setPasswordOpen(true); }}>
        设置或修改登录密码
      </Button>}
    </div>
    {status.conflicts.length > 0 && <section>
      <h2 className="settings-section-title">同步冲突</h2>
      <p className="settings-intro">当前页面显示云端已保存的版本。你的修改副本仍保存在这台设备。</p>
      {status.conflicts.map(conflict => {
        const diff = describeConflictDiff(conflict);
        return <div key={conflict.operation} className="settings-group cloud-panel">
        <strong>{recordLabels[conflict.kind]}</strong>
        <p>{conflictLabels[conflict.reason]} {new Date(conflict.at).toLocaleString()}</p>
        {diff.shared && <p className="settings-intro">此记录由双人共享，处理结果会同步给另一位成员。</p>}
        <details><summary>比较两个版本</summary>
          <ul>{diff.lines.map((line, index) => <li key={index}>{line}</li>)}</ul>
          <Button type="button" variant="ghost" onClick={() => setRawOpen(prev => ({ ...prev, [conflict.operation]: !prev[conflict.operation] }))}>
            {rawOpen[conflict.operation] ? '收起原始 JSON' : '查看原始 JSON（诊断用）'}
          </Button>
          {rawOpen[conflict.operation] && <>
            <p>本机副本</p><pre>{describe(conflict.attempted)}</pre>
            <p>冲突时的云端版本</p><pre>{describe(conflict.latest)}</pre>
          </>}
        </details>
        <div className="cloud-actions">
          {conflict.reason === 'calendar' ? <Button type="button" variant="soft" onClick={() => void exportConflict(conflict)}>导出隔离记录</Button> : <>
          <Button type="button" variant="soft" onClick={() => void exportConflict(conflict)}>导出冲突副本</Button>
          <Button type="button" disabled={!!busy} variant="soft" onClick={() => { setError(''); setConfirmAction({ conflict, reapply: false }); }}>保留云端版本</Button>
          {conflict.reason === 'version' && <Button type="button" disabled={!!busy} onClick={() => { setError(''); setConfirmAction({ conflict, reapply: true }); }}>重新应用我的修改</Button>}
          </>}
        </div>
      </div>;
      })}
    </section>}
    {archives.length > 0 && <section className="settings-group cloud-panel">
      <details>
        <summary>已解决冲突归档（{archives.length} 条）</summary>
        <p className="settings-intro">已处理的冲突副本不会直接删除，会随版本 2 业务备份一并保留，可随时导出或恢复到冲突列表重新决定。</p>
        {archives.map(item => {
          const diff = describeConflictDiff(item.conflict);
          return <div key={item.id} className="cloud-panel">
            <strong>{recordLabels[item.conflict.kind]} · {item.resolution === 'reapply_local' ? '已重新应用本机修改' : '已保留云端版本'}</strong>
            <p className="settings-intro">处理时间：{new Date(item.resolvedAt).toLocaleString()}</p>
            <ul>{diff.lines.map((line, index) => <li key={index}>{line}</li>)}</ul>
            <div className="cloud-actions">
              <Button type="button" variant="soft" disabled={!!busy} onClick={() => void exportArchived(item)}>导出归档副本</Button>
              <Button type="button" variant="ghost" disabled={!!busy} onClick={() => void executeRestoreArchive(item.id)}>恢复到冲突列表</Button>
            </div>
          </div>;
        })}
      </details>
    </section>}
    {notice && <p className="settings-notice" role="status">{notice}</p>}
    {confirmAction && <Modal
      title={confirmAction.reapply ? '重新应用我的修改？' : '放弃这份本机修改？'}
      layout="confirm"
      canClose={() => !busy}
      onClose={() => setConfirmAction(null)}
    >
      <p>{confirmAction.reapply
        ? '将把这条本机修改副本作为新的更改保存并同步到云端，原冲突记录会转入可恢复归档。'
        : '将保留云端当前版本，并把这份本机修改副本转入可恢复归档（不会永久删除，后续仍可查看、导出或恢复）。'}</p>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="confirm-actions">
        <Button variant="soft" data-autofocus disabled={!!busy} onClick={() => setConfirmAction(null)}>取消</Button>
        <Button variant={confirmAction.reapply ? 'primary' : 'danger'} disabled={!!busy} onClick={() => void executeResolve(confirmAction.conflict, confirmAction.reapply)}>
          {confirmAction.reapply ? '确认重新应用' : '确认放弃修改'}
        </Button>
      </div>
    </Modal>}
    {error && !confirmAction && <p className="error-message" role="alert">{error}</p>}
    {confirmExit ? <div className="settings-group cloud-panel">
      <p>退出后需重新验证邮箱。待同步记录会留在这台设备，重新登录同一账号后继续同步。</p>
      <div className="cloud-actions"><Button variant="soft" onClick={() => setConfirmExit(false)}>取消</Button>
        <Button variant="danger" onClick={signOut}>确认退出</Button></div>
    </div> : <Button variant="ghost" onClick={() => setConfirmExit(true)}>退出登录</Button>}
  </section>;
}

function describe(value: object | null) {
  return value === null ? '已删除或尚未创建' : JSON.stringify(value, (key, field) =>
    key === 'backgroundImage' ? '（纪念日照片）' : field, 2);
}
