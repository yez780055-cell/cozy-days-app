import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Download, FileUp } from 'lucide-react';
import { Button } from '../../components/Button';
import { SettingsHeader } from './SettingsHeader';
import { exportBackup, exportPreviousBackup, importRecoveryEvidence, restoreBackup } from '../../data/backup';
import { previewBackupImpact, type BackupImpactPreview } from '../../data/businessDiff';
import { saveJsonFile } from '../../data/fileExport';
import { decodeQuarantineExport, type RecoveryEntry } from '../../data/recoveryArchive';
import { cloudScope } from '../../data/localDatabase';
import { decodeBackup, maxBackupBytes, type Backup, type RestoreMode } from '../../data/backupModel';
import { canRestore } from '../../data/storageAccess';
import { useAndroidBack } from '../../native/back';

async function download({ backup, json }: { backup: Backup; json: string }, prefix = 'cozy-days') {
  const filename = prefix + '-' + new Date(backup.exportedAt).toISOString().replace(/[:.]/g, '-') + '.json';
  const result = await saveJsonFile(filename, json, {
    saved: '已保存备份。',
    cancelled: '已取消保存。',
    requested: '已请求下载备份，请在设备中确认文件已保存。',
  });
  return result.message;
}

export function BackupPage({ onBack }: { onBack: () => void }) {
  const [selection, setSelection] = useState<{backup: Backup; name: string; impact?: BackupImpactPreview} | null>(null);
  const [evidence, setEvidence] = useState<{entry: RecoveryEntry; name: string} | null>(null);
  const candidate = selection?.backup;
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [previous, setPrevious] = useState(false);
  const [restored, setRestored] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const supported = canRestore();
  function cancelSelection() {
    setSelection(null);
    setEvidence(null);
    setError('');
  }
  useAndroidBack('overlay', !!candidate || !!evidence, () => { if (!inFlight.current) cancelSelection(); });

  useEffect(() => {
    let mounted = true;
    void exportPreviousBackup().then(backup => { if (mounted) setPrevious(!!backup); }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  async function run(operation: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try { await operation(); }
    catch (error) { setError(error instanceof Error ? error.message : '暂时无法读取或保存本地数据，请重试。'); }
    finally { inFlight.current = false; setBusy(false); }
  }

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    void run(async () => {
      setSelection(null);
      setEvidence(null);
      setRestored(false);
      setMode('merge');
      if (file.size > maxBackupBytes) throw new Error('备份文件超过 20 MB。');
      const json = await file.text();
      try {
        const parsed = decodeBackup(json);
        const impact = await previewBackupImpact(parsed).catch(() => undefined);
        setSelection({ backup: parsed, name: file.name, impact });
      }
      catch (error) {
        try { setEvidence({entry:decodeQuarantineExport(json), name:file.name}); }
        catch { throw error; }
      }
    });
  }

  function confirm(backup: Backup) {
    void run(async () => {
      const result = await restoreBackup(backup, mode);
      setSelection(null);
      setRestored(true);
      const hasPrevious = await exportPreviousBackup().then(item => !!item).catch(() => false);
      setPrevious(hasPrevious);
      const skipped = result.periodConflicts > 0 ? ` 已保留 ${result.periodConflicts} 项有冲突的本机生理期记录或设置。` : '';
      setMessage(mode === 'replace'
        ? '恢复完成，数据已自动生效。替换前的数据已自动保存在本设备，可立即下载。'
        : '合并完成，数据已自动生效。' + skipped);
    });
  }

  return <section className="settings-page backup-page" aria-label="数据备份与恢复">
    <SettingsHeader title="数据备份与恢复" disabled={busy} onBack={onBack}/>
    <p className="settings-intro">备份包含已保存的记录和本机同步恢复材料。JSON 只在本机处理，请妥善保管文件。包含恢复材料的备份需要新版应用读取。</p>
    {busy && <p className="settings-notice" role="status">正在处理本地数据…</p>}
    {message && <p className="settings-notice" role="status">{message}</p>}
    {restored && !busy && <Button onClick={onBack}>返回继续使用</Button>}
    {error && <p className="error-message" role="alert">{error}</p>}
    <>
      <section className="settings-group backup-actions" aria-labelledby="backup-export">
        <h2 id="backup-export">导出备份</h2>
        <Button variant="soft" disabled={busy} onClick={() => void run(async () => {
          setMessage(await download(await exportBackup()));
        })}><Download size={16}/>导出完整 JSON</Button>
        {previous && <Button variant="soft" disabled={busy} onClick={() => void run(async () => {
          const backup = await exportPreviousBackup();
          if (backup) setMessage(await download(backup, 'cozy-days-before-restore'));
        })}><Download size={16}/>下载最近一次替换前的备份</Button>}
      </section>
      <section className="settings-group backup-actions" aria-labelledby="backup-import">
        <h2 id="backup-import">导入备份</h2>
        <label className="backup-file"><FileUp size={16}/>选择备份文件
          <input type="file" accept=".json,application/json" disabled={busy || !supported} onChange={selectFile}/>
        </label>
        {!supported && <p>当前浏览器环境暂不支持直接导入备份，请使用正式网页或 Android 应用打开后再试。</p>}
        {evidence && <div className="backup-review">
          <h2>确认保存隔离记录</h2>
          <p className="backup-filename">{evidence.name}</p>
          <p>旧版单条隔离文件不含账号来源。记录会作为恢复材料保存并包含在之后的备份中，不会自动同步。</p>
          <div className="backup-confirm"><Button variant="soft" disabled={busy} onClick={cancelSelection}>取消</Button>
            <Button disabled={busy} onClick={() => void run(async () => {
              await importRecoveryEvidence(evidence.entry); setEvidence(null); setMessage('隔离记录已保存，可再次导出完整备份。');
            })}>保存隔离记录</Button></div>
        </div>}
        {candidate && selection && <div className="backup-review">
          <h2>确认导入</h2>
          <p className="backup-filename">{selection.name}</p>
          <p>备份自 {new Date(candidate.exportedAt).toLocaleString('zh-CN')} · v{candidate.appVersion}</p>
          {!!candidate.recovery?.length && <p className="settings-notice">包含 {candidate.recovery.length} 份同步恢复材料。导入后会保留并可再次导出，但不会自动重放待同步操作或覆盖本机队列。</p>}
          <dl>
            <div><dt>待办</dt><dd>{candidate.records.todos.length}</dd></div>
            <div><dt>分类</dt><dd>{candidate.records.categories.length}</dd></div>
            <div><dt>生理期区间</dt><dd>{candidate.records.period?.periods.length ?? 0}</dd></div>
            <div><dt>生理期日记</dt><dd>{Object.keys(candidate.records.period?.days ?? {}).length}</dd></div>
            <div><dt>纪念日</dt><dd>{candidate.records.anniversaries.length}</dd></div>
          </dl>
          {selection.impact && <p className="settings-notice">
            {mode === 'merge'
              ? `预计新增：待办 ${selection.impact.newTodos} 条、分类 ${selection.impact.newCategories} 个、纪念日 ${selection.impact.newAnniversaries} 条、生理期区间 ${selection.impact.newPeriods} 段${selection.impact.periodConflicts > 0 ? `（另有 ${selection.impact.periodConflicts} 项生理期冲突将保留本机版本）` : ''}；本机现有记录将保留。`
              : `本机当前有待办 ${selection.impact.currentTodos} 条、分类 ${selection.impact.currentCategories} 个、纪念日 ${selection.impact.currentAnniversaries} 条、生理期区间 ${selection.impact.currentPeriods} 段，将被此备份替换（替换前会自动留存一份备份）。`}
          </p>}
          <fieldset disabled={busy}>
            <legend>导入方式</legend>
            <label><input type="radio" name="restore-mode" checked={mode === 'merge'} onChange={() => setMode('merge')}/>合并并保留本机数据</label>
            <label><input type="radio" name="restore-mode" checked={mode === 'replace'} onChange={() => setMode('replace')}/>替换本机数据</label>
          </fieldset>
          <p className={mode === 'replace' ? 'settings-notice settings-notice--warning' : undefined}>{mode === 'merge' ? '跳过重复项；同日或重叠的生理期记录优先保留本机版本。'
            : '当前三个模块的已保存数据将被替换。应用会先保存一份本机备份。'}</p>
          {cloudScope && <p className="settings-notice settings-notice--warning">恢复会同步到云端。纪念日和生理期的更改也会对另一位成员生效。</p>}
          <p>继续前请关闭其他已打开的旧版应用页面。</p>
          <div className="backup-confirm">
            <Button variant="soft" disabled={busy} onClick={cancelSelection}>取消</Button>
            <Button variant={mode === 'replace' ? 'danger' : 'primary'} disabled={busy} onClick={() => confirm(candidate)}>
              {mode === 'merge' ? '确认合并' : '确认替换'}
            </Button>
          </div>
        </div>}
      </section>
    </>
  </section>;
}
