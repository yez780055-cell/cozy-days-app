import { useState } from 'react';
import { CalendarDays, ChevronRight, Cloud, DatabaseBackup, Sparkles } from 'lucide-react';
import { CloudAccount, useCloudAccount } from '../cloud/CloudAccount';
import { CycleInfoPage } from '../period/CycleInfoPage';
import { BackupPage } from './BackupPage';
import { SettingsHeader } from './SettingsHeader';
import { AndroidWebUpdate } from '../../native/AndroidWebUpdate';
import { updateWorldPreferences, useWorldPreferences } from '../../world/worldPreferences';
import type { WorldLightingMode } from '../../world/types';

const LIGHTING_OPTIONS: { id: WorldLightingMode; name: string; desc: string }[] = [
  { id: 'auto', name: '随真实时间变化', desc: '清晨杏仁阳光 · 午后暖金 · 夜晚暖灯' },
  { id: 'morning', name: '恒定晨光', desc: '始终保持明亮通透的暖杏色晨光' },
  { id: 'evening', name: '恒定暖夜', desc: '柔和暮色夜空与台灯花园微光' },
];

export function SettingsPage({ onBack, islandMode = false }: { onBack: () => void; islandMode?: boolean }) {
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
  const activeLighting = LIGHTING_OPTIONS.find(opt => opt.id === worldPrefs.lighting) ?? LIGHTING_OPTIONS[1];
  const stageClass = `view-stage${navDir ? ` view-stage--${navDir}` : ''}`;
  if (section === 'cycle') return <div key="cycle" className={stageClass}><CycleInfoPage onBack={returnToSettings}/></div>;
  if (section === 'backup') return <div key="backup" className={stageClass}><BackupPage onBack={returnToSettings}/></div>;
  if (section === 'cloud') return <div key="cloud" className={stageClass}><CloudAccount onBack={returnToSettings}/></div>;

  if (section === 'appearance') return <div key="appearance" className={stageClass}><section className="settings-page" aria-label="外观与光影">
    <SettingsHeader title="外观与光影" onBack={returnToSettings}/>
    <h2 className="settings-section-title">微缩生态岛光影</h2>
    <div className="settings-group choice-options" role="radiogroup" aria-label="微缩生态岛光影">
      {LIGHTING_OPTIONS.map(opt => (
        <label key={opt.id} className="choice-option">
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
    <SettingsHeader title={islandMode ? '数据与同步' : '设置'} eyebrow={islandMode ? '云岛' : '小饱日常 · 2.0'} backLabel="返回小岛" onBack={onBack}/>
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
    {!islandMode && (
      <section aria-labelledby="settings-preferences">
        <h2 id="settings-preferences" className="settings-section-title">偏好与记录</h2>
        <div className="settings-group">
          <button type="button" className="settings-row" onClick={() => openSection('appearance')}>
            <Sparkles size={20} aria-hidden="true"/><span>外观与光影</span>
            <small>{activeLighting.name}</small>
            <ChevronRight size={18} aria-hidden="true"/>
          </button>
          <button type="button" className="settings-row" onClick={() => openSection('cycle')}>
            <CalendarDays size={20} aria-hidden="true"/><span>周期信息</span>
            <ChevronRight size={18} aria-hidden="true"/>
          </button>
        </div>
      </section>
    )}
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
