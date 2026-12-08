import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CalendarDays, Clock, Star, Tag } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { todoBaseline, type Todo } from '../../data/database';
import { createSeed, decorationIdentity, resolveDecoration, reviseDecoration, type TaskDecoration } from './decorations';
import { canonicalTime, DEFAULT_CATEGORY, defaultCategories, type Category } from '../../data/categories';
import { formatDate, isDateKey } from './dates';
import { CalendarPanel } from './CalendarPicker';
import { getPageSession, setPageSession } from '../../app/pageSession';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const WHEEL_ITEM_HEIGHT = 40;

const TIME_PRESETS = [
  { label: '上午 09:00', value: '09:00' },
  { label: '下午 14:00', value: '14:00' },
  { label: '晚上 20:00', value: '20:00' },
] as const;

function TimeWheelColumn({
  values,
  selected,
  ariaLabel,
  onSelect,
}: {
  values: string[];
  selected: string;
  ariaLabel: string;
  onSelect: (value: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef(false);
  const targetTopRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const idx = values.indexOf(selected);
    if (idx < 0) return;
    const targetTop = idx * WHEEL_ITEM_HEIGHT;
    if (Math.abs(el.scrollTop - targetTop) > 2) {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = null;
      }
      syncingRef.current = true;
      targetTopRef.current = targetTop;
      el.scrollTo({ top: targetTop, behavior: 'auto' });
      window.requestAnimationFrame(() => {
        syncingRef.current = false;
        if (targetTopRef.current === targetTop && Math.abs(el.scrollTop - targetTop) <= 2) {
          targetTopRef.current = null;
        }
      });
    }
  }, [selected, values]);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
      if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  function handleScroll() {
    if (syncingRef.current) return;
    const el = listRef.current;
    if (!el) return;
    if (targetTopRef.current !== null) {
      if (Math.abs(el.scrollTop - targetTopRef.current) <= 2) {
        targetTopRef.current = null;
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
      }
      return;
    }
    const idx = Math.max(0, Math.min(values.length - 1, Math.round(el.scrollTop / WHEEL_ITEM_HEIGHT)));
    const next = values[idx];
    if (next && next !== selected) {
      onSelect(next);
    }
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      if (targetTopRef.current !== null) return;
      const snappedIdx = Math.max(0, Math.min(values.length - 1, Math.round(el.scrollTop / WHEEL_ITEM_HEIGHT)));
      const snappedVal = values[snappedIdx];
      if (snappedVal && snappedVal !== selected) onSelect(snappedVal);
    }, 80);
  }

  function handlePick(val: string, idx: number) {
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
    const targetTop = idx * WHEEL_ITEM_HEIGHT;
    targetTopRef.current = targetTop;
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      targetTopRef.current = null;
      syncTimerRef.current = null;
    }, 450);
    onSelect(val);
    listRef.current?.scrollTo({ top: targetTop, behavior: 'smooth' });
  }

  return (
    <div
      ref={listRef}
      className="time-wheel-col"
      role="listbox"
      aria-label={ariaLabel}
      onScroll={handleScroll}
    >
      {values.map((val, idx) => {
        const active = val === selected;
        return (
          <button
            key={val}
            type="button"
            role="option"
            aria-selected={active}
            className={`time-wheel-item${active ? ' is-selected' : ''}`}
            onClick={() => handlePick(val, idx)}
          >
            {val}
          </button>
        );
      })}
    </div>
  );
}

export function TodoForm({
  todo,
  date,
  categories = defaultCategories,
  defaultCategoryId = DEFAULT_CATEGORY,
  onSave,
  onClose,
  saveError,
}: {
  todo: Todo | null;
  date: string;
  categories?: Category[];
  defaultCategoryId?: string;
  onSave: (
    text: string,
    date: string,
    id?: number,
    decoration?: TaskDecoration,
    favorite?: boolean,
    categoryId?: string,
    time?: string,
    baseline?: Todo,
  ) => Promise<boolean>;
  onClose: () => void;
  saveError?: string;
}) {
  const [baseline] = useState(() => (todo ? todoBaseline(todo) : undefined));
  const savedDraft = (() => {
    const candidate = getPageSession('todoDraft');
    return candidate && candidate.todoId === todo?.id ? candidate : undefined;
  })();
  const initialCategoryId = categories.some(c => c.id === (todo?.categoryId ?? defaultCategoryId))
    ? (todo?.categoryId ?? defaultCategoryId)
    : (categories.find(c => c.key === '生活') ?? categories[0])?.id ?? DEFAULT_CATEGORY;
  const [text, setText] = useState(savedDraft?.text ?? todo?.text ?? '');
  const [formDate, setFormDate] = useState(savedDraft?.formDate ?? todo?.date ?? date);
  const [categoryId, setCategoryId] = useState(() =>
    savedDraft && categories.some(c => c.id === savedDraft.categoryId) ? savedDraft.categoryId : initialCategoryId,
  );
  const [time, setTime] = useState(savedDraft ? savedDraft.time : canonicalTime(todo?.time));
  const [panel, setPanel] = useState<'date' | 'category' | 'time' | null>(null);
  const [hour, setHour] = useState(canonicalTime(todo?.time).slice(0, 2) || '09');
  const [minute, setMinute] = useState(canonicalTime(todo?.time).slice(3) || '00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [favorite, setFavorite] = useState(savedDraft ? savedDraft.favorite : todo?.favorite === true);
  const initial = useRef({
    text: todo?.text ?? '',
    formDate: todo?.date ?? date,
    categoryId: initialCategoryId,
    time: canonicalTime(todo?.time),
    favorite: todo?.favorite === true,
  });
  const dirty =
    text !== initial.current.text ||
    formDate !== initial.current.formDate ||
    categoryId !== initial.current.categoryId ||
    time !== initial.current.time ||
    favorite !== initial.current.favorite;

  useEffect(() => {
    if (dirty) setPageSession('todoDraft', { todoId: todo?.id, text, formDate, categoryId, time, favorite });
    else if (getPageSession('todoDraft')?.todoId === todo?.id) setPageSession('todoDraft', undefined);
  }, [dirty, todo?.id, text, formDate, categoryId, time, favorite]);

  const closeAndClear = () => {
    setPageSession('todoDraft', undefined);
    onClose();
  };

  const [decoration] = useState(() =>
    resolveDecoration(
      todo?.text ?? '',
      todo ? todo.decoration : { seed: createSeed() },
      todo ? decorationIdentity(todo) : undefined,
    ),
  );
  const previousPanel = useRef<typeof panel>(null);

  useEffect(() => {
    if (!panel && previousPanel.current) {
      document.querySelector<HTMLElement>('[aria-controls="form-' + previousPanel.current + '-panel"]')?.focus();
    }
    previousPanel.current = panel;
  }, [panel]);

  const togglePanel = (value: typeof panel) => {
    if (value === 'time') {
      const normalized = canonicalTime(time);
      if (normalized) {
        setHour(normalized.slice(0, 2));
        setMinute(normalized.slice(3));
      }
    }
    setPanel(current => (current === value ? null : value));
  };

  const applyWheelHour = (nextHour: string) => {
    setHour(nextHour);
    setTime(`${nextHour}:${minute}`);
  };

  const applyWheelMinute = (nextMinute: string) => {
    setMinute(nextMinute);
    setTime(`${hour}:${nextMinute}`);
  };

  const applyPresetTime = (preset: string) => {
    setHour(preset.slice(0, 2));
    setMinute(preset.slice(3));
    setTime(preset);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim() || !formDate || busy) return;
    setSaveFailed(false);
    setError('');
    if (!isDateKey(formDate)) {
      setError('请选择有效日期。');
      return;
    }
    if (time && !canonicalTime(time)) {
      setError('时间格式需为 HH:MM。');
      return;
    }
    setBusy(true);
    const saved = await onSave(
      text.trim(),
      formDate,
      todo?.id,
      reviseDecoration(text.trim(), decoration),
      favorite,
      categoryId,
      time,
      baseline,
    );
    setBusy(false);
    if (saved) closeAndClear();
    else setSaveFailed(true);
  };

  const categoryName = categories.find(c => c.id === categoryId)?.name ?? '生活';
  const dateLabel = isDateKey(formDate) ? formatDate(formDate) : formDate;

  return (
    <Modal
      title={todo ? '编辑待办' : '新建待办'}
      className="todo-editor todo-note-sheet"
      hideHeader
      onClose={closeAndClear}
      dirty={dirty}
      canClose={() => !busy}
      onAndroidBack={() => {
        if (!panel) return false;
        setPanel(null);
        return true;
      }}
    >
      {requestClose => (
        <form className="todo-note-form" onSubmit={submit}>
          <textarea
            id="todo-content"
            className="todo-note-input"
            aria-label="待办内容"
            data-autofocus
            rows={3}
            maxLength={1000}
            placeholder="写下待办..."
            value={text}
            onChange={event => setText(event.target.value)}
            required
          />

          {/* Single-row horizontal metadata capsule bar */}
          <div className="todo-meta-bar" role="group" aria-label="待办属性">
            <button
              type="button"
              className={`todo-meta-chip${panel === 'date' ? ' is-open' : ''}`}
              aria-label="选择归属日期"
              aria-expanded={panel === 'date'}
              aria-controls="form-date-panel"
              onClick={() => togglePanel('date')}
            >
              <CalendarDays size={14} aria-hidden="true" />
              <span>{dateLabel}</span>
            </button>

            <button
              type="button"
              className={`todo-meta-chip${panel === 'category' ? ' is-open' : ''}`}
              aria-label="所属分类"
              aria-expanded={panel === 'category'}
              aria-controls="form-category-panel"
              onClick={() => togglePanel('category')}
            >
              <Tag size={13.5} aria-hidden="true" />
              <span>{categoryName}</span>
            </button>

            <button
              type="button"
              className={`todo-meta-chip${panel === 'time' ? ' is-open' : ''}${time ? ' has-value' : ''}`}
              aria-label="选择时间"
              aria-expanded={panel === 'time'}
              aria-controls="form-time-panel"
              onClick={() => togglePanel('time')}
            >
              <Clock size={14} aria-hidden="true" />
              <span>{time || '时间'}</span>
            </button>

            <button
              type="button"
              className={`todo-meta-chip todo-meta-chip--icon favorite-star${favorite ? ' is-active' : ''}`}
              aria-label={favorite ? '已收藏' : '收藏'}
              aria-pressed={favorite}
              onClick={() => setFavorite(value => !value)}
            >
              <Star size={14.5} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          </div>

          {/* Frameless subpanels separated only by a subtle horizontal divider */}
          {panel === 'date' && (
            <div id="form-date-panel" className="todo-subpanel" role="group" aria-label="归属日期日历">
              <CalendarPanel
                key={formDate}
                value={isDateKey(formDate) ? formDate : date}
                onSelect={value => {
                  setFormDate(value);
                  setPanel(null);
                }}
              />
            </div>
          )}

          {panel === 'category' && (
            <div id="form-category-panel" className="todo-subpanel todo-cat-pills" role="group" aria-label="选择所属分类">
              {categories.map(category => (
                <button
                  type="button"
                  className="todo-cat-pill"
                  key={category.id}
                  aria-pressed={category.id === categoryId}
                  onClick={() => {
                    setCategoryId(category.id);
                    setPanel(null);
                  }}
                >
                  {category.name}
                </button>
              ))}
            </div>
          )}

          {panel === 'time' && (
            <div id="form-time-panel" className="todo-subpanel todo-time-subpanel" role="group" aria-label="选择计划时间">
              <div className="time-presets">
                {TIME_PRESETS.map(preset => (
                  <button
                    key={preset.value}
                    type="button"
                    className={`time-preset-pill${time === preset.value ? ' is-active' : ''}`}
                    onClick={() => applyPresetTime(preset.value)}
                  >
                    {preset.label}
                  </button>
                ))}
                {time && (
                  <button
                    type="button"
                    className="time-preset-pill time-preset-pill--clear"
                    onClick={() => setTime('')}
                  >
                    清除
                  </button>
                )}
              </div>

              <div className="time-wheel-stage">
                <div className="time-wheel-guide" aria-hidden="true" />
                <TimeWheelColumn values={HOURS} selected={hour} ariaLabel="时" onSelect={applyWheelHour} />
                <span className="time-wheel-colon" aria-hidden="true">:</span>
                <TimeWheelColumn values={MINUTES} selected={minute} ariaLabel="分" onSelect={applyWheelMinute} />
              </div>
            </div>
          )}

          {(saveFailed || error) && (
            <p className="error-message" role="alert">
              {saveFailed ? saveError || '保存失败，请重试。' : error}
            </p>
          )}

          <footer className="todo-note-footer">
            <button type="button" className="todo-note-cancel" disabled={busy} onClick={requestClose}>
              取消
            </button>
            <button
              type="submit"
              className="todo-note-save"
              disabled={!text.trim() || !formDate || busy}
            >
              {busy ? '保存中…' : '保存'}
            </button>
          </footer>
        </form>
      )}
    </Modal>
  );
}
