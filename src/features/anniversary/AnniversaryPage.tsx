import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { cloudChanged } from '../../data/cloudTypes';
import { Camera, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { DateWheelPicker } from './DateWheelPicker';
import { anniversaryRepository } from '../../data/database';
import { dateKey, defaultSpecialDays, localDate, lunarLabel, occurrenceTiming, resolvedTimingMode, timing, timingModes, addDays, type Anniversary } from './model';
import { PhotoEditor } from './PhotoEditor';
import { useAndroidBack } from '../../native/back';
import { getPageSession, setPageSession } from '../../app/pageSession';
import './anniversary.css';

const themes = ['恋爱', '生日', '生活', '成长'] as const;
const timingLabels = { countdown: '倒计时', cumulative: '正计时' };
const listOrder = { today: 0, upcoming: 0, cumulative: 1, past: 2 };
const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'] as const;
const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

const SWIPE_EDGE_GUARD_PX = 28;
const SWIPE_THRESHOLD_PX = 42;

function formatCnDate(key: string, withWeekday = false) {
  const [y, m, d] = key.split('-').map(Number);
  const base = `${y}年${m}月${d}日`;
  if (!withWeekday) return base;
  return `${base} ${weekdays[localDate(key).getDay()]}`;
}

function compactLunar(row: Anniversary) {
  return lunarLabel(row).replace(/^农历\s*·\s*/, '农历');
}

function humanSpan(days: number): string {
  const abs = Math.abs(days);
  if (abs < 14) return '';
  if (abs < 60) {
    const weeks = Math.floor(abs / 7);
    const rem = abs % 7;
    return rem ? `约 ${weeks} 周 ${rem} 天` : `整 ${weeks} 周`;
  }
  const years = Math.floor(abs / 365);
  const remAfterYears = abs % 365;
  const months = Math.floor(remAfterYears / 30);
  if (years > 0) {
    return months > 0 ? `约 ${years} 年 ${months} 个月` : `约 ${years} 年`;
  }
  const remDays = remAfterYears % 30;
  return remDays >= 5 ? `约 ${months} 个月 ${remDays} 天` : `约 ${months} 个月`;
}

function nextMilestone(row: Anniversary, elapsedDays: number): { day: number; left: number; date: string } | null {
  if (resolvedTimingMode(row) !== 'cumulative') return null;
  const list = [...(row.specialDays ?? defaultSpecialDays)].sort((a, b) => a - b);
  const target = list.find(day => day > elapsedDays);
  if (!target) return null;
  return {
    day: target,
    left: target - elapsedDays,
    date: addDays(row.date, target - 1),
  };
}

function eventType(row: Anniversary) {
  if (row.theme === '生日') return '生日';
  return row.yearly && (row.theme === '恋爱' || resolvedTimingMode(row) === 'cumulative') ? '周年' : row.theme;
}

function themeTone(theme: string) {
  if (theme === '生日') return 'birthday';
  if (theme === '恋爱' || theme === '周年') return 'yearly';
  if (theme === '成长') return 'growth';
  return 'life';
}

function newAnniversary(date: string): Anniversary {
  const now = Date.now();
  return { name: '', date, theme: '生活', note: '', icon: '♡', yearly: true, color: 'pink', createdAt: now, updatedAt: now };
}

function AnniversaryForm({
  value,
  onSave,
  busy,
  onDirty,
}: {
  value: Anniversary;
  onSave: (value: Anniversary) => Promise<void>;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
}) {
  const [draft, setDraft] = useState<Anniversary>(() => {
    const saved = getPageSession('anniversaryDraft');
    if (saved && saved.id === value.id) {
      return {
        ...value,
        name: saved.name,
        date: saved.date,
        note: saved.note,
        theme: saved.theme as Anniversary['theme'],
        yearly: saved.yearly,
      };
    }
    return value;
  });
  const [dateDirty, setDateDirty] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [specialInput, setSpecialInput] = useState((value.specialDays ?? defaultSpecialDays).join('、'));
  const parsedSpecial = specialInput.trim() ? specialInput.split(/[、,，\s]+/).map(Number) : [];
  const specialValid = parsedSpecial.length <= 100 && parsedSpecial.every(day => Number.isSafeInteger(day) && day > 0 && day <= 1000000);
  const isDirty = dateDirty || JSON.stringify(draft) !== JSON.stringify(value);

  useEffect(() => { onDirty(isDirty); }, [isDirty, onDirty]);
  useEffect(() => {
    if (isDirty) {
      setPageSession('anniversaryDraft', {
        id: value.id,
        name: draft.name,
        date: draft.date,
        note: draft.note,
        theme: draft.theme,
        yearly: draft.yearly,
      });
    } else if (getPageSession('anniversaryDraft')?.id === value.id) {
      setPageSession('anniversaryDraft', undefined);
    }
  }, [isDirty, value.id, draft.name, draft.date, draft.note, draft.theme, draft.yearly]);

  const mode = resolvedTimingMode(draft);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!dateOpen && specialValid) void onSave({ ...draft, timingMode: mode });
  }

  return (
    <form className="ann-form" onSubmit={submit}>
      <label className="ann-form-title-field">
        <input
          data-autofocus
          className="ann-title-input"
          aria-label="纪念日名称"
          required
          maxLength={60}
          value={draft.name}
          onChange={e => setDraft({ ...draft, name: e.target.value })}
          placeholder="写下纪念日名称..."
        />
      </label>

      <div className="ann-theme-field">
        <span className="ann-row-label">主题</span>
        <div className="ann-theme-grid" role="group" aria-label="主题">
          {themes.map(th => (
            <button
              type="button"
              key={th}
              aria-pressed={draft.theme === th}
              className={`ann-theme-opt ann-theme-opt--${themeTone(th)}`}
              onClick={() => setDraft({ ...draft, theme: th })}
            >
              {th}
            </button>
          ))}
        </div>
      </div>

      <div className="ann-form-rows">
        <div className="ann-edit-row">
          <span className="ann-row-label">起始日期</span>
          <button
            type="button"
            className="ann-date-trigger"
            aria-label="选择日期"
            aria-expanded={dateOpen}
            onClick={() => setDateOpen(!dateOpen)}
          >
            {draft.date.replace(/-/g, ' / ')} <span aria-hidden="true">›</span>
          </button>
        </div>

        {dateOpen && (
          <DateWheelPicker
            value={draft}
            onDirty={setDateDirty}
            onCancel={() => setDateOpen(false)}
            onConfirm={patch => {
              setDraft({ ...draft, ...patch });
              setDateOpen(false);
            }}
          />
        )}

        <div className="ann-edit-row">
          <span className="ann-row-label">历法</span>
          <button
            type="button"
            className="ann-date-trigger"
            onClick={() => setDateOpen(!dateOpen)}
          >
            {draft.calendar === 'lunar' ? lunarLabel(draft) : '公历'} <span aria-hidden="true">›</span>
          </button>
        </div>

        <div className="ann-edit-row">
          <span className="ann-row-label">计时方式</span>
          <div className="ann-segment" role="group" aria-label="计时方式">
            {timingModes.map(item => (
              <button
                type="button"
                key={item}
                aria-pressed={mode === item}
                onClick={() => setDraft({ ...draft, timingMode: item })}
              >
                {timingLabels[item]}
              </button>
            ))}
          </div>
        </div>

        <label className="ann-repeat">
          <span className="ann-row-label">每年重复</span>
          <input
            type="checkbox"
            checked={draft.yearly}
            onChange={e => setDraft({ ...draft, yearly: e.target.checked })}
          />
        </label>
      </div>

      {mode === 'cumulative' && (
        <details className="ann-advanced">
          <summary>累计节点</summary>
          <label className="ann-advanced-field">
            <span>自定义天数</span>
            <input
              aria-label="自定义累计天数"
              value={specialInput}
              placeholder="如 100、520、1000"
              onChange={event => {
                const text = event.target.value;
                setSpecialInput(text);
                const values = text.trim() ? text.split(/[、,，\s]+/).map(Number) : [];
                setDraft({ ...draft, specialDays: [...new Set(values)].sort((a, b) => a - b) });
              }}
            />
          </label>
          {!specialValid && <p role="alert" className="error-message">请输入 1～1000000 的整数，最多 100 个。</p>}
        </details>
      )}

      <label className="ann-note-field">
        <span className="ann-row-label">备注</span>
        <textarea
          aria-label="备注"
          rows={2}
          maxLength={500}
          placeholder="选填..."
          value={draft.note}
          onChange={e => setDraft({ ...draft, note: e.target.value })}
        />
      </label>

      <footer className="modal-actions">
        <Button type="submit" disabled={busy || dateOpen || !draft.name.trim() || !specialValid}>
          {busy ? '保存中…' : '保存'}
        </Button>
      </footer>
    </form>
  );
}

export default function AnniversaryPage({ initialAdd = false }: { initialAdd?: boolean }) {
  const [rows, setRows] = useState<Anniversary[]>([]);
  const [today, setToday] = useState(dateKey());
  const [activeId, setActiveId] = useState<number | undefined>(undefined);
  const [flipped, setFlipped] = useState(false);
  const [editor, setEditor] = useState<Anniversary | null>(() => (initialAdd ? newAnniversary(dateKey()) : null));
  const [photoTarget, setPhotoTarget] = useState<Anniversary | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [deleting, setDeleting] = useState<Anniversary | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const mutationPending = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [saveStatus, setSaveStatus] = useState('');

  const swipeRef = useRef<{
    id: number;
    startX: number;
    startY: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const sorted = rows
    .map(row => ({ row, status: timing(row, today) }))
    .sort((a, b) => {
      const group = listOrder[a.status.kind] - listOrder[b.status.kind];
      const age =
        a.status.kind === 'cumulative'
          ? b.row.date.localeCompare(a.row.date)
          : a.status.kind === 'past'
            ? b.status.days - a.status.days
            : a.status.days - b.status.days;
      return group || age || a.row.createdAt - b.row.createdAt;
    });

  const activeIndex = (() => {
    if (sorted.length === 0) return 0;
    if (activeId !== undefined) {
      const idx = sorted.findIndex(item => item.row.id === activeId);
      if (idx >= 0) return idx;
    }
    return 0;
  })();

  const selectIndex = useCallback(
    (nextIndex: number) => {
      if (sorted.length === 0) return;
      const clamped = Math.max(0, Math.min(sorted.length - 1, nextIndex));
      const target = sorted[clamped];
      if (target) {
        setActiveId(target.row.id);
        setFlipped(false);
      }
    },
    [sorted],
  );

  // Flip back to front first on Android back or Escape when card is flipped and no modal is open
  const hasModalOpen = Boolean(editor || photoTarget || deleting);
  useAndroidBack('overlay', flipped && !hasModalOpen, () => setFlipped(false));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (hasModalOpen) return;
      if (event.key === 'Escape' && flipped) {
        event.preventDefault();
        event.stopPropagation();
        setFlipped(false);
        return;
      }
      if (!flipped && sorted.length > 1) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          selectIndex(activeIndex - 1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          selectIndex(activeIndex + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activeIndex, flipped, hasModalOpen, selectIndex, sorted.length]);

  useEffect(() => {
    let mounted = true;
    const read = () => {
      void anniversaryRepository
        .all()
        .then(data => {
          if (mounted) {
            setRows(data);
            setLoaded(true);
          }
        })
        .catch(() => {
          if (mounted) setError('暂时无法读取纪念日，请重试。');
        });
    };
    read();
    const update = () => setToday(dateKey());
    const timer = window.setInterval(update, 30000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    window.addEventListener(cloudChanged, read);
    return () => {
      mounted = false;
      clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener(cloudChanged, read);
    };
  }, []);

  async function refresh(committed?: '保存' | '删除') {
    setRefreshing(true);
    try {
      setRows(await anniversaryRepository.all());
      setLoaded(true);
      setError('');
    } catch {
      setError(committed ? `已${committed}，但刷新失败，请重试。` : '暂时无法读取纪念日，请重试。');
    } finally {
      setRefreshing(false);
    }
  }

  async function save(value: Anniversary) {
    if (mutationPending.current) return;
    mutationPending.current = true;
    setBusy(true);
    setError('');
    setSaveStatus('保存中…');
    try {
      const saved = await anniversaryRepository.save(value);
      setRows(current => [...current.filter(row => row.id !== saved.id), saved]);
      setActiveId(saved.id);
      setPageSession('anniversaryDraft', undefined);
      setEditor(null);
      setEditorDirty(false);
      setSaveStatus('已保存');
      await refresh('保存');
    } catch (reason) {
      setSaveStatus('');
      setError(
        reason instanceof Error && (reason.message.startsWith('这条纪念日') || reason.message.startsWith('请填写'))
          ? reason.message
          : '保存失败，请重试。',
      );
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  }

  async function savePhoto(value: Anniversary) {
    if (mutationPending.current) return;
    mutationPending.current = true;
    setBusy(true);
    setError('');
    try {
      const saved = await anniversaryRepository.save(value);
      setRows(current => current.map(row => (row.id === saved.id ? saved : row)));
      setPhotoTarget(null);
    } catch {
      setError('图片保存失败，请重试。');
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  }

  async function remove() {
    if (deleting?.id === undefined || mutationPending.current) return;
    mutationPending.current = true;
    setBusy(true);
    setError('');
    try {
      const deletedId = deleting.id;
      await anniversaryRepository.remove(deletedId);
      setRows(current => current.filter(row => row.id !== deletedId));
      setFlipped(false);
      setDeleting(null);
      if (activeId === deletedId) setActiveId(undefined);
      await refresh('删除');
    } catch {
      setError('删除失败，请重试。');
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  }

  function create() {
    setError('');
    setEditor(newAnniversary(today));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || flipped || sorted.length <= 1) return;
    // Keep horizontal swipe clear of screen edges to avoid Android edge-back gesture conflict
    if (event.clientX < SWIPE_EDGE_GUARD_PX || event.clientX > window.innerWidth - SWIPE_EDGE_GUARD_PX) return;
    swipeRef.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY };
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = swipeRef.current;
    if (!start || start.id !== event.pointerId) return;
    swipeRef.current = null;
    const dx = event.clientX - start.startX;
    const dy = event.clientY - start.startY;
    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.15) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 240);
      if (dx < 0 && activeIndex < sorted.length - 1) selectIndex(activeIndex + 1);
      else if (dx > 0 && activeIndex > 0) selectIndex(activeIndex - 1);
    }
  }

  const loadError = error && !hasModalOpen && (
    <div className="ann-feedback" role="alert">
      <span>{error}</span>
      <Button variant="soft" disabled={refreshing || busy} onClick={() => void refresh()}>
        {refreshing ? '读取中…' : '重试'}
      </Button>
    </div>
  );

  return (
    <section
      className="ann-arch-page"
      aria-label="纪念日拱门画廊"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => { swipeRef.current = null; }}
    >
      {saveStatus && !error && <p className="ann-visually-hidden" role="status">{saveStatus}</p>}

      {/* Viewport-anchored top-right add button: ONLY visible when rows exist */}
      {loaded && sorted.length > 0 && (
        <div className="ann-arch-topbar">
          <button
            type="button"
            className="ann-arch-add-fab"
            aria-label="新增纪念日"
            onClick={create}
          >
            <Plus size={19} strokeWidth={2.2} />
          </button>
        </div>
      )}

      {loadError}

      {/* Strict 9:16 locked rope gallery matching anniversary-arch.webp pixel-for-pixel */}
      <div className="ann-gallery-frame">
        {loaded && sorted.length === 0 ? (
          <div className="ann-polaroid-slot ann-polaroid-slot--center ann-polaroid-slot--empty">
            <span className="ann-clothespin" aria-hidden="true" />
            <button
              type="button"
              className="ann-polaroid-empty-card"
              onClick={create}
            >
              <span className="ann-polaroid-empty-photo">
                <Plus size={28} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <span className="ann-polaroid-empty-label">+ 添加纪念日</span>
            </button>
          </div>
        ) : (
          sorted.map(({ row, status }, index) => {
            const offset = index - activeIndex;
            const isCenter = offset === 0;
            const isFlipped = isCenter && flipped;
            const slotClass =
              offset === 0
                ? 'ann-polaroid-slot--center'
                : offset === -1
                  ? 'ann-polaroid-slot--left'
                  : offset === 1
                    ? 'ann-polaroid-slot--right'
                    : offset < -1
                      ? 'ann-polaroid-slot--far-left'
                      : 'ann-polaroid-slot--far-right';
            const displayDate = row.calendar === 'lunar' && status.kind !== 'cumulative' ? status.occurrence : row.date;
            const monthLabel = monthNames[Number(displayDate.slice(5, 7)) - 1] ?? '纪念';
            const dayNum = displayDate.slice(8);
            const tone = themeTone(eventType(row));
            const nextAnnual = row.yearly ? occurrenceTiming(row, today) : null;
            const milestone = status.kind === 'cumulative' ? nextMilestone(row, status.days) : null;
            const spanLabel = status.kind === 'today' ? '' : humanSpan(status.days);
            const backContext =
              status.kind === 'today'
                ? '就在今天'
                : status.kind === 'upcoming'
                  ? '还有'
                  : status.kind === 'cumulative'
                    ? '已相伴'
                    : '已过去';

            return (
              <article
                key={row.id ?? index}
                data-testid="anniversary-card"
                className={`ann-polaroid-slot ${slotClass}${isFlipped ? ' is-flipped' : ''}`}
                aria-hidden={Math.abs(offset) > 1 ? true : undefined}
                onClick={() => {
                  if (suppressClickRef.current) return;
                  if (!isCenter) {
                    selectIndex(index);
                    return;
                  }
                  setFlipped(value => !value);
                }}
              >
                <span className="ann-clothespin" aria-hidden="true" />
                <div className="ann-polaroid-sway">
                  <div className={`ann-polaroid-card${isFlipped ? ' is-flipped' : ''}`}>
                    {/* Front Face */}
                    <div className="ann-polaroid-face ann-polaroid-front">
                      <div className={`ann-polaroid-photo ann-polaroid-photo--${tone}`}>
                        {row.backgroundImage ? (
                          <img
                            src={row.backgroundImage}
                            alt={row.name}
                            draggable={false}
                            style={{ objectPosition: `${row.backgroundX ?? 50}% ${row.backgroundY ?? 50}%` }}
                          />
                        ) : (
                          <div className="ann-polaroid-stamp" aria-hidden="true">
                            <strong className="ann-polaroid-stamp-date">
                              <span>{monthLabel}</span>
                              <b>{dayNum}</b>
                            </strong>
                          </div>
                        )}
                      </div>

                      <div className="ann-polaroid-caption">
                        <div className="ann-polaroid-caption-main">
                          <h2 className="ann-polaroid-name">{row.name}</h2>
                          <div className="ann-polaroid-sub">
                            <time dateTime={status.occurrence}>{status.occurrence.replace(/-/g, '.')}</time>
                            {row.calendar === 'lunar' && (
                              <span className="ann-polaroid-lunar">{compactLunar(row)}</span>
                            )}
                          </div>
                        </div>
                        <div className="ann-polaroid-days" aria-label={status.label}>
                          {status.kind === 'today' ? (
                            <strong className="ann-polaroid-today">今天</strong>
                          ) : (
                            <>
                              <strong>{Math.abs(status.days)}</strong>
                              <small>{status.kind === 'upcoming' ? '天后' : status.kind === 'past' ? '天前' : '天'}</small>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Back Face (Warm Stationery Keepsake) */}
                    <div
                      className="ann-polaroid-face ann-polaroid-back"
                      aria-label={`纪念日详情：${row.name}`}
                    >
                      <header className="ann-back-header">
                        <h3>{row.name}</h3>
                        <button
                          type="button"
                          className="ann-back-flip-btn"
                          aria-label="翻回正面"
                          onClick={e => {
                            e.stopPropagation();
                            setFlipped(false);
                          }}
                        >
                          <RotateCcw size={14} strokeWidth={2} />
                        </button>
                      </header>

                      <div className="ann-back-hero">
                        <span className="ann-back-kicker">{backContext}</span>
                        <div className="ann-back-number">
                          {status.kind === 'today' ? (
                            <strong className="ann-back-today">今天</strong>
                          ) : (
                            <>
                              <strong>{Math.abs(status.days)}</strong>
                              <small>天</small>
                            </>
                          )}
                        </div>
                        {(spanLabel || (row.yearly && row.date <= today && status.years > 0)) && (
                          <p className="ann-back-span">
                            {row.yearly && row.date <= today && status.years > 0
                              ? `已满 ${status.years} 周年${spanLabel && status.kind === 'cumulative' ? ` · ${spanLabel}` : ''}`
                              : spanLabel}
                          </p>
                        )}
                      </div>

                      <div className="ann-back-story">
                        <p className="ann-back-line">
                          <span className="ann-back-line-label">
                            {resolvedTimingMode(row) === 'cumulative' ? '起始日' : '纪念日'}
                          </span>
                          <time dateTime={status.occurrence}>{formatCnDate(status.occurrence, true)}</time>
                        </p>
                        {row.calendar === 'lunar' && (
                          <p className="ann-back-line">
                            <span className="ann-back-line-label">农历</span>
                            <span>{compactLunar(row)}</span>
                          </p>
                        )}
                        {status.occurrence !== row.date && (
                          <p className="ann-back-line">
                            <span className="ann-back-line-label">始于</span>
                            <time dateTime={row.date}>{formatCnDate(row.date)}</time>
                          </p>
                        )}
                        {status.kind === 'cumulative' && nextAnnual && nextAnnual.days > 0 && (
                          <p className="ann-back-line ann-back-line--accent">
                            <span className="ann-back-line-label">下次周年</span>
                            <span>
                              {nextAnnual.occurrence.slice(5).replace('-', '月')}日 · 还有 {nextAnnual.days} 天
                            </span>
                          </p>
                        )}
                        {milestone && (
                          <p className="ann-back-line ann-back-line--accent">
                            <span className="ann-back-line-label">第 {milestone.day} 天</span>
                            <span>还有 {milestone.left} 天</span>
                          </p>
                        )}
                      </div>

                      {row.note && <p className="ann-back-note">{row.note}</p>}

                      <footer className="ann-back-actions" onClick={e => e.stopPropagation()}>
                        <button
                          type="button"
                          className="ann-back-action"
                          onClick={() => {
                            setError('');
                            setEditor({ ...row, timingMode: resolvedTimingMode(row) });
                          }}
                        >
                          <Pencil size={14} strokeWidth={1.9} />
                          <span>编辑</span>
                        </button>
                        <button
                          type="button"
                          className="ann-back-action"
                          onClick={() => {
                            setError('');
                            setPhotoTarget(row);
                          }}
                        >
                          <Camera size={14} strokeWidth={1.9} />
                          <span>照片</span>
                        </button>
                        <button
                          type="button"
                          className="ann-back-action ann-back-action--danger"
                          onClick={() => {
                            setError('');
                            setDeleting(row);
                          }}
                        >
                          <Trash2 size={14} strokeWidth={1.9} />
                          <span>删除</span>
                        </button>
                      </footer>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}

        {/* Pagination indicator positioned safely above cobblestones & away from bottom-right lily */}
        {loaded && sorted.length > 1 && (
          <div className="ann-gallery-dots" role="tablist" aria-label="切换纪念日">
            {sorted.length <= 8 ? (
              sorted.map(({ row }, index) => (
                <button
                  key={row.id ?? index}
                  type="button"
                  role="tab"
                  aria-selected={index === activeIndex}
                  aria-label={`第 ${index + 1} 张：${row.name}`}
                  className={`ann-gallery-dot${index === activeIndex ? ' is-active' : ''}`}
                  onClick={() => selectIndex(index)}
                />
              ))
            ) : (
              <span className="ann-gallery-counter">
                {activeIndex + 1} / {sorted.length}
              </span>
            )}
          </div>
        )}
      </div>

      {photoTarget && (
        <PhotoEditor
          value={photoTarget}
          busy={busy}
          error={error}
          onClose={() => setPhotoTarget(null)}
          onSave={savePhoto}
        />
      )}

      {editor && (
        <Modal
          title={editor.id === undefined ? '新增纪念日' : '编辑纪念日'}
          className="ann-modal ann-editor"
          dirty={editorDirty}
          canClose={() => !mutationPending.current}
          onClose={() => {
            setPageSession('anniversaryDraft', undefined);
            setEditor(null);
            setEditorDirty(false);
          }}
        >
          {error && <p role="alert" className="error-message">{error}</p>}
          <AnniversaryForm value={editor} onSave={save} busy={busy} onDirty={setEditorDirty} />
        </Modal>
      )}

      {deleting && (
        <Modal
          title="删除纪念日"
          layout="confirm"
          className="ann-modal"
          canClose={() => !mutationPending.current}
          onClose={() => setDeleting(null)}
        >
          <p>确定删除「{deleting.name}」吗？删除后无法恢复。</p>
          {error && <p role="alert" className="error-message">{error}</p>}
          <div className="confirm-actions">
            <Button variant="soft" data-autofocus disabled={busy} onClick={() => setDeleting(null)}>
              取消
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void remove()}>
              删除
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
