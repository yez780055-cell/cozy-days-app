import { createContext, useContext, useState } from 'react';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { describeConflictDiff } from '../../data/businessDiff';
import { resolveSyncConflict } from '../../data/cloudStore';
import type { SyncStatus } from '../../data/cloudSync';
import type { CloudScope, SyncConflict } from '../../data/cloudTypes';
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
  if (!account) return null;
  const { status, email, scope, authPaused, authPauseReason, openReauth, signOut, retry } = account;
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
    setBusy(conflict.operation); setError('');
    try {
      await resolveSyncConflict(conflict.operation, reapply);
      setConfirmAction(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '暂时无法处理冲突，请重试。');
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
    {notice && <p className="settings-notice" role="status">{notice}</p>}
    {confirmAction && <Modal
      title={confirmAction.reapply ? '重新应用我的修改？' : '放弃这份本机修改？'}
      layout="confirm"
      canClose={() => !busy}
      onClose={() => setConfirmAction(null)}
    >
      <p>{confirmAction.reapply
        ? '将把这条本机修改副本作为新的更改保存并同步到云端。'
        : '将保留云端当前版本，并移除这条未同步的本机修改副本。如需留档，可先取消并导出冲突副本。'}</p>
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
