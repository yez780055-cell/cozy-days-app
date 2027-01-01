import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Droplet, History, SlidersHorizontal, X } from 'lucide-react';
import { useAndroidBack } from '../native/back';
import { localId } from '../data/localId';
import {
  cycleStats,
  dateKey,
  dateStatus,
  dayNumber,
  daysBetween,
  localToday,
  shiftMonth,
  shortDate,
  validatePeriod,
  type DailyEntry,
  type PeriodEntry,
} from '../features/period/model';
import { usePeriod } from '../features/period/usePeriod';
import { clearPeriodDraft, usePeriodDraft } from '../features/period/recovery';
import { PeriodDailyFields } from '../features/period/DailyPeriodRecord';
import { PeriodEditor, PeriodHistory, PeriodSettings } from '../features/period/PeriodForms';
import { stateLabels } from '../features/period/PeriodCalendar';
import { Modal } from '../components/Modal';
import { Button } from '../components/Button';
import './period-pond.css';

export interface PondDayStone {
  date: string;
  day: number;
  status: '' | 'actual' | 'predicted' | 'ovulation' | 'fertile';
  today: boolean;
  selected: boolean;
  hasLog: boolean;
}

export interface PondCalendarState {
  month: string;
  days: PondDayStone[];
}

export interface PondBridge {
  open(state: PondCalendarState, onSelect: (date: string) => void, onReady?: () => void): void;
  update(state: PondCalendarState): void;
  close(done?: () => void): void;
  stop(): void;
}

function buildMonthStones(
  month: string,
  selected: string,
  today: string,
  data: ReturnType<typeof usePeriod>['data'],
): PondCalendarState {
  const first = dayNumber(`${month}-01`);
  const count = daysBetween(`${month}-01`, `${shiftMonth(month, 1)}-01`);
  const days: PondDayStone[] = [];
  for (let i = 0; i < count; i++) {
    const date = dateKey(first + i);
    const daily = data.days[date];
    const hasLog = Boolean(daily && (daily.flow || daily.mood || daily.symptoms.length > 0));
    days.push({
      date,
      day: i + 1,
      status: dateStatus(date, data, today),
      today: date === today,
      selected: date === selected,
      hasLog,
    });
  }
  return { month, days };
}

export default function PeriodPondOverlay({
  pond,
  onBackHome,
  registerBackHandler,
}: {
  pond: PondBridge;
  onBackHome: () => void;
  registerBackHandler?: (handler: (() => void) | null) => void;
}) {
  const {
    data,
    ready,
    error,
    saving,
    restoring,
    conflict,
    conflictData,
    resolveConflict,
    notice,
    update,
    retry,
  } = usePeriod();

  const [today] = useState(localToday);
  const [selected, setSelected] = useState(() => localToday());
  const [month, setMonth] = useState(() => localToday().slice(0, 7));
  const [closing, setClosing] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editing, setEditing] = useState<PeriodEntry>();
  const [cancelTarget, setCancelTarget] = useState<PeriodEntry>();
  const [toggleError, setToggleError] = useState('');
  const [quickUndo, setQuickUndo] = usePeriodDraft<{ id?: string }>('same-day-start', () => ({}));

  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const openedRef = useRef(false);

  const pondState = useMemo(
    () => buildMonthStones(month, selected, today, data),
    [month, selected, today, data],
  );
  const pondStateRef = useRef(pondState);
  pondStateRef.current = pondState;

  const handleSelectFromPond = useCallback((date: string) => {
    setSelected(date);
    setMonth(date.slice(0, 7));
    setToggleError('');
  }, []);

  useEffect(() => {
    openedRef.current = true;
    pond.open(pondStateRef.current, handleSelectFromPond);
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (!closingRef.current) pond.stop();
    };
  }, [pond, handleSelectFromPond]);

  useEffect(() => {
    if (!openedRef.current || closingRef.current) return;
    pond.update(pondState);
  }, [pond, pondState]);

  const handleBack = useCallback(() => {
    if (dailyOpen) {
      setDailyOpen(false);
      return;
    }
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    const finish = () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      onBackHome();
    };
    closeTimerRef.current = window.setTimeout(() => {
      try { pond.stop(); } finally { finish(); }
    }, 1200);
    try { pond.close(finish); } catch { finish(); }
  }, [dailyOpen, onBackHome, pond]);

  const hasModal = Boolean(historyOpen || settingsOpen || editing || cancelTarget);

  useEffect(() => {
    registerBackHandler?.(handleBack);
    return () => registerBackHandler?.(null);
  }, [handleBack, registerBackHandler]);

  useAndroidBack('page', !hasModal, handleBack);

  const stats = useMemo(() => cycleStats(data, today), [data, today]);
  const selectedStatus = dateStatus(selected, data, today);
  const selectedClosed = data.periods.find(p => p.end && p.start <= selected && selected <= p.end);
  const selectedCurrent = data.periods.find(p => !p.end && p.start <= selected);
  const selectedFuture = selected > today;
  const dailyEntry: DailyEntry = data.days[selected] ?? { date: selected, symptoms: [] };
  const hasDailyLog = Boolean(dailyEntry.flow || dailyEntry.mood || dailyEntry.symptoms.length > 0);

  function writePeriod(entry: PeriodEntry, action: 'start' | 'end' | 'cancel') {
    setToggleError('');
    let validation = '';
    void update(d => {
      const previous = d.periods.find(p => p.id === entry.id);
      if (action === 'start' && previous) {
        validation = '这次经期记录已保存。';
        return d;
      }
      if (action !== 'start' && (!previous || previous.end || previous.start !== entry.start)) {
        validation = '这次经期记录已变更，请重新选择日期。';
        return d;
      }
      if (action !== 'cancel') {
        validation = validatePeriod(entry, d.periods, today) ?? '';
        if (validation) return d;
      }
      const periods = d.periods.filter(p => p.id !== entry.id);
      return { ...d, periods: action === 'cancel' ? periods : [...periods, entry] };
    });
    if (validation) setToggleError(validation);
    return !validation;
  }

  function handlePrimaryAction() {
    if (!ready || selectedFuture) return;
    setToggleError('');
    if (selectedClosed) {
      setEditing(selectedClosed);
      return;
    }
    if (selectedCurrent) {
      if (selected !== selectedCurrent.start) {
        if (writePeriod({ ...selectedCurrent, end: selected }, 'end') && quickUndo.id === selectedCurrent.id) {
          setQuickUndo({});
        }
      } else if (selectedCurrent.start === today && quickUndo.id === selectedCurrent.id) {
        if (writePeriod(selectedCurrent, 'cancel')) setQuickUndo({});
      } else {
        setCancelTarget(selectedCurrent);
      }
      return;
    }
    const entry = { id: localId(), start: selected };
    if (writePeriod(entry, 'start')) {
      setQuickUndo({ id: entry.id });
    }
  }

  function handleDailyChange(next: DailyEntry) {
    if (!ready) return;
    const isEmpty = !next.flow && !next.mood && next.symptoms.length === 0;
    void update(d => {
      const days = { ...d.days };
      if (isEmpty) delete days[next.date];
      else days[next.date] = next;
      return { ...d, days };
    });
  }

  const primaryLabel = selectedFuture
    ? '未来日期不可记经期'
    : selectedClosed
      ? '修改本次经期'
      : selectedCurrent
        ? selected === selectedCurrent.start
          ? '撤销经期开始'
          : '经期结束'
        : '经期来了';

  const statusText = selectedStatus
    ? stateLabels[selectedStatus]
    : stats.remaining !== undefined && selected === today
      ? stats.remaining > 0
        ? `预计 ${stats.remaining} 天后`
        : stats.remaining === 0
          ? '预计今天开始'
          : `已推迟 ${Math.abs(stats.remaining)} 天`
      : '轻点池边小石头选日期';

  return (
    <section
      className={`pond-overlay${closing ? ' pond-overlay--closing' : ''}`}
      aria-label="生理期池塘日历"
    >
      <header className="pond-topbar">
        <button type="button" className="pond-pill" aria-label="返回小岛" onClick={handleBack} disabled={closing}>
          ‹ 小岛
        </button>

        <div className="pond-month-bar" role="group" aria-label="切换月份">
          <button
            type="button"
            aria-label="上个月"
            onClick={() => {
              const nextMonth = shiftMonth(month, -1);
              setMonth(nextMonth);
              setSelected(`${nextMonth}-01`);
              setToggleError('');
            }}
          >
            <ChevronLeft size={18} />
          </button>
          <span className="pond-month-label">
            {Number(month.slice(0, 4))}年{Number(month.slice(5))}月
          </span>
          <button
            type="button"
            aria-label="下个月"
            onClick={() => {
              const nextMonth = shiftMonth(month, 1);
              setMonth(nextMonth);
              setSelected(`${nextMonth}-01`);
              setToggleError('');
            }}
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="pond-top-actions">
          <button
            type="button"
            className="pond-icon-btn"
            aria-label="历史经期记录"
            onClick={() => setHistoryOpen(true)}
          >
            <History size={18} />
          </button>
          <button
            type="button"
            className="pond-icon-btn"
            aria-label="周期设置"
            onClick={() => setSettingsOpen(true)}
          >
            <SlidersHorizontal size={18} />
          </button>
        </div>
      </header>

      {(toggleError || error) && (
        <div className="pond-status-banner" role="alert">
          {toggleError || error}
        </div>
      )}

      {conflict && conflictData && (
        <div className="pond-recovery-card" role="alert">
          <p>{error || '记录库与恢复草稿存在冲突，双方均已保留。'}</p>
          {notice && <p className="period-fine">{notice}</p>}
          <div className="pond-dock-actions">
            <Button variant="soft" disabled={restoring} onClick={() => resolveConflict('database')}>保留记录库</Button>
            <Button variant="soft" disabled={restoring} onClick={() => resolveConflict('draft')}>恢复本地草稿</Button>
            <Button variant="ghost" disabled={restoring} onClick={() => void retry()}>重试</Button>
          </div>
        </div>
      )}

      <div className="pond-bottom">
        {dailyOpen && (
          <div className="pond-daily-sheet" role="region" aria-label={`${shortDate(selected)} 每日记录`}>
            <div className="pond-daily-head">
              <strong>{shortDate(selected)} · 流量与症状</strong>
              <button
                type="button"
                className="pond-daily-close"
                aria-label="收起每日记录"
                onClick={() => setDailyOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <PeriodDailyFields entry={dailyEntry} disabled={!ready || saving} onChange={handleDailyChange} />
          </div>
        )}

        <div className="pond-legend" aria-label="石头颜色图例">
          <span><i className="actual" aria-hidden="true" />经期</span>
          <span><i className="predicted" aria-hidden="true" />预测</span>
          <span><i className="ovulation" aria-hidden="true" />排卵</span>
          <span><i className="fertile" aria-hidden="true" />易孕</span>
          <span><i className="dew" aria-hidden="true" />有记录</span>
        </div>

        <div className="pond-dock">
          <div className="pond-dock-head">
            <span className="pond-dock-date">
              {shortDate(selected)}{selected === today ? ' · 今天' : ''}
            </span>
            <span className="pond-dock-meta">{statusText}</span>
          </div>
          <div className="pond-dock-actions">
            <button
              type="button"
              className={`pond-action-primary${selectedCurrent || selectedClosed ? ' pond-action-primary--soft' : ''}`}
              disabled={!ready || saving || selectedFuture}
              onClick={handlePrimaryAction}
            >
              {primaryLabel}
            </button>
            <button
              type="button"
              className="pond-action-secondary"
              disabled={!ready}
              aria-expanded={dailyOpen}
              onClick={() => setDailyOpen(v => !v)}
            >
              <Droplet size={15} />
              {hasDailyLog ? '已记症状' : '记症状'}
            </button>
          </div>
        </div>
      </div>

      {historyOpen && (
        <PeriodHistory
          data={data}
          error={error}
          saving={saving}
          onRetry={() => void retry()}
          onEdit={entry => {
            setHistoryOpen(false);
            setEditing(entry);
          }}
          onRemove={id => {
            void update(d => ({ ...d, periods: d.periods.filter(p => p.id !== id) }));
          }}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {editing && (
        <PeriodEditor
          entry={editing}
          data={data}
          today={today}
          onSave={async next => {
            const ok = await update(d => ({
              ...d,
              periods: [...d.periods.filter(p => p.id !== next.id), next],
            }));
            if (ok) {
              clearPeriodDraft(`editor-${next.id}`);
              setEditing(undefined);
            }
            return ok;
          }}
          onClose={() => setEditing(undefined)}
        />
      )}

      {settingsOpen && (
        <PeriodSettings
          data={data}
          today={today}
          onSave={async next => {
            const ok = await update(d => ({ ...d, settings: next }));
            if (ok) {
              clearPeriodDraft('settings');
              setSettingsOpen(false);
            }
            return ok;
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {cancelTarget && (
        <Modal title="撤销这次经期开始？" onClose={() => setCancelTarget(undefined)} className="period-dialog">
          <p>将移除 {shortDate(cancelTarget.start)} 开始的本次经期记录，该日期的流量与症状日记会保留。</p>
          <footer className="modal-actions">
            <Button variant="soft" onClick={() => setCancelTarget(undefined)}>保留</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (writePeriod(cancelTarget, 'cancel') && quickUndo.id === cancelTarget.id) {
                  setQuickUndo({});
                }
                setCancelTarget(undefined);
              }}
            >
              确认撤销
            </Button>
          </footer>
        </Modal>
      )}
    </section>
  );
}
