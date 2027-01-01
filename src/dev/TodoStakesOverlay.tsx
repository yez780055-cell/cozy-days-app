import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useAndroidBack } from '../native/back';
import { DEFAULT_CATEGORY, defaultCategories } from '../data/categories';
import type { Todo } from '../data/database';
import { useTodos } from '../features/todo/useTodos';
import { shiftDate, todayKey } from '../features/todo/dates';
import { recordTodoUndo } from '../app/todoUndo';
import './todo-stakes.css';

const PAGE_SIZE = 6;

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
  open(state: StakesState, onSelect: (id: number) => void, onReady?: () => void): void;
  update(state: StakesState): void;
  close(done?: () => void): void;
  stop(): void;
}

type TrayMode = null | 'editor' | 'filter';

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
  const [pageIdx, setPageIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [tray, setTray] = useState<TrayMode>(null);
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftDateMode, setDraftDateMode] = useState<'today' | 'tomorrow' | 'unscheduled' | 'custom'>('today');
  const [draftCustomDate, setDraftCustomDate] = useState(today);
  const [draftCategory, setDraftCategory] = useState(DEFAULT_CATEGORY);
  const [newCatName, setNewCatName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [closing, setClosing] = useState(false);

  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const openedRef = useRef(false);
  const selectedIdRef = useRef<number | null>(null);
  selectedIdRef.current = selectedId;

  const categories = store.categories.length ? store.categories : defaultCategories;
  const catNameMap = useMemo(
    () => new Map(categories.map(c => [c.id, c.name])),
    [categories],
  );

  const filtered = useMemo(() => {
    const list = store.todos.filter(item => {
      if (scope === 'today' && (item.unscheduled || item.date !== today)) return false;
      if (categoryId !== 'all' && (item.categoryId ?? DEFAULT_CATEGORY) !== categoryId) return false;
      return true;
    });
    // Incomplete first, then newest.
    return [...list].sort((a, b) => Number(a.completed) - Number(b.completed) || b.createdAt - a.createdAt);
  }, [store.todos, scope, today, categoryId]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(pageIdx, totalPages - 1);
  const pageItems = useMemo(
    () => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filtered, safePage],
  );

  useEffect(() => {
    if (safePage !== pageIdx) setPageIdx(safePage);
  }, [safePage, pageIdx]);

  // Keep a valid selection whenever the visible slice changes.
  useEffect(() => {
    if (!pageItems.length) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (selectedId === null || !pageItems.some(t => t.id === selectedId)) {
      setSelectedId(pageItems[0].id ?? null);
      setConfirmDelete(false);
    }
  }, [pageItems, selectedId]);

  const selectedTodo = useMemo(
    () => pageItems.find(t => t.id === selectedId) ?? pageItems[0] ?? null,
    [pageItems, selectedId],
  );

  const toggleTodo = useCallback(async (todo: Todo) => {
    if (todo.id === undefined) return;
    const snapshot = structuredClone(todo);
    const ok = await store.complete(todo.id, !todo.completed, snapshot);
    if (ok) {
      recordTodoUndo(
        snapshot,
        { ...snapshot, completed: !todo.completed },
        todo.completed ? '已恢复待办' : '已完成待办',
        'toggle',
      );
    }
  }, [store]);

  const toggleTodoRef = useRef(toggleTodo);
  toggleTodoRef.current = toggleTodo;

  const todosByIdRef = useRef<Map<number, Todo>>(new Map());
  todosByIdRef.current = new Map(
    pageItems.filter(t => t.id !== undefined).map(t => [t.id!, t]),
  );

  const handleSelectFromScene = useCallback((id: number) => {
    setConfirmDelete(false);
    if (selectedIdRef.current === id) {
      const target = todosByIdRef.current.get(id);
      if (target) void toggleTodoRef.current(target);
      return;
    }
    setSelectedId(id);
  }, []);

  const stakesState: StakesState = useMemo(
    () => ({
      batchKey: `${scope}|${categoryId}|${safePage}`,
      items: pageItems
        .filter(t => t.id !== undefined)
        .map(t => ({
          id: t.id!,
          text: t.text,
          completed: t.completed,
          selected: t.id === selectedTodo?.id,
          categoryId: t.categoryId ?? DEFAULT_CATEGORY,
        })),
    }),
    [scope, categoryId, safePage, pageItems, selectedTodo?.id],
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
    if (tray) {
      setTray(null);
      setEditingTodo(null);
      return;
    }
    if (confirmDelete) {
      setConfirmDelete(false);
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
  }, [confirmDelete, onBackHome, stakes, tray]);

  useEffect(() => {
    registerBackHandler?.(handleBack);
    return () => registerBackHandler?.(null);
  }, [handleBack, registerBackHandler]);

  useAndroidBack('page', true, handleBack);

  function openNewEditor() {
    setEditingTodo(null);
    setDraftText('');
    setDraftDateMode(scope === 'today' ? 'today' : 'today');
    setDraftCustomDate(today);
    setDraftCategory(categoryId === 'all' ? DEFAULT_CATEGORY : categoryId);
    setConfirmDelete(false);
    setTray('editor');
  }

  function openEditEditor(todo: Todo) {
    setEditingTodo(todo);
    setDraftText(todo.text);
    if (todo.unscheduled) setDraftDateMode('unscheduled');
    else if (todo.date === today) setDraftDateMode('today');
    else if (todo.date === shiftDate(today, 1)) setDraftDateMode('tomorrow');
    else {
      setDraftDateMode('custom');
      setDraftCustomDate(todo.date);
    }
    setDraftCategory(todo.categoryId ?? DEFAULT_CATEGORY);
    setConfirmDelete(false);
    setTray('editor');
  }

  async function handleSaveForm(e: FormEvent) {
    e.preventDefault();
    const text = draftText.trim();
    if (!text) return;
    const unscheduled = draftDateMode === 'unscheduled';
    const date =
      draftDateMode === 'today'
        ? today
        : draftDateMode === 'tomorrow'
          ? shiftDate(today, 1)
          : draftDateMode === 'custom'
            ? draftCustomDate
            : today;
    const ok = await store.save(
      text,
      date,
      editingTodo?.id,
      editingTodo?.decoration,
      editingTodo?.favorite,
      draftCategory,
      editingTodo?.time,
      editingTodo ?? undefined,
      unscheduled,
    );
    if (ok) {
      setTray(null);
      setEditingTodo(null);
      setDraftText('');
      if (scope === 'today' && (unscheduled || date !== today)) {
        setScope('all');
      }
      setPageIdx(0);
    }
  }

  async function handleConfirmDelete() {
    if (!selectedTodo || selectedTodo.id === undefined) return;
    const snapshot = structuredClone(selectedTodo);
    const ok = await store.remove(selectedTodo.id, snapshot);
    if (ok) {
      recordTodoUndo(snapshot, null, '已删除待办', 'delete');
      setConfirmDelete(false);
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    const name = newCatName.trim();
    if (!name) return;
    const ok = await store.saveCategory(name);
    if (ok) setNewCatName('');
  }

  const todayDone = useMemo(
    () => store.todos.filter(t => !t.unscheduled && t.date === today && t.completed).length,
    [store.todos, today],
  );
  const todayTotal = useMemo(
    () => store.todos.filter(t => !t.unscheduled && t.date === today).length,
    [store.todos, today],
  );

  return (
    <section
      className={`stakes-overlay${closing ? ' stakes-overlay--closing' : ''}`}
      aria-label="石径待办"
    >
      <header className="stakes-topbar">
        <button type="button" className="stakes-pill" aria-label="返回小岛" onClick={handleBack} disabled={closing}>
          ‹ 小岛
        </button>

        <div className="stakes-seg" role="group" aria-label="待办视图">
          <button
            type="button"
            aria-pressed={scope === 'today'}
            onClick={() => { setScope('today'); setPageIdx(0); }}
          >
            今天 {todayDone}/{todayTotal}
          </button>
          <button
            type="button"
            aria-pressed={scope === 'all'}
            onClick={() => { setScope('all'); setPageIdx(0); }}
          >
            全部 {store.todos.length}
          </button>
        </div>

        <button
          type="button"
          className="stakes-icon-btn"
          aria-label="分类筛选"
          aria-expanded={tray === 'filter'}
          onClick={() => setTray(cur => (cur === 'filter' ? null : 'filter'))}
        >
          <SlidersHorizontal size={18} />
        </button>
      </header>

      {categoryId !== 'all' && (
        <button
          type="button"
          className="stakes-filter-tag"
          onClick={() => { setCategoryId('all'); setPageIdx(0); }}
        >
          分类：{catNameMap.get(categoryId) ?? '其他'} ×
        </button>
      )}

      {(store.error || store.saveError) && (
        <div className="stakes-error" role="alert">
          {store.saveError || store.error}
        </div>
      )}

      <div className="stakes-bottom">
        {totalPages > 1 && !tray && (
          <div className="stakes-pager" role="group" aria-label="石径翻页">
            <button
              type="button"
              aria-label="上一页木签"
              disabled={safePage === 0}
              onClick={() => setPageIdx(p => Math.max(0, p - 1))}
            >
              <ChevronLeft size={15} />
            </button>
            <span>第 {safePage + 1} / {totalPages} 组</span>
            <button
              type="button"
              aria-label="下一页木签"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPageIdx(p => Math.min(totalPages - 1, p + 1))}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        )}

        {tray === 'editor' && (
          <form className="stakes-tray" onSubmit={e => void handleSaveForm(e)} aria-label={editingTodo ? '编辑待办' : '新建待办'}>
            <div className="stakes-tray-head">
              <strong>{editingTodo ? '修改木签' : '种下一条新待办'}</strong>
              <button type="button" className="stakes-close-btn" aria-label="关闭编辑" onClick={() => setTray(null)}>
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              className="stakes-input"
              placeholder="写下今天想做的小事…"
              aria-label="待办内容"
              autoFocus
              value={draftText}
              onChange={e => setDraftText(e.target.value)}
            />
            <div className="stakes-chip-row" role="group" aria-label="日期安排">
              {(
                [
                  ['today', '今天'],
                  ['tomorrow', '明天'],
                  ['unscheduled', '未安排'],
                  ['custom', '选日期'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className="stakes-chip"
                  aria-pressed={draftDateMode === mode}
                  onClick={() => setDraftDateMode(mode)}
                >
                  {label}
                </button>
              ))}
              {draftDateMode === 'custom' && (
                <input
                  type="date"
                  className="stakes-chip"
                  value={draftCustomDate}
                  onChange={e => setDraftCustomDate(e.target.value)}
                />
              )}
            </div>
            <div className="stakes-chip-row" role="group" aria-label="选择分类">
              {categories.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  className="stakes-chip"
                  aria-pressed={draftCategory === cat.id}
                  onClick={() => setDraftCategory(cat.id)}
                >
                  {cat.name}
                </button>
              ))}
            </div>
            <button type="submit" className="stakes-btn-primary" disabled={!draftText.trim()}>
              {editingTodo ? '保存修改' : '插到石径旁'}
            </button>
          </form>
        )}

        {tray === 'filter' && (
          <div className="stakes-tray" role="region" aria-label="分类筛选与管理">
            <div className="stakes-tray-head">
              <strong>按分类看木签</strong>
              <button type="button" className="stakes-close-btn" aria-label="关闭分类筛选" onClick={() => setTray(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="stakes-chip-row" role="group" aria-label="分类筛选">
              <button
                type="button"
                className="stakes-chip"
                aria-pressed={categoryId === 'all'}
                onClick={() => { setCategoryId('all'); setPageIdx(0); setTray(null); }}
              >
                全部分类
              </button>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  className="stakes-chip"
                  aria-pressed={categoryId === cat.id}
                  onClick={() => { setCategoryId(cat.id); setPageIdx(0); setTray(null); }}
                >
                  {cat.name}
                </button>
              ))}
            </div>
            <form className="stakes-inline-add" onSubmit={e => void handleAddCategory(e)}>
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

        <div className="stakes-dock">
          {selectedTodo ? (
            <>
              <div className="stakes-dock-head">
                <span className={`stakes-dock-title${selectedTodo.completed ? ' stakes-dock-title--done' : ''}`}>
                  {selectedTodo.text}
                </span>
                <span className="stakes-dock-meta">
                  {shortTodoDate(selectedTodo, today)} · {catNameMap.get(selectedTodo.categoryId ?? DEFAULT_CATEGORY) ?? '生活'}
                </span>
              </div>

              {confirmDelete ? (
                <div className="stakes-confirm-strip">
                  <span>拔掉这根待办木签？</span>
                  <div className="stakes-dock-actions">
                    <button type="button" className="stakes-chip" onClick={() => setConfirmDelete(false)}>保留</button>
                    <button type="button" className="stakes-chip" style={{ color: '#a63d3d' }} onClick={() => void handleConfirmDelete()}>
                      确认删除
                    </button>
                  </div>
                </div>
              ) : (
                <div className="stakes-dock-actions">
                  <button
                    type="button"
                    className={`stakes-btn-primary${selectedTodo.completed ? ' stakes-btn-primary--muted' : ''}`}
                    onClick={() => void toggleTodo(selectedTodo)}
                  >
                    {selectedTodo.completed ? <RotateCcw size={16} /> : <Check size={16} />}
                    {selectedTodo.completed ? '恢复未完成' : '完成待办'}
                  </button>
                  <button
                    type="button"
                    className="stakes-btn-icon"
                    aria-label="编辑当前待办"
                    onClick={() => openEditEditor(selectedTodo)}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="stakes-btn-icon stakes-btn-icon--danger"
                    aria-label="删除当前待办"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={16} />
                  </button>
                  <button
                    type="button"
                    className="stakes-btn-add"
                    aria-label="新建待办"
                    onClick={openNewEditor}
                  >
                    <Plus size={19} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="stakes-dock-actions">
              <span className="stakes-dock-meta" style={{ flex: 1 }}>
                {store.loading ? '正在整理石径…' : scope === 'today' ? '今天石径空空的，种下一条小事吧' : '还没有待办记录'}
              </span>
              <button type="button" className="stakes-btn-primary" style={{ flex: 'none', padding: '0 18px' }} onClick={openNewEditor}>
                <Plus size={16} /> 新建待办
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
