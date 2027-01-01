import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { BookOpen, CloudSun, Droplet, Gift } from 'lucide-react';
import type { WorldSummary, WorldZone } from '../world/types';
import { World25dStage } from '../world/World25dStage';
import { islandSignals, type IslandSignals } from './islandSignals';
import './island-stage.css';

import type { Journal } from '../world/WorldFocusShell';
import type { PondBridge } from './PeriodPondOverlay';
import type { StakesBridge } from './TodoStakesOverlay';

type Stage = Window & {
  cozyJournal?: Journal;
  cozyPond?: PondBridge;
  cozyStakes?: StakesBridge;
  cozyRender?: (signals: IslandSignals, suspended: boolean) => void;
};
type Props = {
  summary: WorldSummary;
  receded: boolean;
  hasSettingsAlert?: boolean;
  onOpenSettings?: () => void;
  onSelectZone: (zone: WorldZone, journal?: Journal, pond?: PondBridge, stakes?: StakesBridge) => void;
};

export default function IslandStage({ summary, receded, hasSettingsAlert = false, onOpenSettings, onSelectZone }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [stage, setStage] = useState<Stage>();
  const [editing, setEditing] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [allowPeriod, setAllowPeriod] = useState(false);
  const signals = islandSignals(summary, allowPeriod);
  const { shoots, flowers, memory, pearl } = signals;

  useEffect(() => {
    if (!stage) return;
    const canvas = stage.document.querySelector('canvas');
    const fail = () => setFallback(true);
    canvas?.addEventListener('webglcontextlost', fail);
    const panel = stage.document.querySelector('dialog');
    const close = () => setEditing(false);
    panel?.addEventListener('close', close);
    return () => {
      panel?.removeEventListener('close', close);
      canvas?.removeEventListener('webglcontextlost', fail);
    };
  }, [stage]);

  useEffect(() => {
    stage?.cozyRender?.({ shoots, flowers, memory, pearl }, receded);
  }, [stage, shoots, flowers, memory, pearl, receded]);

  const slot = stage?.document.getElementById('privacy-slot');
  if (fallback) return <World25dStage summary={summary} receded={receded} onSelectZone={zone => onSelectZone(zone)} />;
  return <div className="island-trial">
    <iframe style={editing ? { zIndex: 50 } : undefined} title="云岛景观" ref={frame} src="/island/?embedded=1" onLoad={() => {
      const child = frame.current?.contentWindow as Stage | undefined;
      if (!child?.cozyRender) { setFallback(true); return; }
      setStage(child);
    }} />
    <div className="island-trial-tools">
      <button type="button" disabled={!stage} onClick={() => {
        setEditing(true);
        stage?.document.getElementById('gear')?.click();
      }}>
        <CloudSun size={17} /> 岛上时光
        {hasSettingsAlert && <span className="island-alert-dot" aria-hidden="true" />}
      </button>
    </div>
    {slot && createPortal(<>
      <label>本次允许经期影响水色
        <input type="checkbox" checked={allowPeriod} onChange={e => setAllowPeriod(e.target.checked)} />
      </label>
      <small>开启后，今天有实际经期记录时，池水会呈现珠光。旁人可能看到，关闭即恢复。</small>
      {onOpenSettings && (
        <button
          type="button"
          style={{
            marginTop: 10,
            width: '100%',
            padding: '10px 14px',
            borderRadius: 16,
            border: '1px solid #bfd3cc',
            background: '#edf6f2',
            color: '#25443a',
            fontSize: 14,
            fontWeight: 600,
            cursor: 'pointer',
          }}
          onClick={() => {
            stage?.document.querySelector('dialog')?.close();
            setEditing(false);
            onOpenSettings();
          }}
        >
          账号同步与数据备份 ↗
        </button>
      )}
    </>, slot)}
    <nav aria-label="云岛功能">
      <button type="button" onClick={() => onSelectZone('todo', undefined, undefined, stage?.cozyStakes)}>
        <BookOpen />待办 <small>{summary.todo.done}/{summary.todo.total}</small>
      </button>
      <button type="button" onClick={() => onSelectZone('period', undefined, stage?.cozyPond)}><Droplet />生理期</button>
      <button type="button" onClick={() => onSelectZone('anniversary')}><Gift />纪念日</button>
    </nav>
  </div>;
}
