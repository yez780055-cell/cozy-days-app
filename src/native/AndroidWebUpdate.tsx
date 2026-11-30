import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ChevronDown, Download, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '../components/Button';
import { Asset } from '../components/Asset';
import { useAndroidBack } from './back';
import { checkWebUpdate, dismissWebUpdate, installOnlineWebUpdate, isOnlineUpdateBusy, isUpdateBusy, runNativeWebUpdate, useWebUpdate } from './webUpdate';
import './webUpdate.css';

const statusText = {
  idle: '可以检查网页更新。',
  checking: '正在检查小饱有没有更新',
  unconfigured: '在线更新源尚未配置。',
  current: '当前已是最新版本。',
  available: '有可用的网页更新。',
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
  downloading: '文件级增量传输 · 无需重新安装 APK',
  verifying: 'SHA256withRSA 证书验签中',
  installing: '新版本自带 15 秒启动保护与自动回滚',
};

const size = (bytes: number) => bytes < 1024 * 1024
  ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export function AndroidWebUpdatePrompt() {
  const { prompt, release, status, error, received, total, version } = useWebUpdate();
  const active = isOnlineUpdateBusy(status);
  const card = useRef<HTMLElement>(null);
  useEffect(() => { void checkWebUpdate(true); }, []);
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
  const title = status === 'available' ? '发现新版本，是否立即更新？' : statusText[status];
  const downloadTotal = total ?? release?.bytes ?? 0;
  const downloaded = Math.max(0, Math.min(received, downloadTotal));
  const percent = downloadTotal > 0 ? Math.floor(100 * downloaded / downloadTotal) : 0;
  const progress = status === 'downloading' && release && downloadTotal > 0;
  const canClose = !active && !checking;
  const toneClass = status === 'available'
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
          {(status === 'downloading' || status === 'verifying' || status === 'installing') && (
            <p className="android-update-caption">{activeCaption[status]}</p>
          )}
          {status === 'installed' && version && (
            <p className="android-update-note">当前网页版本 {version.web} · 已通过启动握手检查</p>
          )}
          {status === 'rolledBack' && version && (
            <p className="android-update-note">当前网页版本 {version.web} · 本机与双人数据完好无损。</p>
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
        {status === 'available' && <Button onClick={() => void installOnlineWebUpdate()}>立即更新</Button>}
        {status === 'onlineFailed' && <Button onClick={() => void installOnlineWebUpdate()}>重试下载</Button>}
        {status === 'rolledBack' && <Button onClick={() => void checkWebUpdate()}>重新检查</Button>}
        <Button variant="soft" onClick={dismissWebUpdate}>{status === 'available' ? '稍后更新' : '关闭'}</Button>
      </div>}
    </section>
  </div>;
}

export function AndroidWebUpdate() {
  const { status, version, release, error, feedback } = useWebUpdate();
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
            {release ? (
              <span className="android-update-pill">有新版 {release.web}</span>
            ) : status === 'current' ? (
              <span className="android-update-pill android-update-pill--sage">已是最新</span>
            ) : null}
          </div>
          {version && <p className="android-update-card-sub">文件级增量更新已就绪</p>}
        </div>
        <Button type="button" className="android-update-check-btn" disabled={busy} onClick={() => void checkWebUpdate()}>
          <RefreshCw size={15} aria-hidden="true"/><span>检查更新</span>
        </Button>
      </div>
      {release && !busy && <button type="button" className="settings-row" onClick={() => void installOnlineWebUpdate()}>
        <Download size={20} aria-hidden="true"/><span>下载网页更新</span><small>网页 {release.web} · {size(release.bytes)}</small>
      </button>}
      <div className="settings-advanced">
        <button
          type="button"
          className="settings-advanced-toggle"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen(open => !open)}
        >
          <span>高级维护（本地导包 / 重置内置）</span>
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
