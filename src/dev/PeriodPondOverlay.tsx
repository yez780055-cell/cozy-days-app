import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Droplet, Pencil, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useAndroidBack } from '../native/back';
import { localId } from '../data/localId';
import {
  cycleStats,
  dateKey,
  dateStatus,
  dayNumber,
  daysBetween,
  findExtendablePeriod,
  localToday,
  planPeriodStart,
  shiftMonth,
  shortDate,
  sortedPeriods,
  validatePeriod,
  type DailyEntry,
  type PeriodEntry,
} from '../features/period/model';
import { usePeriod } from '../features/period/usePeriod';
import { usePeriodDraft } from '../features/period/recovery';
import { flows, moods, symptoms } from '../features/period/DailyPeriodRecord';
import { stateLabels } from '../features/period/PeriodCalendar';
import './period-pond.css';

export interface PondDayStone {
  date: string;
  day: number;
  status: '' | 'actual' | 'predicted' | 'ovulation' | 'fertile';
  today: boolean;
  selected: boolean;
  hasLog: boolean;
  logSig: string;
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

type DrawerMode = null | 'daily' | 'cycle';
type DailyTab = 'flow' | 'symptoms' | 'mood';
type CycleTab = 'history' | 'settings';

function moodTone(label: string): 'warm' | 'calm' | 'cool' {
  if (label === '开心') return 'warm';
  if (label === '平静' || label === '放松') return 'calm';
  return 'cool';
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
    const logSig = daily ? `${daily.flow ?? ''}|${daily.mood ?? ''}|${daily.symptoms.join(',')}` : '';
    days.push({
      date,
      day: i + 1,
      status: dateStatus(date, data, today),
      today: date === today,
      selected: date === selected,
      hasLog,
      logSig,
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
  const [drawer, setDrawer] = useState<DrawerMode>(null);
  const [dailyTab, setDailyTab] = useState<DailyTab>('flow');
  const [cycleTab, setCycleTab] = useState<CycleTab>('history');
  const [editing, setEditing] = useState<{ id: string; start: string; end: string; isNew?: boolean } | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<PeriodEntry | null>(null);
  const [toggleError, setToggleError] = useState('');
  const [cycleInput, setCycleInput] = useState('');
  const [periodInput, setPeriodInput] = useState('');
  const [settingsMsg, setSettingsMsg] = useState('');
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

  useEffect(() => {
    setCycleInput(String(data.settings.cycleLength));
    setPeriodInput(String(data.settings.periodLength));
  }, [data.settings.cycleLength, data.settings.periodLength]);

  const handleSelectFromPond = useCallback((date: string) => {
    setSelected(date);
    setMonth(date.slice(0, 7));
    setConfirmCancel(null);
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
    if (drawer) {
      setDrawer(null);
      setEditing(null);
      setRemovingId(null);
      return;
    }
    if (confirmCancel) {
      setConfirmCancel(null);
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
  }, [confirmCancel, drawer, onBackHome, pond]);

  useEffect(() => {
    registerBackHandler?.(handleBack);
    return () => registerBackHandler?.(null);
  }, [handleBack, registerBackHandler]);

  useAndroidBack('page', true, handleBack);

  const stats = useMemo(() => cycleStats(data, today), [data, today]);
  const selectedStatus = dateStatus(selected, data, today);
  const selectedClosed = data.periods.find(p => p.end && p.start <= selected && selected <= p.end);
  const selectedCurrent = data.periods.find(p => !p.end && p.start <= selected);
  const selectedFuture = selected > today;
  const startPlan = useMemo(
    () => (selectedFuture || selectedClosed || selectedCurrent ? null : planPeriodStart(selected, data, today)),
    [selectedFuture, selectedClosed, selectedCurrent, selected, data, today],
  );
  const extendablePeriod = useMemo(
    () => (selectedFuture || selectedClosed || selectedCurrent ? undefined : findExtendablePeriod(selected, data)),
    [selectedFuture, selectedClosed, selectedCurrent, selected, data],
  );
  const dailyEntry: DailyEntry = data.days[selected] ?? { date: selected, symptoms: [] };
  const hasDailyLog = Boolean(dailyEntry.flow || dailyEntry.mood || dailyEntry.symptoms.length > 0);

  function writePeriod(entry: PeriodEntry, action: 'start' | 'end' | 'cancel' | 'edit') {
    setToggleError('');
    let validation = '';
    void update(d => {
      const previous = d.periods.find(p => p.id === entry.id);
      if (action === 'start' && previous) {
        validation = '这次经期记录已保存。';
        return d;
      }
      if ((action === 'end' || action === 'cancel') && (!previous || previous.end || previous.start !== entry.start)) {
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
    setConfirmCancel(null);
    if (selectedClosed) {
      setDrawer('cycle');
      setCycleTab('history');
      setEditing({ id: selectedClosed.id, start: selectedClosed.start, end: selectedClosed.end ?? '' });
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
        setConfirmCancel(selectedCurrent);
      }
      return;
    }
    const plan = planPeriodStart(selected, data, today);
    const entry: PeriodEntry = { id: localId(), start: plan.start, ...(plan.end ? { end: plan.end } : {}) };
    if (writePeriod(entry, 'start') && plan.mode === 'ongoing') {
      setQuickUndo({ id: entry.id });
    }
  }

  function handleAdjustClosedEnd(target: PeriodEntry, nextEnd: string) {
    if (!ready || selectedFuture) return;
    writePeriod({ ...target, end: nextEnd }, 'edit');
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

  async function saveEditedPeriod(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const next: PeriodEntry = { id: editing.id, start: editing.start, end: editing.end || undefined };
    const msg = validatePeriod(next, data.periods, today);
    if (msg) {
      setToggleError(msg);
      return;
    }
    setToggleError('');
    const ok = await update(d => ({
      ...d,
      periods: [...d.periods.filter(p => p.id !== next.id), next],
    }));
    if (ok) setEditing(null);
  }

  async function saveCycleSettings(e: FormEvent) {
    e.preventDefault();
    const cycleLength = Number(cycleInput);
    const periodLength = Number(periodInput);
    if (!Number.isInteger(cycleLength) || cycleLength < 15 || cycleLength > 90) {
      setSettingsMsg('周期长度需在 15–90 天之间。');
      return;
    }
    if (!Number.isInteger(periodLength) || periodLength < 1 || periodLength > Math.min(15, cycleLength)) {
      setSettingsMsg('经期长度需在 1–15 天之间且不超过周期长度。');
      return;
    }
    setSettingsMsg('');
    const ok = await update(d => ({ ...d, settings: { cycleLength, periodLength } }));
    setSettingsMsg(ok ? '已保存周期设置' : '保存失败，请重试。');
  }

  const primaryLabel = selectedFuture
    ? '未来日期不可记经期'
    : selectedClosed
      ? '修改本次经期'
      : selectedCurrent
        ? selected === selectedCurrent.start
          ? '撤销经期开始'
          : '经期结束'
        : startPlan?.mode === 'backfill'
          ? '补录经期'
          : '经期来了';

  const statusText = selectedClosed
    ? `${shortDate(selectedClosed.start)}–${shortDate(selectedClosed.end!)} · 已记录`
    : startPlan?.mode === 'backfill' && startPlan.end
      ? `补录 ${shortDate(startPlan.start)}–${shortDate(startPlan.end)}`
      : selectedStatus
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
              setConfirmCancel(null);
              setToggleError('');
            }}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="pond-month-label"
            title="回到今天"
            onClick={() => {
              setMonth(today.slice(0, 7));
              setSelected(today);
              setConfirmCancel(null);
              setToggleError('');
            }}
          >
            {Number(month.slice(0, 4))}年{Number(month.slice(5))}月
          </button>
          <button
            type="button"
            aria-label="下个月"
            onClick={() => {
              const nextMonth = shiftMonth(month, 1);
              setMonth(nextMonth);
              setSelected(`${nextMonth}-01`);
              setConfirmCancel(null);
              setToggleError('');
            }}
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <button
          type="button"
          className="pond-icon-btn"
          aria-label="周期与记录"
          aria-expanded={drawer === 'cycle'}
          onClick={() => {
            setDrawer(cur => (cur === 'cycle' ? null : 'cycle'));
            setEditing(null);
            setRemovingId(null);
            setSettingsMsg('');
          }}
        >
          <SlidersHorizontal size={18} />
        </button>
      </header>

      {(toggleError || error) && (
        <div className="pond-status-banner" role="alert">
          {toggleError || error}
        </div>
      )}

      {conflict && conflictData && (
        <div className="pond-recovery-card" role="alert">
          <strong>记录存在冲突，双方均已保留</strong>
          {notice && <p className="pond-hint">{notice}</p>}
          <div className="pond-dock-actions">
            <button type="button" className="pond-action-secondary" disabled={restoring} onClick={() => resolveConflict('database')}>
              保留记录库
            </button>
            <button type="button" className="pond-action-secondary" disabled={restoring} onClick={() => resolveConflict('draft')}>
              恢复草稿
            </button>
            <button type="button" className="pond-action-secondary" disabled={restoring} onClick={() => void retry()}>
              重试
            </button>
          </div>
        </div>
      )}

      <div className="pond-bottom">
        {drawer === 'daily' && (
          <div className="pond-daily-tray" role="region" aria-label={`${shortDate(selected)} 每日记录`}>
            <div className="pond-daily-bar">
              <div className="pond-daily-tabs" role="tablist" aria-label="每日记录分类">
                <button
                  type="button"
                  role="tab"
                  aria-selected={dailyTab === 'flow'}
                  onClick={() => setDailyTab('flow')}
                >
                  流量
                  {dailyEntry.flow && <span className="pond-tab-badge">{dailyEntry.flow}</span>}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dailyTab === 'symptoms'}
                  onClick={() => setDailyTab('symptoms')}
                >
                  症状
                  {dailyEntry.symptoms.length > 0 && (
                    <span className="pond-tab-badge pond-tab-badge--sage">{dailyEntry.symptoms.length}</span>
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dailyTab === 'mood'}
                  onClick={() => setDailyTab('mood')}
                >
                  心情
                  {dailyEntry.mood && <span className="pond-tab-badge pond-tab-badge--sage">{dailyEntry.mood}</span>}
                </button>
              </div>
              <button type="button" className="pond-sheet-close" aria-label="收起每日记录" onClick={() => setDrawer(null)}>
                <X size={16} />
              </button>
            </div>

            {dailyTab === 'flow' && (
              <div className="pond-flow-scale" role="group" aria-label="流量">
                {flows.map((option, idx) => {
                  const pressed = dailyEntry.flow === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      className="pond-flow-step"
                      aria-pressed={pressed}
                      disabled={!ready || saving}
                      onClick={() => handleDailyChange({ ...dailyEntry, flow: pressed ? undefined : option })}
                    >
                      <span className="pond-flow-drops" aria-hidden="true">
                        {idx === 0 ? '—' : Array.from({ length: idx }, (_, n) => <i key={n} />)}
                      </span>
                      <span>{option}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {dailyTab === 'symptoms' && (
              <div className="pond-chip-grid" role="group" aria-label="症状">
                {symptoms.map(item => {
                  const pressed = dailyEntry.symptoms.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      className="pond-chip-compact"
                      aria-pressed={pressed}
                      disabled={!ready || saving}
                      onClick={() =>
                        handleDailyChange({
                          ...dailyEntry,
                          symptoms: pressed
                            ? dailyEntry.symptoms.filter(s => s !== item)
                            : [...dailyEntry.symptoms, item],
                        })
                      }
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            )}

            {dailyTab === 'mood' && (
              <div className="pond-chip-grid" role="group" aria-label="心情">
                {moods.map(item => {
                  const pressed = dailyEntry.mood === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      className="pond-chip-compact"
                      aria-pressed={pressed}
                      disabled={!ready || saving}
                      onClick={() => handleDailyChange({ ...dailyEntry, mood: pressed ? undefined : item })}
                    >
                      <i className={`pond-mood-dot pond-mood-dot--${moodTone(item)}`} aria-hidden="true" />
                      {item}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {drawer === 'cycle' && (
          <div className="pond-sheet" role="region" aria-label="周期与记录">
            <div className="pond-sheet-head">
              <strong>周期与记录</strong>
              <button
                type="button"
                className="pond-sheet-close"
                aria-label="收起周期与记录"
                onClick={() => { setDrawer(null); setEditing(null); setRemovingId(null); }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="pond-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={cycleTab === 'history'}
                onClick={() => setCycleTab('history')}
              >
                概览与历史
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={cycleTab === 'settings'}
                onClick={() => setCycleTab('settings')}
              >
                周期设置
              </button>
            </div>

            {cycleTab === 'history' ? (
              <>
                <div className="pond-stats-row">
                  <div className="pond-stat-card">
                    <strong>{stats.cycleLength} 天</strong>
                    <small>平均周期</small>
                  </div>
                  <div className="pond-stat-card">
                    <strong>{stats.periodLength} 天</strong>
                    <small>平均经期</small>
                  </div>
                  <div className="pond-stat-card">
                    <strong>{stats.next ? shortDate(stats.next) : '—'}</strong>
                    <small>预计下次</small>
                  </div>
                </div>

                {!editing && (
                  <button
                    type="button"
                    className="pond-action-secondary"
                    style={{ width: '100%', justifyContent: 'center' }}
                    disabled={!ready || saving}
                    onClick={() => {
                      const base = selected <= today ? selected : today;
                      const plan = planPeriodStart(base, data, today);
                      setEditing({ id: localId(), start: plan.start, end: plan.end ?? base, isNew: true });
                      setToggleError('');
                    }}
                  >
                    <Plus size={15} />
                    补录历史经期
                  </button>
                )}

                {editing && (
                  <form className="pond-history-item" onSubmit={e => void saveEditedPeriod(e)}>
                    <strong style={{ fontSize: 13 }}>{editing.isNew ? '补录历史经期' : '修改经期日期'}</strong>
                    <label className="pond-field">
                      <span>开始日期</span>
                      <input
                        type="date"
                        required
                        max={today}
                        value={editing.start}
                        onChange={e => setEditing({ ...editing, start: e.target.value })}
                      />
                    </label>
                    <label className="pond-field">
                      <span>结束日期</span>
                      <input
                        type="date"
                        required={editing.isNew}
                        min={editing.start}
                        max={today}
                        value={editing.end}
                        onChange={e => setEditing({ ...editing, end: e.target.value })}
                      />
                    </label>
                    <div className="pond-dock-actions">
                      <button type="button" className="pond-action-secondary" onClick={() => setEditing(null)}>取消</button>
                      <button type="submit" className="pond-action-primary pond-action-primary--soft" disabled={saving}>
                        {editing.isNew ? '保存补录' : '保存修改'}
                      </button>
                    </div>
                  </form>
                )}

                <ul className="pond-history-list">
                  {sortedPeriods(data.periods).reverse().map(entry => (
                    <li key={entry.id} className="pond-history-item">
                      <div className="pond-history-row">
                        <span>{entry.start} — {entry.end ? shortDate(entry.end) : '进行中'}</span>
                        <div className="pond-history-actions">
                          <button
                            type="button"
                            className="pond-mini-btn"
                            aria-label={`修改 ${entry.start}`}
                            onClick={() => setEditing({ id: entry.id, start: entry.start, end: entry.end ?? '' })}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="pond-mini-btn pond-mini-btn--danger"
                            aria-label={`删除 ${entry.start}`}
                            onClick={() => setRemovingId(entry.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      {removingId === entry.id && (
                        <div className="pond-confirm-strip">
                          <span>确认删除本次记录？</span>
                          <div className="pond-history-actions">
                            <button type="button" className="pond-mini-btn" onClick={() => setRemovingId(null)}>取消</button>
                            <button
                              type="button"
                              className="pond-mini-btn pond-mini-btn--danger"
                              onClick={() => {
                                void update(d => ({ ...d, periods: d.periods.filter(p => p.id !== entry.id) }));
                                setRemovingId(null);
                              }}
                            >
                              删除
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                {!data.periods.length && <p className="pond-hint">还没有经期记录，点池塘小石头即可开始记录。</p>}
              </>
            ) : (
              <form className="pond-form-grid" onSubmit={e => void saveCycleSettings(e)}>
                <label className="pond-field">
                  <span>默认周期长度（天）</span>
                  <input
                    type="number"
                    min={15}
                    max={90}
                    required
                    value={cycleInput}
                    onChange={e => setCycleInput(e.target.value)}
                  />
                </label>
                <label className="pond-field">
                  <span>默认经期长度（天）</span>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    required
                    value={periodInput}
                    onChange={e => setPeriodInput(e.target.value)}
                  />
                </label>
                <p className="pond-hint">
                  历史记录不足时使用默认设置；排卵日按预计下次前 14 天估算，仅供日常记录参考。
                </p>
                {settingsMsg && <p className="pond-hint" role="status">{settingsMsg}</p>}
                <button type="submit" className="pond-action-primary pond-action-primary--soft" disabled={saving}>
                  保存周期设置
                </button>
              </form>
            )}
          </div>
        )}

        {!drawer && (
          <div className="pond-legend" aria-label="石头颜色图例">
            <span><i className="actual" aria-hidden="true" />经期</span>
            <span><i className="predicted" aria-hidden="true" />预测</span>
            <span><i className="ovulation" aria-hidden="true" />排卵</span>
            <span><i className="fertile" aria-hidden="true" />易孕</span>
            <span><i className="dew" aria-hidden="true" />有记录</span>
          </div>
        )}

        <div className="pond-dock">
          <div className="pond-dock-head">
            <span className="pond-dock-date">
              {shortDate(selected)}{selected === today ? ' · 今天' : ''}
            </span>
            <span className="pond-dock-meta">{statusText}</span>
          </div>

          {confirmCancel ? (
            <div className="pond-confirm-strip">
              <span>撤销 {shortDate(confirmCancel.start)} 开始的经期？</span>
              <div className="pond-history-actions">
                <button type="button" className="pond-mini-btn" onClick={() => setConfirmCancel(null)}>保留</button>
                <button
                  type="button"
                  className="pond-mini-btn pond-mini-btn--danger"
                  onClick={() => {
                    if (writePeriod(confirmCancel, 'cancel') && quickUndo.id === confirmCancel.id) {
                      setQuickUndo({});
                    }
                    setConfirmCancel(null);
                  }}
                >
                  确认撤销
                </button>
              </div>
            </div>
          ) : (
            <div className="pond-dock-actions">
              <button
                type="button"
                className={`pond-action-primary${selectedCurrent || selectedClosed ? ' pond-action-primary--soft' : ''}`}
                disabled={!ready || saving || selectedFuture}
                onClick={handlePrimaryAction}
              >
                {primaryLabel}
              </button>
              {selectedClosed && selected < selectedClosed.end! && (
                <button
                  type="button"
                  className="pond-action-secondary"
                  disabled={!ready || saving}
                  onClick={() => handleAdjustClosedEnd(selectedClosed, selected)}
                >
                  设这天结束
                </button>
              )}
              {extendablePeriod && (
                <button
                  type="button"
                  className="pond-action-secondary"
                  disabled={!ready || saving}
                  onClick={() => handleAdjustClosedEnd(extendablePeriod, selected)}
                >
                  延至这天
                </button>
              )}
              <button
                type="button"
                className="pond-action-secondary"
                disabled={!ready}
                aria-expanded={drawer === 'daily'}
                onClick={() => setDrawer(cur => (cur === 'daily' ? null : 'daily'))}
              >
                <Droplet size={15} />
                {hasDailyLog ? '已记症状' : '记症状'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
