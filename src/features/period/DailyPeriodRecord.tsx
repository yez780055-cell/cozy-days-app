import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '../../components/Button';
import { shortDate, type DailyEntry } from './model';

export const flows = ['无', '点滴', '较少', '适中', '较多'];
export const symptoms = ['腹痛', '腰痛', '疲惫', '头痛', '胸部胀痛', '腹胀', '恶心', '痘痘', '其他'];
export const moods = ['开心', '平静', '放松', '疲倦', '焦虑', '低落', '易怒', '敏感', '难过'];

function FlowDrops({ level }: { level: number }) {
  if (level === 0) {
    return <span className="period-flow-dots period-flow-dots--none" aria-hidden="true">–</span>;
  }
  return (
    <span className="period-flow-dots" aria-hidden="true">
      {Array.from({ length: level }, (_, idx) => (
        <i key={idx} />
      ))}
    </span>
  );
}

export function PeriodDailyFields({
  entry,
  disabled = false,
  onChange,
}: {
  entry: DailyEntry;
  disabled?: boolean;
  onChange: (value: DailyEntry) => void;
}) {
  const [symptomsOpen, setSymptomsOpen] = useState(false);
  const [moodOpen, setMoodOpen] = useState(false);

  const symptomsSummary =
    entry.symptoms.length === 0
      ? '未记录'
      : entry.symptoms.length <= 2
        ? entry.symptoms.join('、')
        : `${entry.symptoms.slice(0, 2).join('、')} 等${entry.symptoms.length}项`;

  const moodSummary = entry.mood ?? '未记录';

  return (
    <div className="period-fields">
      {/* Primary horizontal flow strip */}
      <fieldset className="period-flow-field" disabled={disabled}>
        <legend className="period-field-label">
          <span>流量</span>
          {entry.flow && <small className="period-field-value">{entry.flow}</small>}
        </legend>
        <div className="period-flow-bar" role="group" aria-label="流量">
          {flows.map((option, index) => {
            const selected = entry.flow === option;
            return (
              <button
                key={option}
                type="button"
                className="period-flow-option"
                aria-pressed={selected}
                onClick={() =>
                  onChange({
                    ...entry,
                    flow: selected ? undefined : option,
                  })
                }
              >
                <FlowDrops level={index} />
                <span>{option}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Secondary collapsible menu: Symptoms */}
      <div className={`period-accordion${symptomsOpen ? ' is-open' : ''}`}>
        <button
          type="button"
          className="period-accordion-trigger"
          aria-expanded={symptomsOpen}
          aria-controls="period-symptoms-panel"
          disabled={disabled}
          onClick={() => setSymptomsOpen(v => !v)}
        >
          <span className="period-accordion-title">
            身体状况
            {entry.symptoms.length > 0 && <em className="period-accordion-badge">{entry.symptoms.length}</em>}
          </span>
          <span className={`period-accordion-summary${entry.symptoms.length > 0 ? ' has-value' : ''}`}>
            {symptomsSummary}
          </span>
          <ChevronDown size={15} strokeWidth={2} className="period-accordion-chevron" aria-hidden="true" />
        </button>
        {symptomsOpen && (
          <fieldset id="period-symptoms-panel" className="period-accordion-body" disabled={disabled}>
            <legend className="period-sr-only">身体状况（可多选）</legend>
            <div className="period-tag-grid">
              {symptoms.map(option => {
                const selected = entry.symptoms.includes(option);
                return (
                  <button
                    key={option}
                    type="button"
                    className="period-tag-chip"
                    aria-pressed={selected}
                    onClick={() =>
                      onChange({
                        ...entry,
                        symptoms: selected
                          ? entry.symptoms.filter(s => s !== option)
                          : [...entry.symptoms, option],
                      })
                    }
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
      </div>

      {/* Secondary collapsible menu: Mood */}
      <div className={`period-accordion${moodOpen ? ' is-open' : ''}`}>
        <button
          type="button"
          className="period-accordion-trigger"
          aria-expanded={moodOpen}
          aria-controls="period-mood-panel"
          disabled={disabled}
          onClick={() => setMoodOpen(v => !v)}
        >
          <span className="period-accordion-title">心情</span>
          <span className={`period-accordion-summary${entry.mood ? ' has-value' : ''}`}>
            {moodSummary}
          </span>
          <ChevronDown size={15} strokeWidth={2} className="period-accordion-chevron" aria-hidden="true" />
        </button>
        {moodOpen && (
          <fieldset id="period-mood-panel" className="period-accordion-body" disabled={disabled}>
            <legend className="period-sr-only">心情</legend>
            <div className="period-tag-grid">
              {moods.map(option => {
                const selected = entry.mood === option;
                return (
                  <button
                    key={option}
                    type="button"
                    className="period-tag-chip"
                    aria-pressed={selected}
                    onClick={() =>
                      onChange({
                        ...entry,
                        mood: selected ? undefined : option,
                      })
                    }
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
      </div>
    </div>
  );
}

export function DailyPeriodRecord({ date, today, value, active, locked, onToggle, onEditClosed, onChange }: {
  date: string; today: string; value?: DailyEntry; active: boolean; locked: boolean;
  onToggle: () => void; onEditClosed?: () => void; onChange: (value: DailyEntry) => void;
}) {
  const entry = value ?? { date, symptoms: [] };
  const future = date > today;
  const hint = locked ? (onEditClosed ? '已结束的经期可直接修改日期' : '已结束的经期可在设置 → 周期信息中修改')
    : active ? '经期中 · 关闭以记录结束日期'
    : date < today ? '非经期 · 开启后选择结束日期' : '非经期 · 开启以记录开始日期';

  return <section className="period-daily" aria-label="每日记录">
    <header className="period-section-heading">
      <h2>{date === today ? '今日记录' : '每日记录'}</h2>
      <time dateTime={date}>{shortDate(date)}</time>
    </header>
    <div className="period-toggle-row">
      <div><strong>经期状态</strong><small>{hint}</small></div>
      <button type="button" role="switch" aria-label="经期中" aria-checked={active} disabled={locked}
        className="period-switch" onClick={onToggle}><span aria-hidden="true"/></button>
    </div>
    {locked && onEditClosed && <div className="period-recovery-actions">
      <Button variant="soft" onClick={onEditClosed}>修改这次经期</Button>
    </div>}
    {future && <p className="period-fine">未来日期可设置经期状态，身体记录可在当天填写。</p>}
    <PeriodDailyFields entry={entry} disabled={future} onChange={onChange} />
  </section>;
}
