import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ChevronDown, Download, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '../components/Button';
import { Asset } from '../components/Asset';
import { useAndroidBack } from './back';
import {
  activateStagedWebUpdate, checkWebUpdate, refreshWebUpdate, dismissWebUpdate, installOnlineWebUpdate,
  isOnlineUpdateBusy, isUpdateBusy, runNativeWebUpdate, stageOnlineWebUpdate, useWebUpdate,
} from './webUpdate';
import './webUpdate.css';

const statusText = {
  idle: '可以检查网页更新。',
  checking: '正在检查小饱有没有更新',
  unconfigured: '在线更新源尚未配置。',
  current: '当前已是最新版本。',
  available: '有可用的网页更新。',
  shellUpgrade: '有新版应用外壳，请先升级 APK。',
  staging: '正在后台下载并校验更新…',
  staged: '新版本已下载校验就绪。',
  offline: '当前离线，继续使用本地网页。',
  checkFailed: '暂时无法检查更新，请稍后重试。',
  importing: '正在导入网页更新…',
  restoring: '正在恢复内置网页…',
  nativeFailed: '网页更新操作未完成。',
  onlineFailed: '更新未完成',
  downloading: '小饱更新软件啦！正在下载中⁓',
  verifying: '下载完成⁓需要校验文件喔',
  installing: '马上！正在安装啦！',
  installed: '更新完成！！！',
  rolledBack: '新网页未能启动，已恢复稳定版本。',
};

const activeCaption = {
  downloading: '仅下载改动文件，无需重新安装应用',
  verifying: '正在检查更新文件是否完整安全',
  installing: '启动异常时会自动恢复之前可用的版本',
};

const size = (bytes: number) => bytes < 1024 * 1024
  ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export function AndroidWebUpdatePrompt() {
  const { prompt, release, stagedWeb, newerShell, truncated, status, error, received, total, version } = useWebUpdate();
  const active = isOnlineUpdateBusy(status);
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    void checkWebUpdate(true);
    window.addEventListener('online', refreshWebUpdate);
    document.addEventListener('visibilitychange', refreshWebUpdate);
    return () => {
      window.removeEventListener('online', refreshWebUpdate);
      document.removeEventListener('visibilitychange', refreshWebUpdate);
    };
  }, []);
  useAndroidBack('overlay', active, () => {});
  useEffect(() => {
    if (!active) return;
    const app = document.querySelector<HTMLElement>('.app-shell');
    const previousFocus = document.activeElement;
    if (app) app.inert = true;
    card.current?.focus();
    return () => {
      if (app) app.inert = false;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [active]);
  if (!prompt) return null;
  const checking = status === 'checking';
  const title = status === 'available' ? '发现新版本，是否立即更新？'
    : status === 'staged' ? '新版本已就绪，随时可切换'
      : statusText[status];
  const downloadTotal = total ?? release?.bytes ?? 0;
  const downloaded = Math.max(0, Math.min(received, downloadTotal));
  const percent = downloadTotal > 0 ? Math.floor(100 * downloaded / downloadTotal) : 0;
  const progress = (status === 'downloading' || status === 'staging') && release && downloadTotal > 0;
  const canClose = !active && !checking;
  const toneClass = status === 'available' || status === 'staged'
    ? ' android-update-prompt--available'
    : status === 'installed'
      ? ' android-update-prompt--installed'
      : status === 'rolledBack'
        ? ' android-update-prompt--rollback'
        : '';

  return <div className={`android-update-frame${active ? ' android-update-frame--active' : ''}`}>
    <section
      className={`android-update-prompt${active ? ' android-update-prompt--active' : ''}${toneClass}`}
      role={active ? 'dialog' : undefined}
      aria-modal={active || undefined}
      aria-labelledby="android-update-title"
      ref={card}
      tabIndex={active ? -1 : undefined}
    >
      {(active || checking || status === 'installed') && (
        <Asset
          name="originalPeekingCat"
          className={`android-update-cat${active || checking ? ' android-update-cat--moving' : ''}`}
        />
      )}
      {status === 'available' && release && (
        <div className="android-update-badges">
          <span className="android-update-pill">增量更新</span>
          <span className="android-update-meta">网页版本 {release.web} · {size(release.bytes)}</span>
        </div>
      )}
      {status === 'installed' && (
        <div className="android-update-badges">
          <span className="android-update-pill android-update-pill--sage">更新成功</span>
        </div>
      )}
      <div className={status === 'rolledBack' ? 'android-update-rollback-head' : undefined}>
        {status === 'rolledBack' && (
          <span className="android-update-rollback-icon" aria-hidden="true"><RotateCcw size={16}/></span>
        )}
        <div className="android-update-copy">
          <h2 id="android-update-title" aria-live="polite">{title}</h2>
          {status === 'available' && (
            <p className="android-update-note">仅下载改动文件，保留全部本机与双人空间记录。</p>
          )}
          {status === 'staging' && (
            <p className="android-update-note">后台下载与校验中，你可以继续正常使用应用。</p>
          )}
          {status === 'staged' && (
            <p className="android-update-note">网页版本 {stagedWeb ?? release?.web} 已校验完成。切换前会自动保存当前草稿，启动失败将自动回滚。</p>
          )}
          {status === 'shellUpgrade' && (
            <p className="android-update-note">{newerShell
              ? `检测到外壳 ${newerShell} 的新版本，请先安装新版 APK（会保留全部本机记录）。`
              : truncated
                ? '未在最近发布中找到适用于当前外壳的网页更新，请确认是否需要升级新版 APK。'
                : '请升级新版 APK 以获取最新功能。'}</p>
          )}
          {(status === 'downloading' || status === 'verifying' || status === 'installing') && (
            <p className="android-update-caption">{activeCaption[status]}</p>
          )}
          {status === 'installed' && version && (
            <p className="android-update-note">当前网页版本 {version.web} · 已准备就绪</p>
          )}
          {status === 'rolledBack' && version && (
            <p className="android-update-note">当前网页版本 {version.web} · 已恢复之前可用的版本。</p>
          )}
        </div>
      </div>
      {progress && <div className="android-update-download">
        <progress max={downloadTotal} value={downloaded} aria-label="网页包下载进度"
          aria-valuetext={`${percent}%，${size(downloaded)} / ${size(downloadTotal)}`} />
        <span>{percent}%</span><span>{size(downloaded)} / {size(downloadTotal)}</span>
      </div>}
      {(checking || status === 'verifying' || status === 'installing') && <div className="android-update-wait" aria-hidden="true" />}
      {error && <p role="alert">{error}</p>}
      {canClose && <div className="android-update-actions">
        {status === 'available' && <>
          <Button onClick={() => void installOnlineWebUpdate()}>立即更新</Button>
          {version?.supportsTwoStage && <Button variant="soft" onClick={() => void stageOnlineWebUpdate()}>后台准备</Button>}
        </>}
        {status === 'staged' && <Button onClick={() => void activateStagedWebUpdate()}>现在切换</Button>}
        {status === 'onlineFailed' && (release
          ? <Button onClick={() => void installOnlineWebUpdate()}>重试下载</Button>
          : <Button onClick={() => void checkWebUpdate()}>重新检查</Button>)}
        {status === 'rolledBack' && <Button onClick={() => void checkWebUpdate()}>重新检查</Button>}
        <Button variant="soft" onClick={dismissWebUpdate}>{status === 'available' ? '稍后更新'
          : status === 'staging' ? '后台继续'
            : status === 'staged' ? '稍后切换'
              : '关闭'}</Button>
      </div>}
    </section>
  </div>;
}

export function AndroidWebUpdate() {
  const { status, version, release, stagedWeb, newerShell, truncated, error, feedback } = useWebUpdate();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  if (Capacitor.getPlatform() !== 'android') return null;
  const busy = isUpdateBusy(status);

  return <section aria-labelledby="settings-android">
    <h2 id="settings-android" className="settings-section-title">应用与更新</h2>
    <div className="settings-group android-update-card" aria-busy={busy}>
      <div className="android-update-card-head">
        <div className="android-update-card-info">
          <div className="android-update-card-title">
            <span>{version ? `当前网页版本 ${version.web} · 外壳 ${version.shell}` : 'Android 网页更新'}</span>
            {status === 'staged' && stagedWeb ? (
              <span className="android-update-pill android-update-pill--sage">已就绪 {stagedWeb}</span>
            ) : release ? (
              <span className="android-update-pill">有新版 {release.web}</span>
            ) : status === 'shellUpgrade' ? (
              <span className="android-update-pill">需升级 APK</span>
            ) : status === 'current' ? (
              <span className="android-update-pill android-update-pill--sage">已是最新</span>
            ) : null}
          </div>
          {version && <p className="android-update-card-sub">
            {status === 'shellUpgrade'
              ? (newerShell ? `检测到外壳 ${newerShell} 新版，请先升级 APK（保留本机记录）` : truncated ? '未在最近发布中找到适用版本，请确认是否升级 APK' : '请升级新版 APK')
              : '文件级增量更新已就绪'}
          </p>}
        </div>
        <Button type="button" className="android-update-check-btn" disabled={busy} onClick={() => void checkWebUpdate()}>
          <RefreshCw size={15} aria-hidden="true"/><span>检查更新</span>
        </Button>
      </div>
      {status === 'staged' && stagedWeb && <button type="button" className="settings-row" onClick={() => void activateStagedWebUpdate()}>
        <RefreshCw size={20} aria-hidden="true"/><span>切换至已准备的网页版本</span><small>网页 {stagedWeb} · 自动保存草稿</small>
      </button>}
      {release && !busy && status !== 'staged' && <button type="button" className="settings-row" onClick={() => void installOnlineWebUpdate()}>
        <Download size={20} aria-hidden="true"/><span>下载网页更新</span><small>网页 {release.web} · {size(release.bytes)}</small>
      </button>}
      <div className="settings-advanced">
        <button
          type="button"
          className="settings-advanced-toggle"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen(open => !open)}
        >
          <span>更新遇到问题？（本地导包 / 恢复内置）</span>
          <ChevronDown size={16} aria-hidden="true" className={advancedOpen ? 'is-open' : ''}/>
        </button>
        {advancedOpen && <div className="settings-advanced-grid">
          <Button type="button" variant="soft" disabled={busy} onClick={() => void runNativeWebUpdate('importUpdate')}>
            <Download size={16} aria-hidden="true"/><span>导入网页更新</span>
          </Button>
          {version && version.web > 1 && <Button
            type="button"
            variant="soft"
            className="settings-advanced-restore"
            disabled={busy}
            onClick={() => void runNativeWebUpdate('restoreBundled')}
          >
            <RotateCcw size={16} aria-hidden="true"/><span>恢复内置网页</span>
          </Button>}
        </div>}
      </div>
    </div>
    {feedback && <p className="settings-notice" role="status">{statusText[status]}</p>}
    {error && <p className="settings-notice settings-notice--error" role="alert">{error}</p>}
  </section>;
}
