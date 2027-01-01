import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { Button } from '../components/Button';
import { HomePage, type HomeStartup } from '../features/home/HomePage';
import { anniversaryRepository, todoRepository } from '../data/database';
import { database } from '../data/localDatabase';
import { publishStartupSurface } from '../native/startupReadiness';
import TodoPage from '../features/todo/TodoPage';
import PeriodPage from '../features/period/PeriodPage';
import AnniversaryPage from '../features/anniversary/AnniversaryPage';
import { motion } from '../styles/motion';
import { dataChangedEvent, dataRestoredEvent } from '../data/storageAccess';
import { SettingsPage } from '../features/settings/SettingsPage';
import { backFromAndroidHome, resetAndroidExit, useAndroidBack } from '../native/back';
import { UndoToast } from '../features/todo/UndoToast';
import { useCloudAccount } from '../features/cloud/CloudAccount';
import { clearTodoUndoError, expireTodoUndo, performTodoUndo, useTodoUndo } from './todoUndo';
import { WorldFocusShell, type Journal } from '../world/WorldFocusShell';
import type { PondBridge } from '../dev/PeriodPondOverlay';
import type { StakesBridge } from '../dev/TodoStakesOverlay';
import type { WorldZone } from '../world/types';

const PreviewStates = import.meta.env.DEV ? lazy(() => import('../dev/PreviewStates')) : null;
const PeriodPondOverlay = import.meta.env.DEV ? lazy(() => import('../dev/PeriodPondOverlay')) : null;
const TodoStakesOverlay = import.meta.env.DEV ? lazy(() => import('../dev/TodoStakesOverlay')) : null;
// Share only concurrent startup reads for the same account database, including
// StrictMode remounts. Never retain a settled snapshot for later visits.
const startupReads = new WeakMap<object, HomeStartup>();
function readStartupData(): HomeStartup {
  const scope = database;
  const pending = startupReads.get(scope);
  if (pending) return pending;
  const read = Promise.all([todoRepository.all(), anniversaryRepository.all()]);
  startupReads.set(scope, read);
  const clear = () => { if (startupReads.get(scope) === read) startupReads.delete(scope); };
  void read.then(clear, clear);
  return read;
}
const devices = [{ name:'小屏', width:360, height:740 }, { name:'标准', width:393, height:852 }, { name:'大屏', width:430, height:932 }];
type AppPage = 'home' | WorldZone | 'settings';
type ViewTransition = '' | 'forward' | 'backward' | 'fade';

export default function App() {
  const preview = import.meta.env.DEV && new URLSearchParams(location.search).has('preview');
  const [page, setPage] = useState<AppPage>('home');
  const [journal, setJournal] = useState<Journal>();
  const [pond, setPond] = useState<PondBridge>();
  const [stakes, setStakes] = useState<StakesBridge>();
  const [zoneOriginRect, setZoneOriginRect] = useState<import('../world/types').WorldZoneOriginRect | null>(null);
  const [subpageClosing, setSubpageClosing] = useState(false);
  const [viewTransition, setViewTransition] = useState<ViewTransition>('');
  const [reloadRequired, setReloadRequired] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const [startup] = useState<HomeStartup>(() => preview ? Promise.resolve([[], []]) : readStartupData());
  const [startupLoaded, setStartupLoaded] = useState(false);
  const [homeReady, setHomeReady] = useState(false);
  const phone = useRef<HTMLDivElement>(null);
  const initialHome = useRef(true);
  const pageRef = useRef<AppPage>('home');
  pageRef.current = page;
  const subpageBackRef = useRef<(() => void) | null>(null);
  const historyDepthRef = useRef(0);
  const ignoreNextPopRef = useRef(false);
  const [returnPage, setReturnPage] = useState<'home' | WorldZone>('home');
  const [device, setDevice] = useState<typeof devices[number]>();
  const todoUndo = useTodoUndo();
  const cloudAccount = useCloudAccount();
  function navigateTo(next: AppPage, options?: { fromPopState?: boolean }) {
    const current = pageRef.current;
    if (next === current) return;
    if (!options?.fromPopState) {
      if (current === 'home' && next !== 'home') {
        try {
          window.history.pushState({ cozySubpage: next }, '');
          historyDepthRef.current += 1;
        } catch {
          // Ignore restricted history APIs.
        }
      } else if (next === 'home' && historyDepthRef.current > 0) {
        historyDepthRef.current -= 1;
        ignoreNextPopRef.current = true;
        try {
          window.history.back();
        } catch {
          ignoreNextPopRef.current = false;
        }
      }
    }
    if (next === 'home') {
      setJournal(undefined);
      setPond(undefined);
      setStakes(undefined);
      setSubpageClosing(false);
      setViewTransition('');
    } else if (next === 'settings') {
      setSubpageClosing(false);
      setViewTransition('forward');
    } else if (current === 'settings') {
      setSubpageClosing(false);
      setViewTransition('backward');
    } else {
      setSubpageClosing(false);
      setViewTransition(next === 'todo' || next === 'anniversary' || next === 'period' ? '' : 'fade');
    }
    setPage(next);
  }
  function triggerBackToHome(fromPopState = false) {
    if (pageRef.current === 'home') return;
    resetAndroidExit();
    if (subpageBackRef.current) {
      subpageBackRef.current();
      return;
    }
    navigateTo('home', { fromPopState });
  }
  useAndroidBack('root', true, () => {
    if (pageRef.current === 'home') backFromAndroidHome();
    else triggerBackToHome(false);
  });
  useEffect(() => {
    const onPopState = () => {
      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        return;
      }
      if (historyDepthRef.current > 0) historyDepthRef.current -= 1;
      if (pageRef.current !== 'home') {
        triggerBackToHome(true);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (pageRef.current === 'home') return;
      // Let open modals/dialogs consume Escape first
      if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return;
      event.preventDefault();
      triggerBackToHome(false);
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
  useEffect(() => {
    const requireReload = () => setReloadRequired(true);
    const onRestored = () => {
      initialHome.current = false;
      setRestoreEpoch(epoch => epoch + 1);
    };
    window.addEventListener(dataChangedEvent, requireReload);
    window.addEventListener(dataRestoredEvent, onRestored);
    return () => {
      window.removeEventListener(dataChangedEvent, requireReload);
      window.removeEventListener(dataRestoredEvent, onRestored);
    };
  }, []);
  function openSettings() {
    setReturnPage(page === 'settings' ? returnPage : page);
    navigateTo('settings');
  }
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--motion-press', `${motion.press}ms`);
    root.style.setProperty('--motion-micro', `${motion.micro}ms`);
    root.style.setProperty('--motion-check', `${motion.checkbox}ms`);
    root.style.setProperty('--motion-view', `${motion.view}ms`);
    root.style.setProperty('--motion-modal', `${motion.modal}ms`);
    root.style.setProperty('--motion-modal-exit', `${motion.modalExit}ms`);
    root.style.setProperty('--motion-list', `${motion.list}ms`);
    root.style.setProperty('--motion-swipe', `${motion.swipe}ms`);
    if (import.meta.env.MODE === 'android') return;
    const update = () => {
      root.style.setProperty('--visible-height', `${window.visualViewport?.height ?? window.innerHeight}px`);
      root.style.setProperty('--visible-offset', `${window.visualViewport?.offsetTop ?? 0}px`);
    };
    update();
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    return () => {
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
    };
  }, []);
  useEffect(() => {
    let active = true;
    void startup.then(() => { if (active) setStartupLoaded(true); }, () => { if (active) setStartupLoaded(false); });
    return () => { active = false; };
  }, [startup]);
  useLayoutEffect(() => { if (page !== 'home') initialHome.current = false; }, [page]);
  useLayoutEffect(() => {
    if (!startupLoaded || reloadRequired || preview || (page === 'home' && !homeReady) || !phone.current) return;
    return publishStartupSurface(phone.current);
  }, [startupLoaded, reloadRequired, preview, page, homeReady]);
  const islandTrial = import.meta.env.DEV && new URLSearchParams(location.search).get('island') === '1';
  const previewDevice = device ?? (preview ? devices[1] : undefined);
  return <div className={`app-shell${previewDevice ? ' app-shell--device-preview' : ''}`}>
    {import.meta.env.DEV && <aside className="preview-toolbar"><div className="preview-brand"><Smartphone size={18}/><strong>小日子</strong><span>设备预览</span></div><div className="device-options">{devices.map(item => <button key={item.width} aria-pressed={previewDevice?.width === item.width} onClick={() => setDevice(item)}>{item.name}<small>{item.width} × {item.height}</small></button>)}</div><a href={preview ? './' : './?preview=1'}>{preview ? '返回应用' : '组件与状态 ↗'}</a><p>仅开发环境可见</p></aside>}
    <div ref={phone} className={`phone phone--no-nav${islandTrial ? ' phone--island-trial' : ''}`} style={previewDevice && { '--device-width': `${previewDevice.width}px`, '--device-height': `${previewDevice.height}px` } as React.CSSProperties}>
      <main className="app-content">
        {preview && PreviewStates ? (
          <div key="preview" className="view-stage">
            <Suspense fallback={<p>载入预览…</p>}><PreviewStates/></Suspense>
          </div>
        ) : page !== 'settings' ? (
          <div className="world25d-stack">
            <div
              className="world25d-stack-home"
              aria-hidden={page !== 'home' && !(page === 'period' && pond) && !(page === 'todo' && stakes) ? true : undefined}
              // @ts-expect-error inert is supported in modern Chromium/WebKit/Android WebView
              inert={page !== 'home' && !(page === 'period' && pond) && !(page === 'todo' && stakes) ? '' : undefined}
            >
              <HomePage
                islandTrial={islandTrial}
                key={`home-${restoreEpoch}`}
                startup={initialHome.current ? startup : undefined}
                receded={page !== 'home' && !subpageClosing}
                onInitialReady={setHomeReady}
                onSettings={openSettings}
                onNavigate={(next, originRect, book, pondBridge, stakesBridge) => {
                  setJournal(book);
                  setPond(pondBridge);
                  setStakes(stakesBridge);
                  setZoneOriginRect(originRect ?? null);
                  setSubpageClosing(false);
                  navigateTo(next);
                }}
              />
            </div>
            {page !== 'home' && (
              <div
                className="world25d-stack-overlay"
                style={(page === 'period' && pond) || (page === 'todo' && stakes) ? { pointerEvents: 'none' } : undefined}
              >
                {page === 'period' && pond && PeriodPondOverlay ? (
                  <Suspense fallback={null}>
                    <PeriodPondOverlay
                      key={`pond-${restoreEpoch}`}
                      pond={pond}
                      onBackHome={() => navigateTo('home')}
                      registerBackHandler={fn => { subpageBackRef.current = fn; }}
                    />
                  </Suspense>
                ) : page === 'todo' && stakes && TodoStakesOverlay ? (
                  <Suspense fallback={null}>
                    <TodoStakesOverlay
                      key={`stakes-${restoreEpoch}`}
                      stakes={stakes}
                      onBackHome={() => navigateTo('home')}
                      registerBackHandler={fn => { subpageBackRef.current = fn; }}
                    />
                  </Suspense>
                ) : (
                  <WorldFocusShell
                    journal={journal}
                    zone={page}
                    originRect={zoneOriginRect}
                    onClosingStart={() => setSubpageClosing(true)}
                    onBackHome={() => navigateTo('home')}
                    registerBackHandler={fn => { subpageBackRef.current = fn; }}
                  >
                    {page === 'todo' ? (
                      <TodoPage
                        key={`todo-${restoreEpoch}`}
                        onTodayComplete={journal?.complete}
                      />
                    ) : page === 'anniversary' ? (
                      <AnniversaryPage key={`anniversary-${restoreEpoch}`} />
                    ) : (
                      <PeriodPage key={`period-${restoreEpoch}`} />
                    )}
                  </WorldFocusShell>
                )}
              </div>
            )}
          </div>
        ) : (
          <div key={page} className={`view-stage${viewTransition ? ` view-stage--${viewTransition}` : ''}`}>
            <SettingsPage islandMode={islandTrial} onBack={() => navigateTo(returnPage)}/>
          </div>
        )}
      </main>
      {reloadRequired && <div className="restore-reload" role="alert">本机数据已恢复。<Button variant="soft" onClick={() => location.reload()}>重新打开以继续</Button></div>}
      {!preview && !reloadRequired && cloudAccount?.authPaused && <div className="restore-reload auth-paused-banner" role="status" aria-live="polite">
        <span>登录已过期，同步已暂停。本机修改已安全保留。</span>
        <Button variant="soft" onClick={cloudAccount.openReauth}>重新验证</Button>
      </div>}
      {!preview && todoUndo.error && page !== 'todo' && <div className="restore-reload" role="alert">{todoUndo.error}<Button variant="soft" onClick={clearTodoUndoError}>知道了</Button></div>}
      {page !== 'settings' && <div className="undo-stack" aria-label="操作撤销" data-count={todoUndo.undos.length}>{todoUndo.undos.map(record => <UndoToast key={record.token} label={record.label} task={record.snapshot.text} expiresAt={record.expiresAt} onUndo={() => void performTodoUndo(record.token)} onExpire={() => expireTodoUndo(record.token)}/>)}</div>}
    </div>
  </div>;
}

