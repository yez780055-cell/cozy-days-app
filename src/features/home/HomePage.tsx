import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Check, ChevronRight, Plus, SlidersHorizontal, Star } from 'lucide-react';
import { Button } from '../../components/Button';
import { DEFAULT_CATEGORY, canonicalTime } from '../../data/categories';
import { anniversaryRepository, TodoConflictError, todoBaseline, todoRepository, type Todo } from '../../data/database';
import { cloudChanged } from '../../data/cloudTypes';
import { getPageSession, setPageSession } from '../../app/pageSession';
import { recordTodoUndo, todoUndoChangedEvent } from '../../app/todoUndo';
import { useWebUpdate } from '../../native/webUpdate';
import { getUpdateState, subscribeToUpdate } from '../../pwa';
import { useCloudAccount } from '../cloud/CloudAccount';
import { nextImportantDate, type Anniversary } from '../anniversary/model';
import { cycleStats, dateStatus, emptyData, type PeriodData } from '../period/model';
import { periodRepository } from '../period/repository';
import { todayKey, weekday } from '../todo/dates';
import { WorldStage } from '../../world/WorldStage';
import { buildWorldSummary } from '../../world/summary';
import './home.css';

type Destination = 'todo' | 'period' | 'anniversary';
export type HomeStartup = Promise<[Todo[], Anniversary[]]>;

const GREETINGS = ['早安，小饱', '午后好，小饱', '晚安，小饱', '今天好呀，小饱'] as const;

function defaultGreetingIndex(): number {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return 0;
  if (hour >= 11 && hour < 18) return 1;
  return 2;
}

export function HomePage({ onNavigate, onSettings, startup, onInitialReady }: {
  onNavigate: (page: Destination, add?: boolean, all?: boolean) => void;
  onSettings: () => void;
  startup?: HomeStartup;
  onInitialReady?: (ready: boolean) => void;
}) {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [anniversaries, setAnniversaries] = useState<Anniversary[]>([]);
  const [periodData, setPeriodData] = useState<PeriodData>(emptyData);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [today, setToday] = useState(todayKey);
  const [greetingIdx, setGreetingIdx] = useState(defaultGreetingIndex);
  const [greetingSwitched, setGreetingSwitched] = useState(false);
  const savedHome = getPageSession('home');
  const [quickAddOpen, setQuickAddOpen] = useState(() => savedHome?.quickAddOpen ?? false);
  const [quickAddText, setQuickAddText] = useState(() => savedHome?.quickAddText ?? '');
  const [quickAddError, setQuickAddError] = useState('');
  const [quickAddBusy, setQuickAddBusy] = useState(false);
  const [todoActionError, setTodoActionError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [busyTodoIds, setBusyTodoIds] = useState<number[]>([]);
  const quickInputRef = useRef<HTMLInputElement>(null);
  const quickAddInFlight = useRef(false);
  const reloadRef = useRef<(() => void) | null>(null);

  const cloudAccount = useCloudAccount();
  const webUpdate = useWebUpdate();
  const pwaState = useSyncExternalStore(subscribeToUpdate, getUpdateState);
  const hasPendingUpdate = import.meta.env.MODE === 'android'
    ? Boolean(webUpdate.release) || webUpdate.status === 'available'
    : pwaState === 'available' || pwaState === 'error';
  const hasSettingsAlert =
    hasPendingUpdate ||
    Boolean(cloudAccount?.authPaused) ||
    Boolean(cloudAccount?.status.conflicts.length) ||
    cloudAccount?.status.phase === 'error';

  const refreshAll = async (initial?: HomeStartup) => {
    const [[tasks, dates], period] = await Promise.all([
      initial ?? Promise.all([todoRepository.all(), anniversaryRepository.all()]),
      periodRepository.load().catch(() => emptyData()),
    ]);
    return { tasks, dates, period };
  };

  useEffect(() => {
    let alive = true;
    let sequence = 0;
    const read = (initial?: HomeStartup) => {
      const attempt = ++sequence;
      if (!initial) setRetrying(true);
      void refreshAll(initial).then(({ tasks, dates, period }) => {
        if (alive && attempt === sequence) {
          setTodos(tasks);
          setAnniversaries(dates);
          setPeriodData(period);
          setLoaded(true);
          setError(false);
          setTodoActionError('');
        }
      }).catch(() => {
        if (alive && attempt === sequence) setError(true);
      }).finally(() => {
        if (alive && attempt === sequence) setRetrying(false);
      });
    };
    reloadRef.current = () => read();
    read(startup);
    const refresh = () => setToday(todayKey());
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    const changed = () => read();
    window.addEventListener(cloudChanged, changed);
    window.addEventListener(todoUndoChangedEvent, changed);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(cloudChanged, changed);
      window.removeEventListener(todoUndoChangedEvent, changed);
    };
  }, [startup]);

  useEffect(() => {
    setPageSession('home', { quickAddOpen, quickAddText });
  }, [quickAddOpen, quickAddText]);

  useLayoutEffect(() => {
    if (!loaded || error || !onInitialReady) return;
    onInitialReady(true);
    return () => onInitialReady(false);
  }, [loaded, error, onInitialReady]);

  useEffect(() => {
    if (quickAddOpen) quickInputRef.current?.focus();
  }, [quickAddOpen]);

  async function handleQuickAdd(event: FormEvent) {
    event.preventDefault();
    const text = quickAddText.trim();
    if (!text || quickAddInFlight.current) return;
    quickAddInFlight.current = true;
    setQuickAddBusy(true);
    setQuickAddError('');
    setTodoActionError('');
    const draft: Todo = {
      text,
      date: today,
      completed: false,
      createdAt: Date.now(),
      favorite: false,
      categoryId: DEFAULT_CATEGORY,
    };
    let id: number;
    try {
      id = await todoRepository.add(draft);
    } catch {
      setQuickAddError('保存失败，请重试。');
      quickAddInFlight.current = false;
      setQuickAddBusy(false);
      return;
    }
    setTodos(current => [...current, { ...draft, id }]);
    if (getPageSession('home')?.quickAddText.trim() === text) {
      setPageSession('home', { quickAddOpen: false, quickAddText: '' });
    }
    setQuickAddText('');
    setQuickAddOpen(false);
    try {
      const updated = await todoRepository.all();
      setTodos(updated);
    } catch {
      setTodoActionError('已添加待办，但列表暂时无法刷新，无需重复添加。');
    } finally {
      quickAddInFlight.current = false;
      setQuickAddBusy(false);
    }
  }

  async function toggleTodo(todo: Todo) {
    if (todo.id === undefined || busyTodoIds.includes(todo.id)) return;
    const id = todo.id;
    const nextCompleted = !todo.completed;
    const snapshot = todoBaseline(todo);
    setBusyTodoIds(prev => [...prev, id]);
    setTodoActionError('');
    try {
      await todoRepository.update(id, { completed: nextCompleted }, snapshot);
    } catch (reason) {
      setTodoActionError(reason instanceof TodoConflictError ? reason.message : '操作没有保存成功，请重试。');
      setBusyTodoIds(prev => prev.filter(item => item !== id));
      return;
    }
    recordTodoUndo(snapshot, { ...snapshot, completed: nextCompleted }, todo.completed ? '已恢复待办' : '已完成待办', 'toggle');
    setTodos(current => current.map(item => item.id === id ? { ...item, completed: nextCompleted } : item));
    try {
      const updated = await todoRepository.all();
      setTodos(updated);
    } catch {
      setTodoActionError('状态已保存，但列表暂时无法刷新。');
    } finally {
      setBusyTodoIds(prev => prev.filter(item => item !== id));
    }
  }

  const tasks = todos.filter(item => item.date === today);
  const done = tasks.filter(item => item.completed).length;
  const overdue = todos.filter(item => !item.completed && item.date < today).length;
  const upcoming = nextImportantDate(anniversaries, today);
  const date = new Date(`${today}T12:00:00`);
  const month = new Intl.DateTimeFormat('en', { month: 'short' }).format(date).toUpperCase();

  const stats = cycleStats(periodData, today);
  const periodState = dateStatus(today, periodData, today);
  const periodTag = periodState === 'actual' ? '经期中'
    : periodState === 'fertile' || periodState === 'ovulation' ? '易孕期参考'
    : stats.latest ? '周期记录' : '点击记录';
  const periodCountdown = stats.remaining === undefined ? '暂无周期预测'
    : stats.remaining === 0 ? '可能今天开始'
    : stats.remaining > 0 ? <>距下次约 <b>{stats.remaining}</b> 天</>
    : <>已过预测 <b>{-stats.remaining}</b> 天</>;
  const cyclePct = stats.cycleDay !== undefined && stats.cycleLength > 0
    ? Math.min(100, Math.round((stats.cycleDay / stats.cycleLength) * 100))
    : 0;

  const upcomingDate = upcoming ? new Date(`${upcoming.occurrence}T12:00:00`) : null;
  const upcomingMonth = upcomingDate
    ? new Intl.DateTimeFormat('en', { month: 'short' }).format(upcomingDate).toUpperCase()
    : '';
  const upcomingDay = upcoming ? upcoming.occurrence.slice(8, 10) : '';

  const worldSummary = useMemo(
    () =>
      buildWorldSummary({
        todos,
        anniversaries,
        periodData,
        today,
        isPairedSpace: Boolean(cloudAccount?.scope.members && cloudAccount.scope.members >= 2),
      }),
    [todos, anniversaries, periodData, today, cloudAccount?.scope.members],
  );

  return <section className="home-page world-home" aria-label="首页">
    <div className="world-hero-shell">
      <header className="world-topbar">
        <div className="world-topbar-left">
          <div className="world-brand-pill">
            <span className="world-brand-eyebrow">
              Cozy Days · {date.getMonth() + 1}月{date.getDate()}日 {weekday(today)}
            </span>
            <h1>
              <button type="button" className="home-greeting-btn" title="点击切换问候语"
                onClick={() => { setGreetingSwitched(true); setGreetingIdx(idx => (idx + 1) % GREETINGS.length); }}>
                <span key={greetingIdx} className={greetingSwitched ? 'home-greeting-text' : undefined}>{GREETINGS[greetingIdx]}</span>
              </button>
            </h1>
          </div>
        </div>
        <div className="world-topbar-right">
          <button type="button" className="home-quickadd-btn world-icon-badge"
            aria-label="快速记一条待办" aria-expanded={quickAddOpen}
            onClick={() => { setQuickAddOpen(open => !open); setQuickAddError(''); }}>
            <Plus size={19} strokeWidth={2.1} />
          </button>
          <button type="button" className="home-settings world-icon-badge" aria-label="打开应用设置" onClick={onSettings}>
            <SlidersHorizontal size={19} />
            {hasSettingsAlert && <span className="world-icon-badge-dot home-settings-badge" aria-hidden="true" />}
          </button>
        </div>
      </header>

      <WorldStage
        summary={worldSummary}
        focus="overview"
        onSelectZone={zone => onNavigate(zone)}
      />
    </div>

    <div className="world-dock">
    {quickAddOpen && (
      <form className="home-quickadd-form" onSubmit={event => void handleQuickAdd(event)}>
        <input ref={quickInputRef} type="text" value={quickAddText} disabled={quickAddBusy}
          onChange={event => setQuickAddText(event.target.value)}
          placeholder="写一件今天想做的小事…" aria-label="快速待办内容" />
        <Button type="submit" disabled={!quickAddText.trim() || quickAddBusy}>{quickAddBusy ? '正在添加…' : '添加'}</Button>
      </form>
    )}
    {quickAddError && <p className="error-message" role="alert">{quickAddError}</p>}

    {error ? <div className="home-error-box" role="alert">
      <p className="error-message">数据读取失败，请重试。</p>
      <Button variant="soft" disabled={retrying} onClick={() => reloadRef.current?.()}>{retrying ? '正在读取…' : '重新读取'}</Button>
    </div> : !loaded ? <p className="home-empty" role="status">正在读取…</p> : <>
      <section className="home-todo-card" aria-labelledby="home-today">
        <div className="home-section-heading">
          <div className="home-todo-title">
            <h2 id="home-today">今日待办</h2>
            {tasks.length > 0 && <span className="home-todo-pill">{done}/{tasks.length}</span>}
          </div>
          <Button variant="ghost" onClick={() => onNavigate('todo')}>全部清单 <ChevronRight size={16} /></Button>
        </div>
        {todoActionError && <div className="home-todo-alert" role="alert">
          <p className="error-message">{todoActionError}</p>
          <Button variant="soft" disabled={retrying} onClick={() => reloadRef.current?.()}>刷新列表</Button>
        </div>}
        {tasks.length > 0 ? <>
          <progress className="home-todo-progress" aria-label="今日待办进度" value={done} max={tasks.length} />
          <div className="home-todo-list">
            {tasks.map(todo => {
              const time = canonicalTime(todo.time);
              const isBusy = todo.id !== undefined && busyTodoIds.includes(todo.id);
              return <button key={todo.id} type="button"
                className={`home-todo-row${todo.completed ? ' is-done' : ''}`}
                disabled={isBusy}
                aria-busy={isBusy || undefined}
                aria-label={`${todo.completed ? '标记未完成' : '标记完成'}：${todo.text}`}
                onClick={() => void toggleTodo(todo)}>
                <span className="home-todo-check" aria-hidden="true"><Check size={13} strokeWidth={2.5} /></span>
                <span className="home-todo-text">{todo.text}</span>
                {todo.favorite && <Star className="home-todo-star" size={13} aria-hidden="true" />}
                <span className="home-todo-time">{time || '全天'}</span>
              </button>;
            })}
          </div>
        </> : (
          <div className="home-todo-empty">
            <p className="home-empty">今天还没有待办</p>
            <Button variant="soft" onClick={() => onNavigate('todo', true)}>去记一条 <ChevronRight size={15} /></Button>
          </div>
        )}
        {overdue > 0 && (
          <Button variant="ghost" className="home-reminder" onClick={() => onNavigate('todo', false, true)}>
            还有 {overdue} 件过期待办 <ChevronRight size={16} />
          </Button>
        )}
      </section>

      <button type="button" className="home-period" onClick={() => onNavigate('period')}>
        <div className="home-period-top">
          <span>生理期 · {periodTag}</span>
          <span className="home-period-countdown">{periodCountdown} <ChevronRight size={14} aria-hidden="true" /></span>
        </div>
        {stats.latest && stats.cycleDay !== undefined && (
          <div className="home-period-bar-row">
            <span>周期第 <b>{stats.cycleDay}</b> 天</span>
            <div className="home-period-track" aria-hidden="true">
              <div className="home-period-fill" style={{ width: `${cyclePct}%` }} />
            </div>
          </div>
        )}
      </button>

      <section aria-labelledby="home-anniversary">
        {upcoming ? (
          <button type="button" className="home-anniversary" onClick={() => onNavigate('anniversary')}>
            <div className="home-ann-left">
              <div className="home-ann-stub" aria-hidden="true">
                <span>{upcomingMonth}</span>
                <b>{upcomingDay}</b>
              </div>
              <div className="home-ann-info">
                <small id="home-anniversary">
                  最近的纪念日 · {upcoming.row.theme} · <time dateTime={upcoming.occurrence}>{upcoming.occurrence.slice(5).replace('-', ' / ')}</time>
                </small>
                <strong>{upcoming.row.name}</strong>
              </div>
            </div>
            <span className="home-ann-days">
              {upcoming.days === 0 ? '今天' : <><b>{upcoming.days}</b> 天后</>}
            </span>
          </button>
        ) : (
          <button type="button" className="home-anniversary home-anniversary--empty" onClick={() => onNavigate('anniversary', true)}>
            <span id="home-anniversary">还没有即将到来的纪念日 · 去记一个</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
      </section>
    </>}
    </div>
  </section>;
}
