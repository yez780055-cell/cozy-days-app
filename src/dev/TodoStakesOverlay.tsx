import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, RotateCcw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useAndroidBack } from '../native/back';
import { DEFAULT_CATEGORY, defaultCategories } from '../data/categories';
import type { Todo } from '../data/database';
import { useTodos } from '../features/todo/useTodos';
import { shiftDate, todayKey } from '../features/todo/dates';
import { recordTodoUndo } from '../app/todoUndo';
import './todo-stakes.css';

export interface StakeItem {
  id: number;
  text: string;
  completed: boolean;
  selected: boolean;
  categoryId?: string;
}

export interface StakesState {
  batchKey: string;
  items: StakeItem[];
}

export interface StakesBridge {
  open(state: StakesState, onSelect: (id: number | null) => void, onReady?: () => void): void;
  update(state: StakesState): void;
  scrollBy?(delta: number): void;
  close(done?: () => void): void;
  stop(): void;
}

type BottomMode = 'quickadd' | 'selected' | 'edit' | 'filter';

function shortTodoDate(todo: Todo, today: string): string {
  if (todo.unscheduled) return '未安排';
  if (todo.date === today) return '今天';
  if (todo.date === shiftDate(today, 1)) return '明天';
  if (todo.date === shiftDate(today, -1)) return '昨天';
  return `${Number(todo.date.slice(5, 7))}月${Number(todo.date.slice(8))}日`;
}

export default function TodoStakesOverlay({
  stakes,
  onBackHome,
  registerBackHandler,
}: {
  stakes: StakesBridge;
  onBackHome: () => void;
  registerBackHandler?: (handler: (() => void) | null) => void;
}) {
  const store = useTodos();
  const [today] = useState(todayKey);
  const [scope, setScope] = useState<'today' | 'all'>('today');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mode, setMode] = useState<BottomMode>('quickadd');
  const [quickFocused, setQuickFocused] = useState(false);

  // Quick-add / edit form fields
  const [quickText, setQuickText] = useState('');
  const [quickDateMode, setQuickDateMode] = useState<'today' | 'tomorrow' | 'unscheduled'>('today');
  const [quickCat, setQuickCat] = useState(DEFAULT_CATEGORY);

  const [editText, setEditText] = useState('');
  const [editDateMode, setEditDateMode] = useState<'today' | 'tomorrow' | 'unscheduled' | 'custom'>('today');
  const [editCustomDate, setEditCustomDate] = useState(today);
  const [editCat, setEditCat] = useState(DEFAULT_CATEGORY);

  const [newCatName, setNewCatName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [closing, setClosing] = useState(false);

  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const openedRef = useRef(false);

  // Keep a stable display order during this view session so completing a slip
  // flips it in place instead of making it suddenly jump away.
  const orderRef = useRef<number[]>([]);
  const batchKey = `${scope}|${categoryId}`;
  const prevBatchRef = useRef(batchKey);
  if (prevBatchRef.current !== batchKey) {
    prevBatchRef.current = batchKey;
    orderRef.current = [];
  }

  const categories = store.categories.length ? store.categories : defaultCategories;
  const catNameMap = useMemo(
    () => new Map(categories.map(c => [c.id, c.name])),
    [categories],
  );

  const visibleTodos = useMemo(() => {
    const filtered = store.todos.filter(item => {
      if (item.id === undefined) return false;
      if (scope === 'today' && (item.unscheduled || item.date !== today)) return false;
      if (categoryId !== 'all' && (item.categoryId ?? DEFAULT_CATEGORY) !== categoryId) return false;
      return true;
    });

    if (orderRef.current.length === 0) {
      const initial = [...filtered].sort(
        (a, b) => Number(a.completed) - Number(b.completed) || b.createdAt - a.createdAt,
      );
      orderRef.current = initial.map(t => t.id!);
      return initial;
    }

    const byId = new Map(filtered.map(t => [t.id!, t]));
    const existing = orderRef.current.filter(id => byId.has(id));
    const existingSet = new Set(existing);
    const newlyAdded = filtered
      .filter(t => !existingSet.has(t.id!))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(t => t.id!);
    const nextOrder = [...newlyAdded, ...existing];
    orderRef.current = nextOrder;
    return nextOrder.map(id => byId.get(id)!);
  }, [store.todos, scope, today, categoryId]);

  const selectedTodo = useMemo(
    () => (selectedId !== null ? visibleTodos.find(t => t.id === selectedId) ?? null : null),
    [visibleTodos, selectedId],
  );

  // If the selected todo was deleted or filtered out, return cleanly to quickadd.
  useEffect(() => {
    if (selectedId !== null && !selectedTodo) {
      setSelectedId(null);
      setConfirmDelete(false);
      setMode(cur => (cur === 'selected' || cur === 'edit' ? 'quickadd' : cur));
    }
  }, [selectedId, selectedTodo]);

  // 1a: tapping a wooden slip pulls it out & switches bottom card to its actions;
  // tapping empty meadow puts it back cleanly.
  const handleSelectFromScene = useCallback((id: number | null) => {
    setConfirmDelete(false);
    if (id === null) {
      setSelectedId(null);
      setMode('quickadd');
      return;
    }
    setSelectedId(id);
    setMode('selected');
  }, []);

  const stakesState: StakesState = useMemo(
    () => ({
      batchKey,
      items: visibleTodos.map(t => ({
        id: t.id!,
        text: t.text,
        completed: t.completed,
        selected: t.id === selectedId,
        categoryId: t.categoryId ?? DEFAULT_CATEGORY,
      })),
    }),
    [batchKey, visibleTodos, selectedId],
  );
  const stakesStateRef = useRef(stakesState);
  stakesStateRef.current = stakesState;

  useEffect(() => {
    openedRef.current = true;
    stakes.open(stakesStateRef.current, handleSelectFromScene);
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (!closingRef.current) stakes.stop();
    };
  }, [stakes, handleSelectFromScene]);

  useEffect(() => {
    if (!openedRef.current || closingRef.current) return;
    stakes.update(stakesState);
  }, [stakes, stakesState]);

  const handleBack = useCallback(() => {
    if (mode === 'edit') {
      setMode('selected');
      return;
    }
    if (mode === 'filter') {
      setMode(selectedId !== null ? 'selected' : 'quickadd');
      return;
    }
    if (mode === 'selected') {
      setSelectedId(null);
      setConfirmDelete(false);
      setMode('quickadd');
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
      try { stakes.stop(); } finally { finish(); }
    }, 1200);
    try { stakes.close(finish); } catch { finish(); }
  }, [mode, onBackHome, selectedId, stakes]);

  useEffect(() => {
    registerBackHandler?.(handleBack);
    return () => registerBackHandler?.(null);
  }, [handleBack, registerBackHandler]);

  useAndroidBack('page', true, handleBack);

  async function handleQuickAdd(e: FormEvent) {
    e.preventDefault();
    const text = quickText.trim();
    if (!text) return;
    const unscheduled = quickDateMode === 'unscheduled';
    const date = quickDateMode === 'tomorrow' ? shiftDate(today, 1) : today;
    const targetCat = categoryId !== 'all' ? categoryId : quickCat;
    const ok = await store.save(text, date, undefined, undefined, false, targetCat, undefined, undefined, unscheduled);
    if (ok) {
      setQuickText('');
      setQuickFocused(false);
      // If user explicitly added a tomorrow/unscheduled task while in Today view, gently stay consistent.
      if (scope === 'today' && (unscheduled || date !== today)) {
        setScope('all');
      }
    }
  }

  async function handleToggleComplete() {
    if (!selectedTodo || selectedTodo.id === undefined) return;
    const snapshot = structuredClone(selectedTodo);
    const ok = await store.complete(selectedTodo.id, !selectedTodo.completed, snapshot);
    if (ok) {
      recordTodoUndo(
        snapshot,
        { ...snapshot, completed: !selectedTodo.completed },
        selectedTodo.completed ? '已恢复待办' : '已完成待办',
        'toggle',
      );
    }
  }

  function openEditMode() {
    if (!selectedTodo) return;
    setEditText(selectedTodo.text);
    if (selectedTodo.unscheduled) setEditDateMode('unscheduled');
    else if (selectedTodo.date === today) setEditDateMode('today');
    else if (selectedTodo.date === shiftDate(today, 1)) setEditDateMode('tomorrow');
    else {
      setEditDateMode('custom');
      setEditCustomDate(selectedTodo.date);
    }
    setEditCat(selectedTodo.categoryId ?? DEFAULT_CATEGORY);
    setConfirmDelete(false);
    setMode('edit');
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!selectedTodo || selectedTodo.id === undefined) return;
    const text = editText.trim();
    if (!text) return;
    const unscheduled = editDateMode === 'unscheduled';
    const date =
      editDateMode === 'today'
        ? today
        : editDateMode === 'tomorrow'
          ? shiftDate(today, 1)
          : editDateMode === 'custom'
            ? editCustomDate
            : today;
    const ok = await store.save(
      text,
      date,
      selectedTodo.id,
      selectedTodo.decoration,
      selectedTodo.favorite,
      editCat,
      selectedTodo.time,
      selectedTodo,
      unscheduled,
    );
    if (ok) setMode('selected');
  }

  async function handleConfirmDelete() {
    if (!selectedTodo || selectedTodo.id === undefined) return;
    const snapshot = structuredClone(selectedTodo);
    const ok = await store.remove(selectedTodo.id, snapshot);
    if (ok) {
      recordTodoUndo(snapshot, null, '已删除待办', 'delete');
      setSelectedId(null);
      setConfirmDelete(false);
      setMode('quickadd');
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    const name = newCatName.trim();
    if (!name) return;
    const ok = await store.saveCategory(name);
    if (ok) setNewCatName('');
  }

  return (
    <section
      className={`stakes-overlay${closing ? ' stakes-overlay--closing' : ''}`}
      aria-label="草地木签待办"
    >
      <header className="stakes-topbar">
        <button type="button" className="stakes-pill" aria-label="返回小岛" onClick={handleBack} disabled={closing}>
          ‹ 小岛
        </button>

        <div className="stakes-seg" role="group" aria-label="待办视图">
          <button
            type="button"
            aria-pressed={scope === 'today'}
            onClick={() => { setScope('today'); setSelectedId(null); setMode('quickadd'); }}
          >
            今天
          </button>
          <button
            type="button"
            aria-pressed={scope === 'all'}
            onClick={() => { setScope('all'); setSelectedId(null); setMode('quickadd'); }}
          >
            全部
          </button>
        </div>

        <button
          type="button"
          className="stakes-icon-btn"
          aria-label="分类筛选"
          aria-expanded={mode === 'filter'}
          onClick={() => setMode(cur => (cur === 'filter' ? (selectedId !== null ? 'selected' : 'quickadd') : 'filter'))}
        >
          <SlidersHorizontal size={18} />
          {categoryId !== 'all' && <span className="stakes-filter-dot" aria-hidden="true" />}
        </button>
      </header>

      {(store.error || store.saveError) && (
        <div className="stakes-error" role="alert">
          {store.saveError || store.error}
        </div>
      )}

      {/* Strictly single mutually exclusive bottom card */}
      {mode === 'quickadd' && (
        <form className="stakes-card" onSubmit={e => void handleQuickAdd(e)} aria-label="快速添加待办">
          {(quickFocused || quickText.length > 0) && (
            <div className="stakes-chip-row" role="group" aria-label="快捷日期与分类">
              {(
                [
                  ['today', '今天'],
                  ['tomorrow', '明天'],
                  ['unscheduled', '未安排'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  className="stakes-chip"
                  aria-pressed={quickDateMode === m}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => setQuickDateMode(m)}
                >
                  {label}
                </button>
              ))}
              {categories.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  className="stakes-chip"
                  aria-pressed={(categoryId !== 'all' ? categoryId : quickCat) === cat.id}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => setQuickCat(cat.id)}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
          <div className="stakes-quick-bar">
            <input
              type="text"
              className="stakes-input"
              placeholder={visibleTodos.length ? '写下待办，落一根新木签…' : '草地空空的，写下第一条待办…'}
              aria-label="写下待办"
              value={quickText}
              onFocus={() => setQuickFocused(true)}
              onBlur={() => { if (!quickText.trim()) setQuickFocused(false); }}
              onChange={e => setQuickText(e.target.value)}
            />
            <button type="submit" className="stakes-send-btn" aria-label="添加待办木签" disabled={!quickText.trim()}>
              <Plus size={19} />
            </button>
          </div>
        </form>
      )}

      {mode === 'selected' && selectedTodo && (
        <div className="stakes-card" role="region" aria-label="已抽出木签">
          <div className="stakes-card-head">
            <div className="stakes-title-wrap">
              <span className={`stakes-title${selectedTodo.completed ? ' stakes-title--done' : ''}`}>
                {selectedTodo.text}
              </span>
              <span className="stakes-meta">
                {shortTodoDate(selectedTodo, today)} · {catNameMap.get(selectedTodo.categoryId ?? DEFAULT_CATEGORY) ?? '生活'}
              </span>
            </div>
            <button
              type="button"
              className="stakes-close-btn"
              aria-label="放回木签"
              onClick={() => { setSelectedId(null); setConfirmDelete(false); setMode('quickadd'); }}
            >
              <X size={16} />
            </button>
          </div>

          {confirmDelete ? (
            <div className="stakes-confirm-strip">
              <span>收走这根待办木签？</span>
              <div className="stakes-actions">
                <button type="button" className="stakes-chip" onClick={() => setConfirmDelete(false)}>保留</button>
                <button type="button" className="stakes-chip" style={{ color: '#a63d3d' }} onClick={() => void handleConfirmDelete()}>
                  确认删除
                </button>
              </div>
            </div>
          ) : (
            <div className="stakes-actions">
              <button
                type="button"
                className={`stakes-btn-primary${selectedTodo.completed ? ' stakes-btn-primary--muted' : ''}`}
                onClick={() => void handleToggleComplete()}
              >
                {selectedTodo.completed ? <RotateCcw size={16} /> : <Check size={16} />}
                {selectedTodo.completed ? '翻回未完成' : '完成翻面'}
              </button>
              <button type="button" className="stakes-btn-icon" aria-label="编辑木签" onClick={openEditMode}>
                <Pencil size={16} />
              </button>
              <button
                type="button"
                className="stakes-btn-icon stakes-btn-icon--danger"
                aria-label="删除木签"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          )}
        </div>
      )}

      {mode === 'edit' && selectedTodo && (
        <form className="stakes-card" onSubmit={e => void handleSaveEdit(e)} aria-label="编辑木签">
          <div className="stakes-card-head">
            <strong style={{ fontSize: 14.5 }}>修改木签内容</strong>
            <button type="button" className="stakes-close-btn" aria-label="取消编辑" onClick={() => setMode('selected')}>
              <X size={16} />
            </button>
          </div>
          <input
            type="text"
            className="stakes-input"
            aria-label="待办内容"
            autoFocus
            value={editText}
            onChange={e => setEditText(e.target.value)}
          />
          <div className="stakes-chip-row" role="group" aria-label="日期安排">
            {(
              [
                ['today', '今天'],
                ['tomorrow', '明天'],
                ['unscheduled', '未安排'],
                ['custom', '选日期'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                className="stakes-chip"
                aria-pressed={editDateMode === m}
                onClick={() => setEditDateMode(m)}
              >
                {label}
              </button>
            ))}
            {editDateMode === 'custom' && (
              <input
                type="date"
                className="stakes-chip"
                value={editCustomDate}
                onChange={e => setEditCustomDate(e.target.value)}
              />
            )}
          </div>
          <div className="stakes-chip-row" role="group" aria-label="选择分类">
            {categories.map(cat => (
              <button
                key={cat.id}
                type="button"
                className="stakes-chip"
                aria-pressed={editCat === cat.id}
                onClick={() => setEditCat(cat.id)}
              >
                {cat.name}
              </button>
            ))}
          </div>
          <button type="submit" className="stakes-btn-primary" disabled={!editText.trim()}>
            保存修改
          </button>
        </form>
      )}

      {mode === 'filter' && (
        <div className="stakes-card" role="region" aria-label="按分类筛选木签">
          <div className="stakes-card-head">
            <strong style={{ fontSize: 14.5 }}>按分类看木签</strong>
            <button
              type="button"
              className="stakes-close-btn"
              aria-label="关闭筛选"
              onClick={() => setMode(selectedId !== null ? 'selected' : 'quickadd')}
            >
              <X size={16} />
            </button>
          </div>
          <div className="stakes-chip-row" role="group" aria-label="分类筛选">
            <button
              type="button"
              className="stakes-chip"
              aria-pressed={categoryId === 'all'}
              onClick={() => { setCategoryId('all'); setMode(selectedId !== null ? 'selected' : 'quickadd'); }}
            >
              全部分类
            </button>
            {categories.map(cat => (
              <button
                key={cat.id}
                type="button"
                className="stakes-chip"
                aria-pressed={categoryId === cat.id}
                onClick={() => { setCategoryId(cat.id); setSelectedId(null); setMode('quickadd'); }}
              >
                {cat.name}
              </button>
            ))}
          </div>
          <form className="stakes-quick-bar" onSubmit={e => void handleAddCategory(e)}>
            <input
              type="text"
              className="stakes-input"
              placeholder="新增分类名称…"
              aria-label="新增分类名称"
              value={newCatName}
              onChange={e => setNewCatName(e.target.value)}
            />
            <button type="submit" className="stakes-pill" disabled={!newCatName.trim()}>
              添加
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
