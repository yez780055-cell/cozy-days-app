import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { applyUpdate, dismissUpdate, getUpdateState, subscribeToUpdate } from './pwa';
import { Asset } from './components/Asset';
import { Button } from './components/Button';
import './styles/pwa-update.css';

export function PwaUpdate() {
  const state = useSyncExternalStore(subscribeToUpdate, getUpdateState);
  const [blocked, setBlocked] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const visible = state !== 'idle' && !blocked;
  const updating = state === 'updating';

  useEffect(() => {
    const check = () => setBlocked(Boolean(document.querySelector('[role="dialog"]:not(.pwa-update)')));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const app = document.querySelector<HTMLElement>('.app-shell');
    const previousFocus = document.activeElement;
    if (app) app.inert = true;
    const element = dialogRef.current;
    element?.focus({ preventScroll: true });
    const handleKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !updating) {
        event.preventDefault();
        dismissUpdate();
        return;
      }
      if (event.key !== 'Tab' || !element) return;
      const items = Array.from(element.querySelectorAll<HTMLElement>('button:not(:disabled)')).filter(item => item.getClientRects().length > 0);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (!items.includes(document.activeElement as HTMLElement) || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener('keydown', handleKeys);
    return () => {
      document.removeEventListener('keydown', handleKeys);
      if (app) app.inert = false;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [visible, updating]);

  if (!visible) return null;
  return <div className="pwa-update-backdrop">
    <section ref={dialogRef} tabIndex={-1} className="pwa-update" role="dialog" aria-modal="true" aria-labelledby="pwa-update-title" aria-describedby="pwa-update-description">
      <Asset name="originalPeekingCat" className={`pwa-update-cat${updating ? ' pwa-update-cat--moving' : ''}`}/>
      <span className="pwa-update-pill">PWA 网页版</span>
      <h2 id="pwa-update-title">Cozy Days 有新版本啦！</h2>
      <p id="pwa-update-description">小饱日常又有一些新变化，更新后即可体验，你的本地记录会完整保留。</p>
      {state === 'error' && <p className="pwa-update-error" role="alert">更新暂时没有完成，请检查网络后重试。你的数据不会受影响。</p>}
      <Button disabled={updating} onClick={() => void applyUpdate()}>{updating ? '正在更新…' : state === 'error' ? '重试更新' : '立即更新'}</Button>
      <Button variant="soft" disabled={updating} onClick={dismissUpdate}>稍后再说</Button>
    </section>
  </div>;
}
