import type { Journal } from '../../world/WorldFocusShell';
import type { PondBridge } from '../../dev/PeriodPondOverlay';
import type { StakesBridge } from '../../dev/TodoStakesOverlay';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Plus, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '../../components/Button';
import { DEFAULT_CATEGORY } from '../../data/categories';
import { anniversaryRepository, todoRepository, type Todo } from '../../data/database';
import { cloudChanged } from '../../data/cloudTypes';
import { getPageSession, setPageSession } from '../../app/pageSession';
import { todoUndoChangedEvent } from '../../app/todoUndo';
import { useWebUpdate } from '../../native/webUpdate';
import { getUpdateState, subscribeToUpdate } from '../../pwa';
import { useCloudAccount } from '../cloud/CloudAccount';
import { type Anniversary } from '../anniversary/model';
import { emptyData, type PeriodData } from '../period/model';
import { periodRepository } from '../period/repository';
import { todayKey, weekday } from '../todo/dates';
import { World25dStage } from '../../world/World25dStage';
import { buildWorldSummary } from '../../world/summary';
import type { WorldZone, WorldZoneOriginRect } from '../../world/types';
import './home.css';

const IslandStage = import.meta.env.DEV ? lazy(() => import('../../dev/IslandStage')) : null;

type Destination = WorldZone;
export type HomeStartup = Promise<[Todo[], Anniversary[]]>;

const GREETINGS = ['早安，小饱', '午后好，小饱', '晚上好，小饱', '晚安，小饱', '今天好呀，小饱'] as const;

function defaultGreetingIndex(): number {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return 0;
  if (hour >= 11 && hour < 18) return 1;
  if (hour >= 18 && hour < 22) return 2;
  return 3;
}

export function HomePage({ islandTrial = false, onNavigate, onSettings, startup, receded = false, onInitialReady }: {
  islandTrial?: boolean;
  onNavigate: (page: Destination, originRect?: WorldZoneOriginRect, journal?: Journal, pond?: PondBridge, stakes?: StakesBridge) => void;
  onSettings: () => void;
  startup?: HomeStartup;
  receded?: boolean;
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
  const [todoNotice, setTodoNotice] = useState('');
  const [retrying, setRetrying] = useState(false);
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
          setTodoNotice('');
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
    setTodoNotice('');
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
      setTodoNotice('已添加待办，但列表暂时无法刷新，无需重复添加。');
    } finally {
      quickAddInFlight.current = false;
      setQuickAddBusy(false);
    }
  }

  const wasRecededRef = useRef(receded);
  useEffect(() => {
    if (wasRecededRef.current && !receded) {
      reloadRef.current?.();
    }
    wasRecededRef.current = receded;
  }, [receded]);

  const date = new Date(`${today}T12:00:00`);

  const worldSummary = useMemo(
    () =>
      buildWorldSummary({
        todos,
        anniversaries,
        periodData,
        today,
      }),
    [todos, anniversaries, periodData, today],
  );

  return (
    <section className={`home-page world-home${receded ? ' is-receded' : ''}`} aria-label="首页">
      <div className="world-hero-shell">
        <header className="world-topbar">
          <div className="world-topbar-left">
            <div className="world-greeting-bare">
              <span className="world-brand-eyebrow">
                {date.getMonth() + 1}月{date.getDate()}日 {weekday(today)}
              </span>
              <h1>
                <button
                  type="button"
                  className="home-greeting-btn"
                  title="点击切换问候语"
                  onClick={() => {
                    setGreetingSwitched(true);
                    setGreetingIdx(idx => (idx + 1) % GREETINGS.length);
                  }}
                >
                  <span key={greetingIdx} className={greetingSwitched ? 'home-greeting-text' : undefined}>
                    {GREETINGS[greetingIdx]}
                  </span>
                </button>
              </h1>
            </div>
          </div>
          {!islandTrial && (
            <div className="world-topbar-right">
              <button
                type="button"
                className="home-quickadd-btn world-icon-badge"
                aria-label="快速记一条待办"
                aria-expanded={quickAddOpen}
                onClick={() => {
                  setQuickAddOpen(open => !open);
                  setQuickAddError('');
                }}
              >
                {quickAddOpen ? <X size={19} strokeWidth={2.1} /> : <Plus size={19} strokeWidth={2.1} />}
              </button>
              <button
                type="button"
                className="home-settings world-icon-badge"
                aria-label="打开应用设置"
                onClick={onSettings}
              >
                <SlidersHorizontal size={19} />
                {hasSettingsAlert && <span className="world-icon-badge-dot home-settings-badge" aria-hidden="true" />}
              </button>
            </div>
          )}
        </header>

        {(quickAddOpen || quickAddError || todoNotice || error || !loaded) && (
          <div className="world-floating-alerts">
            {quickAddOpen && (
              <form className="home-quickadd-form world-quickadd-sheet" onSubmit={event => void handleQuickAdd(event)}>
                <input
                  ref={quickInputRef}
                  type="text"
                  value={quickAddText}
                  disabled={quickAddBusy}
                  onChange={event => setQuickAddText(event.target.value)}
                  placeholder="写下待办..."
                  aria-label="快速待办内容"
                />
                <Button type="submit" disabled={!quickAddText.trim() || quickAddBusy}>
                  {quickAddBusy ? '正在添加…' : '添加'}
                </Button>
              </form>
            )}
            {quickAddError && (
              <p className="error-message world-alert-pill" role="alert">
                {quickAddError}
              </p>
            )}
            {todoNotice && (
              <div className="world-alert-pill" role="alert">
                <p className="error-message">{todoNotice}</p>
                <Button variant="soft" disabled={retrying} onClick={() => reloadRef.current?.()}>
                  刷新
                </Button>
              </div>
            )}
            {error ? (
              <div className="world-alert-pill" role="alert">
                <p className="error-message">数据读取失败，请重试。</p>
                <Button variant="soft" disabled={retrying} onClick={() => reloadRef.current?.()}>
                  {retrying ? '正在读取…' : '重新读取'}
                </Button>
              </div>
            ) : !loaded ? (
              <p className="world-status-pill" role="status">
                正在读取…
              </p>
            ) : null}
          </div>
        )}

        {IslandStage && islandTrial ? (
          <Suspense fallback={<p role="status">正在打开云岛…</p>}>
            <IslandStage
              summary={worldSummary}
              receded={receded}
              hasSettingsAlert={hasSettingsAlert}
              onOpenSettings={onSettings}
              onSelectZone={(zone, journal, pond, stakes) => onNavigate(zone, undefined, journal, pond, stakes)}
            />
          </Suspense>
        ) : <World25dStage
          summary={worldSummary}
          receded={receded}
          onSelectZone={(zone, originRect) => onNavigate(zone, originRect)}
        />}
      </div>
    </section>
  );
}
