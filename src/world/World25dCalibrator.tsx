import { useState } from 'react';
import { Check, Copy, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  WORLD_25D_HOTSPOT_LABELS,
  type World25dConfig,
  type World25dHotspotBox,
  type World25dHotspotKey,
} from './world25dConfig';

const HOTSPOT_KEYS: World25dHotspotKey[] = ['todo', 'anniversary', 'anniversarySign', 'period'];

const FIELDS: {
  key: keyof World25dHotspotBox;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}[] = [
  { key: 'left', label: 'Left', min: 0, max: 95, step: 0.2, unit: '%' },
  { key: 'top', label: 'Top', min: 0, max: 95, step: 0.2, unit: '%' },
  { key: 'width', label: 'Width', min: 4, max: 45, step: 0.2, unit: '%' },
  { key: 'height', label: 'Height', min: 2, max: 35, step: 0.2, unit: '%' },
  { key: 'rotate', label: 'Rotate', min: -60, max: 60, step: 1, unit: '°' },
  { key: 'rotateX', label: 'RotX', min: -70, max: 70, step: 1, unit: '°' },
  { key: 'rotateY', label: 'RotY', min: -70, max: 70, step: 1, unit: '°' },
  { key: 'skewX', label: 'SkewX', min: -45, max: 45, step: 1, unit: '°' },
  { key: 'skewY', label: 'SkewY', min: -45, max: 45, step: 1, unit: '°' },
];

export function World25dCalibrator({
  open,
  activeKey,
  config,
  onToggleOpen,
  onSelectKey,
  onChangeBox,
  onReset,
}: {
  open: boolean;
  activeKey: World25dHotspotKey;
  config: World25dConfig;
  onToggleOpen: () => void;
  onSelectKey: (key: World25dHotspotKey) => void;
  onChangeBox: (key: World25dHotspotKey, patch: Partial<World25dHotspotBox>) => void;
  onReset: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const current = config[activeKey];

  async function handleCopy() {
    const json = JSON.stringify(config, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('复制 2.5D 热区坐标 JSON：', json);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        className="world25d-cal-trigger"
        onClick={onToggleOpen}
        aria-label="打开热区坐标校准工具"
      >
        <SlidersHorizontal size={14} aria-hidden="true" />
        <span>校准热区</span>
      </button>
    );
  }

  return (
    <aside className="world25d-cal-panel" aria-label="2.5D 热区坐标校准工具">
      <div className="world25d-cal-header">
        <strong>热区校准（可直接拖拽）</strong>
        <div className="world25d-cal-actions">
          <button type="button" onClick={() => void handleCopy()} title="复制全部热区 JSON">
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{copied ? '已复制' : '复制 JSON'}</span>
          </button>
          <button type="button" onClick={onReset} title="恢复默认坐标">
            <RotateCcw size={13} />
          </button>
          <button type="button" onClick={onToggleOpen} aria-label="关闭校准面板">
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="world25d-cal-tabs" role="tablist" aria-label="选择校准热区">
        {HOTSPOT_KEYS.map(key => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeKey === key}
            onClick={() => onSelectKey(key)}
          >
            {WORLD_25D_HOTSPOT_LABELS[key]}
          </button>
        ))}
      </div>

      <div className="world25d-cal-grid">
        {FIELDS.map(field => {
          const val = current[field.key];
          return (
            <label key={field.key} className="world25d-cal-row">
              <span>{field.label}</span>
              <input
                type="range"
                min={field.min}
                max={field.max}
                step={field.step}
                value={val}
                onChange={e => onChangeBox(activeKey, { [field.key]: Number(e.target.value) })}
              />
              <code>
                {Number.isInteger(val) ? val : val.toFixed(1)}
                {field.unit}
              </code>
            </label>
          );
        })}
      </div>
    </aside>
  );
}
