import { ArrowLeft } from 'lucide-react';
import { useAndroidBack } from '../../native/back';

export function SettingsHeader({ title, onBack, backLabel = '返回设置', disabled = false, eyebrow, onAndroidBack = onBack }: {
  title: string; onBack: () => void; backLabel?: string; disabled?: boolean; eyebrow?: string; onAndroidBack?: () => void;
}) {
  useAndroidBack('page', true, () => { if (!disabled) onAndroidBack(); });
  return <header className="settings-header">
    <button type="button" className="icon-button settings-back" aria-label={backLabel} disabled={disabled} onClick={onBack}>
      <ArrowLeft size={20}/>
    </button>
    <div className="settings-header-title">
      {eyebrow && <p>{eyebrow}</p>}
      <h1>{title}</h1>
    </div>
  </header>;
}
