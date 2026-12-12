import { IslandContext } from '../../world/IslandContext';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, PenTool, Plus, X } from 'lucide-react';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { todoBaseline, type Todo } from '../../data/database';
import { getPageSession, setPageSession } from '../../app/pageSession';
import { notifyTodoCategoryReassigned, recordTodoUndo, registerTodoUndoExecutor, type UndoRecord } from '../../app/todoUndo';
import { UndoToast } from './UndoToast';
import { CalendarPicker } from './CalendarPicker';
import { formatDate, isDateKey, shiftDate, todayKey, weekday } from './dates';
import { TodoCard } from './TodoCard';
import { TodoForm } from './TodoForm';
import { useTodos } from './useTodos';
import { CategoryManager } from './CategoryManager';
import { DEFAULT_CATEGORY, defaultCategories } from '../../data/categories';
import { TodoWeek } from './TodoWeek';
import './todo.css';

export type TodoStore = Omit<ReturnType<typeof useTodos>, 'saveError'> & { saveError?: string };
export type InitialDialog = 'add' | 'edit' | 'delete' | 'undo' | undefined;

export default function TodoPage({
  initialDialog,
  initialAll = true,
}: {
  initialDialog?: InitialDialog;
  initialAll?: boolean;
}) {
  const store = useTodos();
  return <TodoView store={store} initialDialog={initialDialog} initialAll={initialAll}/>;
}

export function TodoView({
  store,
  initialDialog,
  initialAll = true,
}: {
  store: TodoStore;
  initialDialog?: InitialDialog;
  initialAll?: boolean;
}) {
  const savedSession = getPageSession('todo');
  const [date, setDate] = useState(() => {
    const currentToday = todayKey();
    if (!savedSession?.date || !isDateKey(savedSession.date)) return currentToday;
    if (savedSession.followsToday && savedSession.savedToday !== currentToday) return currentToday;
    return savedSession.date;
  });
  const [view, setView] = useState<'date' | 'all'>(() =>
    savedSession?.view ?? (initialAll ? 'all' : 'date'),
  );
  const [dateBarOpen, setDateBarOpen] = useState(false);
  const [categoryId, setCategoryId] = useState(() => savedSession?.categoryId ?? 'all');
  const [dialog, setDialog] = useState<'add' | 'edit' | 'delete' | 'calendar' | 'categories' | null>(
    initialDialog && initialDialog !== 'undo' ? initialDialog : null,
  );
  const [editing, setEditing] = useState<Todo | null>(store.todos[0] ?? null);
  const [completedOpen, setCompletedOpen] = useState(() => savedSession?.completedOpen ?? false);
  const [allDoneCollapsed, setAllDoneCollapsed] = useState(false);
  const [previewUndos, setPreviewUndos] = useState<UndoRecord[]>(
    initialDialog === 'undo' && store.todos[0]?.id ? [{ token: 0, snapshot: {...store.todos[0],completed:false}, label: '已完成待办', kind:'toggle', expiresAt:Date.now()+5000 }] : [],
  );
  const [deleting, setDeleting] = useState(false);
  const confirmDelete = useRef<(() => Promise<boolean>) | null>(null);
  const storeRef = useRef(store);
  storeRef.current = store;

  const today = todayKey();
  const scopedTodos = useMemo(
    () => store.todos.filter(todo => categoryId === 'all' || (todo.categoryId ?? DEFAULT_CATEGORY) === categoryId),
    [store.todos, categoryId],
  );
  const dateTodos = useMemo(
    () => scopedTodos.filter(todo => !todo.unscheduled && todo.date === date),
    [scopedTodos, date],
  );
  const island = useContext(IslandContext);
  const updateJournal = island?.setDate;
  const swipe = useRef<number | null>(null);
  useEffect(() => {
    updateJournal?.(date);
  }, [date, updateJournal]);

  const todayPendingCount = useMemo(
    () => scopedTodos.filter(todo => !todo.completed && !todo.unscheduled && todo.date === today).length,
    [scopedTodos, today],
  );
  const allPendingCount = useMemo(
    () => scopedTodos.filter(todo => !todo.completed).length,
    [scopedTodos],
  );
  const pending = useMemo(
    () =>
      scopedTodos
        .filter(todo => !todo.completed && (view === 'all' || (!todo.unscheduled && todo.date === date)))
        .sort((a, b) => {
          if (!!a.unscheduled !== !!b.unscheduled) return a.unscheduled ? 1 : -1;
          return a.date.localeCompare(b.date) || a.createdAt - b.createdAt;
        }),
    [scopedTodos, date, view],
  );
  const pendingGroups = useMemo(() => {
    if (view !== 'all') return [];
    const overdue = pending.filter(t => !t.unscheduled && t.date < today);
    const dueToday = pending.filter(t => !t.unscheduled && t.date === today);
    const upcoming = pending.filter(t => !t.unscheduled && t.date > today);
    const unscheduled = pending.filter(t => t.unscheduled);
    return [
      { key: 'overdue', label: '已过期', tone: 'overdue' as const, items: overdue },
      { key: 'today', label: '今天', tone: 'normal' as const, items: dueToday },
      { key: 'upcoming', label: '即将到来', tone: 'normal' as const, items: upcoming },
      { key: 'unscheduled', label: '无日期', tone: 'normal' as const, items: unscheduled },
    ].filter(group => group.items.length > 0);
  }, [pending, today, view]);

  const completed = useMemo(
    () => (view === 'all' ? scopedTodos : dateTodos).filter(todo => todo.completed),
    [dateTodos, scopedTodos, view],
  );
  const allCompleted = pending.length === 0 && completed.length > 0;
  const isCompletedOpen = allCompleted ? !allDoneCollapsed : completedOpen;
  useEffect(() => {
    setAllDoneCollapsed(false);
  }, [allCompleted, date, view, categoryId]);

  const categoryCount = (id: string) =>
    store.todos.filter(
      todo =>
        !todo.completed &&
        (view === 'all' || (!todo.unscheduled && todo.date === date)) &&
        (id === 'all' || (todo.categoryId ?? DEFAULT_CATEGORY) === id),
    ).length;
  const totalForDate = dateTodos.length;
  const completedForDate = dateTodos.filter(todo => todo.completed).length;

  useEffect(() => {
    const currentToday = todayKey();
    setPageSession('todo', { date, savedToday: currentToday, followsToday: date === currentToday, view, categoryId, completedOpen });
  }, [date, view, categoryId, completedOpen]);
  useEffect(() => {
    if (initialDialog === 'undo') return;
    return registerTodoUndoExecutor({
      complete: (id, completed, baseline) => storeRef.current.complete(id, completed, baseline),
      remove: (id, baseline) => storeRef.current.remove(id, baseline),
      restore: (snapshot, onRestored) => storeRef.current.restore(snapshot, onRestored),
    });
  }, [initialDialog]);
  useEffect(() => { window.dispatchEvent(new CustomEvent('cozy-card-open',{detail:null})); },[date,view,dialog]);
  useEffect(()=>{window.dispatchEvent(new CustomEvent('cozy-card-open',{detail:null}));if(categoryId!=='all'&&!store.loading&&!store.categories.some(c=>c.id===categoryId))setCategoryId('all');},[categoryId,store.categories,store.loading]);

  async function toggle(todo: Todo) {
    if (todo.id === undefined) return false;
    const snapshot = todoBaseline(todo);
    const success = await store.complete(todo.id, !todo.completed, snapshot);
    if (success) {
      recordTodoUndo(snapshot, {...snapshot, completed: !todo.completed}, todo.completed ? '已恢复待办' : '已完成待办', 'toggle');
    }
    return success;
  }
  async function remove(todo: Todo) {
    if (todo.id === undefined) return false;
    const snapshot = todoBaseline(todo);
    const success = await store.remove(todo.id, snapshot);
    if (success) {
      recordTodoUndo(snapshot, null, '已删除待办', 'delete');
    }
    return success;
  }
  function reassignedCategories(changes: { before: Todo; after: Todo }[]) {
    notifyTodoCategoryReassigned(changes);
  }
  function openEdit(todo: Todo) { setEditing(todo); setDialog('edit'); }
  function openDelete(todo: Todo, confirm: () => Promise<boolean>) {
    confirmDelete.current = confirm;
    setEditing(todo);
    setDialog('delete');
  }
  function closeDelete() {
    confirmDelete.current = null;
    setDialog(null);
  }
  const selectDate = (value: string) => {
    if (!isDateKey(value)) return;
    setDate(value);
    setView('date');
    setDialog(null);
  };
  const showAll = () => {
    setView('all');
    setDateBarOpen(false);
  };
  const showToday = () => {
    setDate(today);
    setView('date');
  };

  const previous = shiftDate(date, -1);
  const next = shiftDate(date, 1);
  const categoryNames = new Map((store.categories.length ? store.categories : defaultCategories).map(category => [category.id, category.name]));
  const renderRow = (todo: Todo) => <TodoCard key={todo.id} todo={todo}
    category={categoryNames.get(todo.categoryId ?? DEFAULT_CATEGORY) ?? categoryNames.get(DEFAULT_CATEGORY) ?? '生活'}
    showDate={view === 'all'} onToggle={toggle} onEdit={openEdit} onDelete={remove} onRequestDelete={openDelete}/>;

  const emptyCopy = categoryId !== 'all'
    ? '该分类暂无待办'
    : view === 'all'
      ? '暂无未完成事项，点右下角随手记一条'
      : date === today
        ? '今日暂无待办'
        : '当日暂无待办';

  const isCustomDateFilter = view === 'date' && date !== today;

  return <>
    {island?.ready && <div className="journal-turn" role="group" aria-label="手账翻页"
      onPointerDown={event => {
        swipe.current = event.clientX;
        if (event.target === event.currentTarget) event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerCancel={() => { swipe.current = null; }}
      onPointerUp={event => {
        if (swipe.current === null) return;
        const dx = event.clientX - swipe.current;
        swipe.current = null;
        if (Math.abs(dx) > 32) selectDate(dx < 0 ? next : previous);
        else if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          selectDate(event.clientX < rect.left + rect.width/2 ? previous : next);
        }
      }}>
      <button type="button" aria-label="手账上一天" onClick={() => selectDate(previous)}><ChevronLeft /></button>
      <span>{formatDate(date)}</span>
      <button type="button" aria-label="手账下一天" onClick={() => selectDate(next)}><ChevronRight /></button>
    </div>}
    <section className="todo-page" aria-label="待办页面">
      <div className="task-area">
        <section className="date-section" aria-label="筛选与视图">
          {/* Compact Task-First Top Filter Bar */}
          <div className="todo-filter-bar">
            <div className="todo-views" role="group" aria-label="待办视图">
              <Button variant="soft" aria-pressed={view === 'all'} onClick={showAll}>
                全部 <small>{allPendingCount}</small>
              </Button>
              <Button variant="soft" aria-pressed={view === 'date' && date === today} onClick={showToday}>
                今天 <small>{todayPendingCount}</small>
              </Button>
            </div>

            <div className="todo-date-filter-group">
              <button
                type="button"
                className={`todo-date-trigger${isCustomDateFilter || dateBarOpen ? ' is-active' : ''}`}
                aria-expanded={dateBarOpen}
                aria-label={isCustomDateFilter ? `当前筛选日期：${formatDate(date)}` : '按日期筛选'}
                onClick={() => setDateBarOpen(open => !open)}
              >
                <CalendarDays size={14} aria-hidden="true" />
                <span>{isCustomDateFilter ? formatDate(date) : '按日期'}</span>
                <ChevronDown size={13} className={dateBarOpen ? 'is-open' : ''} aria-hidden="true" />
              </button>
              {isCustomDateFilter && (
                <button
                  type="button"
                  className="todo-date-clear"
                  aria-label="清除日期筛选"
                  onClick={showAll}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Optional Collapsible Date Filter Strip */}
          {dateBarOpen && (
            <div className="todo-week-card">
              <div className="todo-month">
                <strong className="todo-date-headline">
                  {Number(date.slice(0, 4))}年{Number(date.slice(5, 7))}月{Number(date.slice(8, 10))}日 · {weekday(date)}
                </strong>
                <div className="todo-month-nav">
                  {date !== today && (
                    <button type="button" className="todo-inline-today" aria-label="今天" onClick={() => selectDate(today)}>
                      回今天
                    </button>
                  )}
                  <button type="button" className="icon-button" aria-label="前一天" disabled={!isDateKey(previous)} onClick={() => selectDate(previous)}><ChevronLeft size={18}/></button>
                  <button type="button" className="icon-button" aria-label="后一天" disabled={!isDateKey(next)} onClick={() => selectDate(next)}><ChevronRight size={18}/></button>
                  <button type="button" className="icon-button" aria-label="选择日期" onClick={() => setDialog('calendar')}><CalendarDays size={18}/></button>
                </div>
              </div>
              <TodoWeek date={date} today={today} followsDate={view === 'date'} todos={scopedTodos} onSelect={selectDate}/>
            </div>
          )}

          {/* Category Strip */}
          <div className="category-row">
            <div className="category-tabs" role="group" aria-label="任务分类">
              {[{id:'all',name:'全部'}, ...store.categories].map(category =>
                <Button key={category.id} variant="soft" aria-label={`分类：${category.name}`}
                  aria-pressed={categoryId === category.id} onClick={() => setCategoryId(category.id)}>
                  {category.name}<small>{categoryCount(category.id)}</small>
                </Button>
              )}
            </div>
            <button type="button" className="icon-button" aria-label="添加或管理分类" onClick={() => setDialog('categories')}><Plus size={19}/></button>
          </div>
        </section>

        <section aria-label="待办列表">
          {store.error && <p className="error-message" role="alert">{store.error}</p>}
          {store.saveStatus && !store.error && <p className="todo-save-status" role="status">{store.saveStatus}</p>}
          {store.loading ? <p className="loading-message" role="status">正在读取待办…</p> : <>
            {view === 'date' ? (
              <>
                <div className="list-heading">
                  <h2>{date === today ? '今日待办' : formatDate(date)}</h2>
                  {totalForDate > 0 ? (
                    <div className="daily-progress-pill">
                      <span>{completedForDate}/{totalForDate}</span>
                      <progress aria-label={`完成 ${completedForDate} / ${totalForDate}`} value={completedForDate} max={totalForDate}/>
                    </div>
                  ) : <span>{pending.length}</span>}
                </div>
                {pending.length > 0 ? (
                  <div className="task-list">{pending.map(renderRow)}</div>
                ) : completed.length === 0 ? (
                  <div className="todo-empty-card">
                    <p className="todo-empty">{emptyCopy}</p>
                    <div className="todo-empty-actions">
                      {categoryId !== 'all' && <Button variant="soft" onClick={() => setCategoryId('all')}>查看全部分类</Button>}
                      <Button variant="soft" onClick={showAll}>查看全部未完成</Button>
                    </div>
                  </div>
                ) : null}
              </>
            ) : pending.length > 0 ? (
              <div className="task-groups">
                {pendingGroups.map(group => (
                  <div key={group.key} className="task-group">
                    <div className={`task-group-head${group.tone === 'overdue' ? ' is-overdue' : ''}`}>
                      <h2>{pendingGroups.length === 1 && group.key !== 'overdue' ? '待办事项' : group.label}</h2>
                      <span>{group.items.length}</span>
                    </div>
                    <div className="task-list">{group.items.map(renderRow)}</div>
                  </div>
                ))}
              </div>
            ) : completed.length === 0 ? (
              <div className="todo-empty-card">
                <p className="todo-empty">{emptyCopy}</p>
                {categoryId !== 'all' && <Button variant="soft" onClick={() => setCategoryId('all')}>查看全部</Button>}
              </div>
            ) : null}

            {completed.length > 0 && (
              <div className={`completed-section${allCompleted ? ' completed-section--primary' : ''}`}>
                <button
                  type="button"
                  className="completed-heading"
                  aria-expanded={isCompletedOpen}
                  onClick={() => {
                    if (allCompleted) setAllDoneCollapsed(v => !v);
                    else setCompletedOpen(v => !v);
                  }}
                >
                  <span>已完成</span>
                  <ChevronDown size={16} className={isCompletedOpen ? '' : 'is-collapsed'}/>
                  <span>{completed.length}</span>
                </button>
                {isCompletedOpen && <div className="task-list task-list--done">{completed.map(renderRow)}</div>}
              </div>
            )}
          </>}
        </section>
      </div>
      <button
        type="button"
        className="todo-fab-pen"
        aria-label="新增待办"
        onClick={() => { setEditing(null); setDialog('add'); }}
      >
        <PenTool size={20} strokeWidth={1.85} aria-hidden="true"/>
      </button>
      {initialDialog === 'undo' && <div className="undo-stack" aria-label="操作撤销" data-count={previewUndos.length}>{previewUndos.map(record=><UndoToast key={record.token} label={record.label} task={record.snapshot.text} expiresAt={record.expiresAt} onUndo={()=>setPreviewUndos([])} onExpire={()=>setPreviewUndos([])}/>)}</div>}
    </section>
    {(dialog === 'add' || dialog === 'edit') && (
      <TodoForm
        todo={dialog === 'edit' ? editing : null}
        date={view === 'date' ? date : today}
        defaultUnscheduled={view === 'all'}
        categories={store.categories}
        defaultCategoryId={categoryId === 'all' ? DEFAULT_CATEGORY : categoryId}
        onSave={store.save}
        saveError={store.saveError}
        onClose={() => setDialog(null)}
      />
    )}
    {dialog==='categories'&&<CategoryManager categories={store.categories} onSave={store.saveCategory} onRemove={id => store.removeCategory(id, reassignedCategories)} onClose={()=>setDialog(null)}/>}
    {dialog === 'calendar' && <CalendarPicker value={date} onSelect={selectDate} onClose={() => setDialog(null)}/>}
    {dialog === 'delete' && editing && <Modal title="删除待办" layout="confirm" canClose={() => !deleting} onClose={closeDelete}>
      <p className="todo-delete-preview">删除「{editing.text}」？删除后可撤销。</p>
      {store.error && <p className="error-message" role="alert">{store.error}</p>}
      <div className="confirm-actions"><Button variant="soft" disabled={deleting} data-autofocus onClick={closeDelete}>取消</Button><Button variant="danger" disabled={deleting} onClick={async () => {
        setDeleting(true);
        const success = await (confirmDelete.current?.() ?? remove(editing));
        setDeleting(false);
        if (success) closeDelete();
      }}>删除</Button></div>
    </Modal>}
  </>;
}
