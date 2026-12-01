import { useState } from 'react';
import { CalendarDays, ChevronRight, Cloud, DatabaseBackup, Sparkles, Type } from 'lucide-react';
import { CloudAccount, useCloudAccount } from '../cloud/CloudAccount';
import { Button } from '../../components/Button';
import { CycleInfoPage } from '../period/CycleInfoPage';
import { BackupPage } from './BackupPage';
import { SettingsHeader } from './SettingsHeader';
import { DEFAULT_HEADING_FONT_STACK, fontRegistry, getFontOption, type FontId } from '../../styles/fontRegistry';
import { AndroidWebUpdate } from '../../native/AndroidWebUpdate';
import { updateWorldPreferences, useWorldPreferences } from '../../world/worldPreferences';
import type { WorldLightingMode, WorldRenderMode } from '../../world/types';

export function SettingsPage({ fontId, pendingFontId, failedFontId, onSelect, onBack }: {
  fontId: FontId; pendingFontId: FontId | null; failedFontId: FontId | null;
  onSelect: (id: FontId) => void; onBack: () => void;
}) {
  const [section, setSection] = useState<'appearance' | 'cycle' | 'backup' | 'cloud'>();
  const [navDir, setNavDir] = useState<'' | 'forward' | 'backward'>('');
  const account = useCloudAccount();
  const worldPrefs = useWorldPreferences();
  const openSection = (next: 'appearance' | 'cycle' | 'backup' | 'cloud') => {
    setNavDir('forward');
    setSection(next);
  };
  const returnToSettings = () => {
    setNavDir('backward');
    setSection(undefined);
  };
  const selected = getFontOption(fontId);
  const stageClass = `view-stage${navDir ? ` view-stage--${navDir}` : ''}`;
  if (section === 'cycle') return <div key="cycle" className={stageClass}><CycleInfoPage onBack={returnToSettings}/></div>;
  if (section === 'backup') return <div key="backup" className={stageClass}><BackupPage onBack={returnToSettings}/></div>;
  if (section === 'cloud') return <div key="cloud" className={stageClass}><CloudAccount onBack={returnToSettings}/></div>;

  if (section === 'appearance') return <div key="appearance" className={stageClass}><section className="settings-page" aria-label="外观与字体">
    <SettingsHeader title="外观与字体" onBack={returnToSettings}/>
    <section className="font-preview-card settings-group" aria-label="当前字体预览">
      <span>实时预览 · {selected.name}</span>
      <div className="font-preview-heading" style={{ fontFamily: selected.id === 'system' ? DEFAULT_HEADING_FONT_STACK : selected.familyStack }}>
        早安，小饱 · Cozy Days
      </div>
      <p data-testid="font-preview" style={{ fontFamily: selected.familyStack }}>字体预览 Cozy Days 123</p>
    </section>
    <h2 className="settings-section-title">选择字体</h2>
    <div className="settings-group font-options" role="radiogroup" aria-label="全应用字体" aria-busy={pendingFontId !== null}>
      {fontRegistry.map(option => <label key={option.id} className="font-option">
        <span><strong>{option.name}</strong><small>{option.description}</small></span>
        <input type="radio" name="app-font" aria-label={`选择${option.name}`}
          checked={fontId === option.id} disabled={pendingFontId !== null}
          onChange={() => onSelect(option.id)}/>
      </label>)}
    </div>
    {pendingFontId && <p className="settings-notice" role="status">正在准备{getFontOption(pendingFontId).name}…</p>}
    {failedFontId && !pendingFontId && <div className="settings-notice settings-notice--error" role="alert">
      <p>字体加载失败，当前字体选择没有更改。</p>
      <Button variant="soft" onClick={() => onSelect(failedFontId)}>重试加载{getFontOption(failedFontId).name}</Button>
    </div>}

    <h2 className="settings-section-title">微缩生态岛光影</h2>
    <div className="settings-group font-options" role="radiogroup" aria-label="微缩生态岛光影">
      {([
        { id: 'auto', name: '随真实时间变化', desc: '清晨杏仁阳光 · 午后暖金 · 夜晚暖灯' },
        { id: 'morning', name: '恒定晨光', desc: '始终保持明亮通透的暖杏色晨光' },
        { id: 'evening', name: '恒定暖夜', desc: '柔和暮色夜空与台灯花园微光' },
      ] as { id: WorldLightingMode; name: string; desc: string }[]).map(opt => (
        <label key={opt.id} className="font-option">
          <span><strong>{opt.name}</strong><small>{opt.desc}</small></span>
          <input
            type="radio"
            name="world-lighting"
            aria-label={`光影：${opt.name}`}
            checked={worldPrefs.lighting === opt.id}
            onChange={() => updateWorldPreferences({ lighting: opt.id })}
          />
        </label>
      ))}
    </div>

    <h2 className="settings-section-title">微缩世界渲染模式</h2>
    <div className="settings-group font-options" role="radiogroup" aria-label="微缩世界渲染模式">
      {([
        { id: '3d', name: '3D 浮空生态岛', desc: '支持 360° 拖拽旋转与实时光影材质' },
        { id: 'lite', name: '轻量 2.5D 省电模式', desc: '极速零耗电，适合低电量或偏爱静态手绘' },
      ] as { id: WorldRenderMode; name: string; desc: string }[]).map(opt => (
        <label key={opt.id} className="font-option">
          <span><strong>{opt.name}</strong><small>{opt.desc}</small></span>
          <input
            type="radio"
            name="world-render-mode"
            aria-label={`渲染模式：${opt.name}`}
            checked={worldPrefs.renderMode === opt.id}
            onChange={() => updateWorldPreferences({ renderMode: opt.id })}
          />
        </label>
      ))}
    </div>
  </section></div>;

  const cloudStatus = account
    ? account.status.conflicts.length
      ? { text: `${account.status.conflicts.length} 条冲突`, tone: 'danger' as const }
      : account.authPaused || account.status.phase === 'paused'
        ? { text: '需重新验证', tone: 'warning' as const }
        : account.status.phase === 'error'
          ? { text: '同步失败', tone: 'danger' as const }
          : account.status.pending
            ? { text: `${account.status.pending} 条待同步`, tone: 'warning' as const }
            : account.status.phase === 'offline'
              ? { text: '离线', tone: 'muted' as const }
              : { text: '已绑定', tone: 'sage' as const }
    : undefined;

  return <div key="root" className={stageClass}><section className="settings-page" aria-label="应用设置">
    <SettingsHeader title="设置" eyebrow="小饱日常 · 2.0" backLabel="返回上一页" onBack={onBack}/>
    {account && cloudStatus ? (
      <button type="button" className="settings-identity-card settings-identity-card--interactive" onClick={() => openSection('cloud')}>
        <div className="settings-identity-left">
          <span className="settings-identity-avatar" aria-hidden="true"><Cloud size={21}/></span>
          <div className="settings-identity-copy">
            <strong>{account.email}</strong>
            <small>{account.scope.members >= 2 ? '双人共享微缩空间 · 已配对' : '个人云端微缩空间'}</small>
          </div>
        </div>
        <div className="settings-identity-right">
          <small className={`settings-status-pill settings-status-pill--${cloudStatus.tone}`}>{cloudStatus.text}</small>
          <ChevronRight size={17} aria-hidden="true"/>
        </div>
      </button>
    ) : (
      <div className="settings-identity-card">
        <div className="settings-identity-left">
          <span className="settings-identity-avatar" aria-hidden="true"><Sparkles size={20}/></span>
          <div className="settings-identity-copy">
            <strong>浮空微缩生态岛</strong>
            <small>本机离线优先 · 记录安全保存在当前设备</small>
          </div>
        </div>
      </div>
    )}
    <section aria-labelledby="settings-preferences">
      <h2 id="settings-preferences" className="settings-section-title">偏好与记录</h2>
      <div className="settings-group">
        <button type="button" className="settings-row" onClick={() => openSection('appearance')}>
          <Type size={20} aria-hidden="true"/><span>外观与字体</span>
          <small>{selected.name} · {worldPrefs.renderMode === '3d' ? '3D 岛屿' : '轻量 2.5D'}</small>
          <ChevronRight size={18} aria-hidden="true"/>
        </button>
        <button type="button" className="settings-row" onClick={() => openSection('cycle')}>
          <CalendarDays size={20} aria-hidden="true"/><span>周期信息</span>
          <ChevronRight size={18} aria-hidden="true"/>
        </button>
      </div>
    </section>
    <section aria-labelledby="settings-space-data">
      <h2 id="settings-space-data" className="settings-section-title">{account ? '双人空间与数据' : '数据'}</h2>
      <div className="settings-group">
        {account && cloudStatus && <button type="button" className="settings-row" onClick={() => openSection('cloud')}>
          <Cloud size={20} aria-hidden="true"/><span>账号与同步</span>
          <small className={`settings-status-pill settings-status-pill--${cloudStatus.tone}`}>{cloudStatus.text}</small>
          <ChevronRight size={18} aria-hidden="true"/>
        </button>}
        <button type="button" className="settings-row" onClick={() => openSection('backup')}>
          <DatabaseBackup size={20} aria-hidden="true"/><span>数据备份与恢复</span>
          <ChevronRight size={18} aria-hidden="true"/>
        </button>
      </div>
    </section>
    {import.meta.env.MODE === 'android' && <AndroidWebUpdate/>}
    <p className="settings-intro">{account ? '断网时可继续记录，联网后自动同步。' : '记录保存在本机。换设备前请导出备份。'}</p>
  </section></div>;
}
