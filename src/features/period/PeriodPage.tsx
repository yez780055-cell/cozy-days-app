import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pencil, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { PeriodCalendar } from './PeriodCalendar';
import { DailyPeriodRecord, flows, moods, symptoms } from './DailyPeriodRecord';
import { PeriodChoiceIcon } from './PeriodArt';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { cycleStats, daysBetween, localToday, shortDate, sortedPeriods, validatePeriod, type DailyEntry, type PeriodEntry } from './model';
import { localId } from '../../data/localId';
import { usePeriod } from './usePeriod';
import { clearPeriodDraft, usePeriodDraft } from './recovery';
import { PeriodRecovery } from './PeriodRecovery';
import { PeriodEditor, PeriodSettings } from './PeriodForms';
import { useAndroidBack } from '../../native/back';
import './period.css';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function formatMonthDayDot(key: string) {
  return `${Number(key.slice(5, 7))}.${key.slice(8, 10)}`;
}

function summarizeDailyEntry(entry?: DailyEntry): string {
  if (!entry) return '';
  const parts: string[] = [];
  if (entry.flow) parts.push(`量${entry.flow}`);
  if (entry.mood) parts.push(entry.mood);
  if (entry.symptoms.length > 0) parts.push(entry.symptoms.slice(0, 2).join('、'));
  return parts.join(' · ');
}

export default function PeriodPage() {
  const {
    data,
    ready,
    error,
    saving,
    restoring,
    durable,
    conflict,
    conflictData,
    archives,
    restoreArchive,
    resolveConflict,
    notice,
    update,
    retry,
  } = usePeriod();

  const [today, setToday] = useState(localToday);
  // Always start aligned to today's month (fixes header vs calendar month desync)
  const [selected, setSelected] = useState(() => localToday());
  const [month, setMonth] = useState(() => localToday().slice(0, 7));

  const [todayLogOpen, setTodayLogOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerDailyOpen, setDrawerDailyOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [backups, setBackups] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [history, setHistory] = useState<{ id: string; start: string; end?: string; month: string }>();
  const [editingClosed, setEditingClosed] = useState<PeriodEntry>();
  const [cancel, setCancel] = useState<PeriodEntry>();
  const [removingHistoryId, setRemovingHistoryId] = useState<string>();
  const [toggleError, setToggleError] = useState('');
  const [quickUndo, setQuickUndo] = usePeriodDraft<{ id?: string }>('same-day-start', () => ({}));

  // Flip & tremble animation trigger when the 3 hanging cards change
  const [flipSeq, setFlipSeq] = useState(0);
  const prevCardKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const refresh = () => {
      const nextToday = localToday();
      setToday(prev => {
        if (prev !== nextToday) {
          setSelected(cur => (cur === prev ? nextToday : cur));
          setMonth(cur => (cur === prev.slice(0, 7) ? nextToday.slice(0, 7) : cur));
        }
        return nextToday;
      });
    };
    const timer = setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const hasModalOpen = Boolean(history || editingClosed || cancel || settingsOpen || backups || confirmRestore);

  // Close drawer or today-log sheet first on Android back / Escape before leaving PeriodPage
  useAndroidBack('overlay', (drawerOpen || todayLogOpen) && !hasModalOpen, () => {
    if (drawerOpen) setDrawerOpen(false);
    else if (todayLogOpen) setTodayLogOpen(false);
  });

  useEffect(() => {
    if ((!drawerOpen && !todayLogOpen) || hasModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      if (drawerOpen) setDrawerOpen(false);
      else if (todayLogOpen) setTodayLogOpen(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [drawerOpen, todayLogOpen, hasModalOpen]);

  // Compute today's period state & the 3 flip cards (defaulting to today's date when no data)
  const stats = useMemo(() => cycleStats(data, today), [data, today]);
  const todayClosed = data.periods.find(p => p.end && p.start <= today && today <= p.end);
  const todayCurrent = data.periods.find(p => !p.end && p.start <= today);
  const todayActivePeriod = todayCurrent ?? todayClosed;

  const { flipCards, statusLabel } = useMemo(() => {
    if (todayActivePeriod) {
      const dayNum = Math.max(1, Math.min(99, daysBetween(todayActivePeriod.start, today) + 1));
      const dStr = String(dayNum).padStart(2, '0');
      return {
        flipCards: ['D', dStr[0], dStr[1]] as [string, string, string],
        statusLabel: `经期第 ${dayNum} 天`,
      };
    }
    if (stats.next) {
      const mIdx = Math.max(0, Math.min(11, Number(stats.next.slice(5, 7)) - 1));
      const dStr = stats.next.slice(8, 10).padStart(2, '0');
      const rem = stats.remaining ?? 0;
      const label = rem > 0 ? `预计 ${rem} 天后` : rem === 0 ? '预计今天' : `已推迟 ${Math.abs(rem)} 天`;
      return {
        flipCards: [SHORT_MONTHS[mIdx], dStr[0], dStr[1]] as [string, string, string],
        statusLabel: label,
      };
    }
    // Fallback when no cycle prediction data: default to today's date (e.g. Dec / 0 / 6)
    const mIdx = Math.max(0, Math.min(11, Number(today.slice(5, 7)) - 1));
    const dStr = today.slice(8, 10).padStart(2, '0');
    return {
      flipCards: [SHORT_MONTHS[mIdx], dStr[0], dStr[1]] as [string, string, string],
      statusLabel: '暂无周期记录',
    };
  }, [stats.next, stats.remaining, today, todayActivePeriod]);

  const cardKey = flipCards.join('|');
  useEffect(() => {
    if (!ready) return;
    if (prevCardKeyRef.current !== null && prevCardKeyRef.current !== cardKey) {
      setFlipSeq(seq => seq + 1);
    }
    prevCardKeyRef.current = cardKey;
  }, [cardKey, ready]);

  // Selected date state (for calendar drawer)
  const selectedClosed = data.periods.find(p => p.end && p.start <= selected && selected <= p.end);
  const selectedCurrent = data.periods.find(p => !p.end && p.start <= selected);
  const selectedActive = selectedClosed
    ? selectedClosed.start === selectedClosed.end || selected !== selectedClosed.end
    : !!selectedCurrent;

  function selectDate(date: string) {
    setSelected(date);
    setMonth(date.slice(0, 7));
    setToggleError('');
    setDrawerDailyOpen(true);
  }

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
        validation = validatePeriod(entry, d.periods) ?? '';
        if (validation) return d;
      }
      const periods = d.periods.filter(p => p.id !== entry.id);
      return { ...d, periods: action === 'cancel' ? periods : [...periods, entry] };
    });
    if (validation) setToggleError(validation);
    return !validation;
  }

  function handlePrimaryTodayAction() {
    if (!ready) return;
    setToggleError('');
    if (todayClosed) {
      setEditingClosed(todayClosed);
      return;
    }
    if (todayCurrent) {
      if (today !== todayCurrent.start) {
        if (writePeriod({ ...todayCurrent, end: today }, 'end') && quickUndo.id === todayCurrent.id) {
          setQuickUndo({});
        }
      } else if (quickUndo.id === todayCurrent.id) {
        if (writePeriod(todayCurrent, 'cancel')) setQuickUndo({});
      } else {
        setCancel(todayCurrent);
      }
      return;
    }
    const entry = { id: localId(), start: today };
    if (writePeriod(entry, 'start')) {
      setQuickUndo({ id: entry.id });
    }
  }

  function toggleSelectedPeriod() {
    if (selectedClosed) return;
    if (selectedCurrent) {
      if (selected !== selectedCurrent.start) {
        if (writePeriod({ ...selectedCurrent, end: selected }, 'end') && quickUndo.id === selectedCurrent.id) {
          setQuickUndo({});
        }
      } else if (selectedCurrent.start === localToday() && quickUndo.id === selectedCurrent.id) {
        if (writePeriod(selectedCurrent, 'cancel')) setQuickUndo({});
      } else {
        setCancel(selectedCurrent);
      }
      return;
    }
    const entry = { id: localId(), start: selected };
    if (selected < localToday()) {
      setToggleError('');
      setHistory({ ...entry, month: selected.slice(0, 7) });
    } else if (writePeriod(entry, 'start') && selected === localToday()) {
      setQuickUndo({ id: entry.id });
    }
  }

  function updateDailyEntry(dateKey: string, value: DailyEntry) {
    void update(d => {
      const days = { ...d.days };
      if (!value.flow && !value.mood && !value.symptoms.length) delete days[dateKey];
      else days[dateKey] = value;
      return { ...d, days };
    });
  }

  const todayEntry: DailyEntry = data.days[today] ?? { date: today, symptoms: [] };
  const todaySummary = summarizeDailyEntry(data.days[today]);

  // Reverse-chronological history list with duration & interval
  const historyItems = useMemo(() => {
    const asc = sortedPeriods(data.periods);
    return asc
      .map((entry, idx) => {
        const duration = entry.end ? daysBetween(entry.start, entry.end) + 1 : undefined;
        const interval = idx > 0 ? daysBetween(asc[idx - 1].start, entry.start) : undefined;
        return { entry, duration, interval };
      })
      .reverse();
  }, [data.periods]);

  const primaryButtonText = todayClosed ? '修改本次经期' : todayCurrent ? '经期结束了' : '经期来了';

  return (
    <section className={`period-focus-page${flipSeq > 0 ? ' has-flipped' : ''}`} aria-label="生理期页面">
      {/* Strict 9:16 locked flip-card layer matching period-plant.webp wooden plaques */}
      <div className={`period-cards-frame${flipSeq > 0 ? ' is-trembling' : ''}`} key={`frame-${flipSeq}`}>
        <div className="period-flip-card period-flip-card--0" aria-label={`翻牌一：${flipCards[0]}`}>
          <span className="period-flip-value period-flip-value--text">{flipCards[0]}</span>
        </div>
        <div className="period-flip-card period-flip-card--1" aria-label={`翻牌二：${flipCards[1]}`}>
          <span className="period-flip-value">{flipCards[1]}</span>
        </div>
        <div className="period-flip-card period-flip-card--2" aria-label={`翻牌三：${flipCards[2]}`}>
          <span className="period-flip-value">{flipCards[2]}</span>
        </div>
      </div>

      {/* Floating error / conflict notice if present */}
      {(error || conflict || toggleError) && !drawerOpen && !hasModalOpen && (
        <div className="period-floating-alerts">
          {error && (
            <div className="period-error" role="alert">
              <p>{error}</p>
              <Button variant="soft" disabled={restoring || saving} onClick={retry}>重试</Button>
            </div>
          )}
          {conflict && (
            <section className="period-warning" aria-label="恢复来源">
              <p>存在冲突副本，选择前均不覆盖。{notice}</p>
              <div className="period-recovery-actions">
                <Button variant="soft" onClick={() => { setConfirmRestore(false); resolveConflict('database'); }}>使用记录库</Button>
                <Button variant="soft" onClick={() => setConfirmRestore(true)}>恢复草稿</Button>
              </div>
            </section>
          )}
          {toggleError && !history && <p className="period-error" role="alert">{toggleError}</p>}
        </div>
      )}

      {/* Layer 1: Clean Lower Apricot Control Dock */}
      <div className="period-dock">
        <p className="period-dock-status">{ready ? statusLabel : '读取中…'}</p>

        <button
          type="button"
          className={`period-primary-btn${todayCurrent ? ' is-ending' : ''}`}
          disabled={!ready || saving}
          onClick={handlePrimaryTodayAction}
        >
          {primaryButtonText}
        </button>

        {/* Compact Today Record Trigger (opens warm-paper sheet without shifting primary button) */}
        <div className="period-today-strip">
          <button
            type="button"
            className="period-today-trigger"
            aria-expanded={todayLogOpen}
            disabled={!ready}
            onClick={() => setTodayLogOpen(true)}
          >
            <span className="period-today-trigger-text">
              {todaySummary || '今日记录 · 流量 / 心情 / 症状'}
            </span>
            <ChevronDown size={15} strokeWidth={2} className="period-today-chevron" aria-hidden="true" />
          </button>
        </div>

        {/* Bottom Bookmark Handle for Layer 2: Botanical Specimen Journal Drawer */}
        <button
          type="button"
          className="period-drawer-handle"
          aria-expanded={drawerOpen}
          onClick={() => {
            setTodayLogOpen(false);
            setDrawerOpen(true);
          }}
        >
          <ChevronUp size={15} strokeWidth={2} aria-hidden="true" />
          <span>月历与历史花期</span>
        </button>

        {saving && <p className="period-storage" role="status">保存中…</p>}
        {!saving && error && (
          <p className="period-storage" role="status">
            {durable ? `未保存 · ${notice}` : '保存失败，请重试'}
          </p>
        )}
      </div>

      {/* Today Record Warm-Paper Sheet */}
      {todayLogOpen && ready && (
        <div
          className="period-drawer-backdrop"
          role="presentation"
          onClick={e => {
            if (e.target === e.currentTarget) setTodayLogOpen(false);
          }}
        >
          <div className="period-drawer period-drawer--today" role="dialog" aria-modal="true" aria-label="今日记录">
            <header className="period-drawer-header">
              <div>
                <h2>今日记录</h2>
                <small className="period-drawer-subtitle">{shortDate(today)}</small>
              </div>
              <button
                type="button"
                className="period-drawer-icon-btn"
                aria-label="关闭今日记录"
                onClick={() => setTodayLogOpen(false)}
              >
                <X size={18} strokeWidth={2} />
              </button>
            </header>
            <div className="period-drawer-scroll">
              {(
                [
                  { label: '流量', options: flows, field: 'flow' },
                  { label: '身体状况', options: symptoms, field: 'symptoms' },
                  { label: '心情', options: moods, field: 'mood' },
                ] as const
              ).map(({ label, options, field }) => (
                <div key={field} className="period-quick-group">
                  <span className="period-quick-label">{label}</span>
                  <div className="period-quick-pills">
                    {options.map((option, index) => {
                      const isSelected =
                        field === 'symptoms'
                          ? todayEntry.symptoms.includes(option)
                          : todayEntry[field] === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          className="period-quick-pill"
                          aria-pressed={isSelected}
                          onClick={() =>
                            updateDailyEntry(today, {
                              ...todayEntry,
                              [field]:
                                field === 'symptoms'
                                  ? isSelected
                                    ? todayEntry.symptoms.filter(s => s !== option)
                                    : [...todayEntry.symptoms, option]
                                  : isSelected
                                    ? undefined
                                    : option,
                            })
                          }
                        >
                          <PeriodChoiceIcon field={field} option={option} index={index} />
                          <span>{option}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Layer 2: Botanical Specimen Journal Drawer */}
      {drawerOpen && (
        <div
          className="period-drawer-backdrop"
          role="presentation"
          onClick={e => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="period-drawer" role="dialog" aria-modal="true" aria-label="月历与历史花期">
            <header className="period-drawer-header">
              <h2>月历与历史花期</h2>
              <div className="period-drawer-header-actions">
                {(conflict || archives.length > 0) && (
                  <button
                    type="button"
                    className="period-drawer-text-btn"
                    onClick={() => setBackups(true)}
                  >
                    恢复备份
                  </button>
                )}
                <button
                  type="button"
                  className="period-drawer-icon-btn"
                  aria-label="周期设置"
                  onClick={() => setSettingsOpen(true)}
                >
                  <SlidersHorizontal size={17} strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  className="period-drawer-icon-btn"
                  aria-label="关闭抽屉"
                  onClick={() => setDrawerOpen(false)}
                >
                  <X size={18} strokeWidth={2} />
                </button>
              </div>
            </header>

            <div className="period-drawer-scroll">
              {ready && (
                <>
                  <div className="period-drawer-calendar">
                    <PeriodCalendar
                      month={month}
                      selected={selected}
                      today={today}
                      data={data}
                      onMonth={setMonth}
                      onSelect={selectDate}
                    />
                  </div>

                  {/* Selected Date Action & Daily Log */}
                  <div className="period-drawer-selected-section">
                    <div className="period-drawer-selected-bar">
                      <div>
                        <strong>{shortDate(selected)}</strong>
                        <small>
                          {selectedClosed
                            ? '已结束经期'
                            : selectedCurrent
                              ? '经期中'
                              : selected < today
                                ? '非经期 · 可补录'
                                : '非经期'}
                        </small>
                      </div>
                      <div className="period-drawer-selected-ops">
                        {selectedClosed ? (
                          <button
                            type="button"
                            className="period-drawer-pill-btn"
                            onClick={() => setEditingClosed(selectedClosed)}
                          >
                            修改经期
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={`period-drawer-pill-btn${selectedActive ? ' is-active' : ''}`}
                            onClick={toggleSelectedPeriod}
                          >
                            {selectedCurrent ? (selected === selectedCurrent.start ? '取消经期' : '设为结束日') : '记为经期'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="period-drawer-text-btn"
                          aria-expanded={drawerDailyOpen}
                          onClick={() => setDrawerDailyOpen(v => !v)}
                        >
                          {drawerDailyOpen ? '收起记录' : '记录状态'}
                        </button>
                      </div>
                    </div>

                    {toggleError && !history && <p className="period-error" role="alert">{toggleError}</p>}

                    {drawerDailyOpen && (
                      <div className="period-drawer-daily">
                        <DailyPeriodRecord
                          date={selected}
                          today={today}
                          value={data.days[selected]}
                          active={selectedActive}
                          locked={!!selectedClosed}
                          onToggle={toggleSelectedPeriod}
                          onEditClosed={selectedClosed ? () => setEditingClosed(selectedClosed) : undefined}
                          onChange={value => updateDailyEntry(selected, value)}
                        />
                      </div>
                    )}
                  </div>

                  {/* Reverse-Chronological History List */}
                  <section className="period-drawer-history" aria-label="历史花期">
                    <header className="period-drawer-section-head">
                      <h3>历史花期</h3>
                      <span>
                        平均周期 {stats.cycleLength} 天 · 经期 {stats.periodLength} 天
                      </span>
                    </header>

                    {historyItems.length === 0 ? (
                      <p className="period-drawer-empty">暂无历史记录</p>
                    ) : (
                      <ul className="period-specimen-list">
                        {historyItems.map(({ entry, duration, interval }) => (
                          <li key={entry.id} className="period-specimen-item">
                            <div className="period-specimen-row">
                              <div className="period-specimen-info">
                                <strong>
                                  {formatMonthDayDot(entry.start)} – {entry.end ? formatMonthDayDot(entry.end) : '进行中'}
                                </strong>
                                <small>
                                  {duration ? `${duration} 天` : `第 ${Math.max(1, daysBetween(entry.start, today) + 1)} 天`}
                                  {interval !== undefined ? ` · 间隔 ${interval} 天` : ''}
                                </small>
                              </div>
                              <div className="period-specimen-actions">
                                <button
                                  type="button"
                                  className="period-drawer-icon-btn"
                                  aria-label={`修改 ${entry.start}`}
                                  onClick={() => setEditingClosed(entry)}
                                >
                                  <Pencil size={15} strokeWidth={1.9} />
                                </button>
                                <button
                                  type="button"
                                  className="period-drawer-icon-btn period-drawer-icon-btn--danger"
                                  aria-label={`删除 ${entry.start}`}
                                  onClick={() => setRemovingHistoryId(entry.id)}
                                >
                                  <Trash2 size={15} strokeWidth={1.9} />
                                </button>
                              </div>
                            </div>
                            {removingHistoryId === entry.id && (
                              <div className="period-delete-confirm">
                                <p>删除这次经期？每日记录会保留。</p>
                                <div className="period-recovery-actions">
                                  <Button variant="soft" onClick={() => setRemovingHistoryId(undefined)}>取消</Button>
                                  <Button
                                    variant="danger"
                                    onClick={() => {
                                      void update(d => ({ ...d, periods: d.periods.filter(p => p.id !== entry.id) }));
                                      setRemovingHistoryId(undefined);
                                    }}
                                  >
                                    删除
                                  </Button>
                                </div>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals (Preserving 100% existing data & recovery flows) */}
      {conflict && confirmRestore && (
        <Modal title="替换生理期记录？" layout="confirm" className="period-dialog" onClose={() => setConfirmRestore(false)}>
          <p>草稿将替换当前记录库的全部生理期记录。设备会先保留双方副本。</p>
          <div className="confirm-actions">
            <Button variant="soft" data-autofocus onClick={() => setConfirmRestore(false)}>取消</Button>
            <Button variant="danger" onClick={() => { resolveConflict('draft'); setConfirmRestore(false); }}>确认替换</Button>
          </div>
        </Modal>
      )}

      {backups && (
        <PeriodRecovery
          entries={[...archives, ...(conflictData ? [conflictData] : [])]}
          notice={notice}
          onClose={() => setBackups(false)}
          onRestore={value => {
            setBackups(false);
            setConfirmRestore(false);
            void restoreArchive(value);
          }}
        />
      )}

      {ready && settingsOpen && (
        <PeriodSettings
          data={data}
          today={today}
          onClose={() => setSettingsOpen(false)}
          onSave={async nextSettings => {
            const ok = await update(d => ({ ...d, settings: nextSettings }));
            if (ok) setSettingsOpen(false);
            return ok;
          }}
        />
      )}

      {ready && history && (
        <Modal
          title="选择经期结束日期"
          className="period-dialog period-end-dialog"
          onClose={() => {
            setHistory(undefined);
            setToggleError('');
          }}
        >
          <p className="period-fine">开始日期 {shortDate(history.start)}，选择最后一天后保存。</p>
          <PeriodCalendar
            month={history.month}
            selected={history.end ?? ''}
            today={today}
            data={data}
            minDate={history.start}
            maxDate={today}
            onMonth={nextMonth => setHistory({ ...history, month: nextMonth })}
            onSelect={end => {
              setHistory({ ...history, end, month: end.slice(0, 7) });
              setToggleError('');
            }}
          />
          {toggleError && <p className="error-message" role="alert">{toggleError}</p>}
          <footer className="modal-actions">
            <Button
              disabled={!history.end}
              onClick={() => {
                const { id, start, end } = history;
                if (end && writePeriod({ id, start, end }, 'start')) setHistory(undefined);
              }}
            >
              保存
            </Button>
          </footer>
        </Modal>
      )}

      {ready && editingClosed && (
        <PeriodEditor
          entry={editingClosed}
          data={data}
          today={today}
          onClose={() => {
            clearPeriodDraft('editor-' + editingClosed.id);
            setEditingClosed(undefined);
          }}
          onSave={async entry => {
            const ok = await update(d => {
              const previous = d.periods.find(p => p.id === editingClosed.id);
              const unchanged = previous?.start === editingClosed.start && previous.end === editingClosed.end;
              const alreadyApplied = previous?.start === entry.start && previous.end === entry.end;
              if ((!unchanged && !alreadyApplied) || validatePeriod(entry, d.periods)) return d;
              return { ...d, periods: d.periods.map(p => (p.id === entry.id ? entry : p)) };
            });
            if (ok) {
              clearPeriodDraft('editor-' + editingClosed.id);
              setEditingClosed(undefined);
            }
            return ok;
          }}
        />
      )}

      {ready && cancel && (
        <Modal title="取消这次经期记录？" layout="confirm" className="period-dialog" onClose={() => setCancel(undefined)}>
          <div className="confirm-actions">
            <Button variant="soft" data-autofocus onClick={() => setCancel(undefined)}>取消</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (writePeriod(cancel, 'cancel') && quickUndo.id === cancel.id) setQuickUndo({});
                setCancel(undefined);
              }}
            >
              确认取消
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
