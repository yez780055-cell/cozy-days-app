import { useEffect, useState, useSyncExternalStore } from 'react';
import { applyUpdate, dismissUpdate, getUpdateState, subscribeToUpdate } from './pwa';
import { Asset } from './components/Asset';
import { Button } from './components/Button';
import './styles/pwa-update.css';

export function PwaUpdate() {
  const state = useSyncExternalStore(subscribeToUpdate, getUpdateState);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const check = () => setBlocked(Boolean(document.querySelector('[role="dialog"]:not(.pwa-update)')));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  if (state === 'idle' || blocked) return null;
  const updating = state === 'updating';
  return <div className="pwa-update-backdrop">
    <section className="pwa-update" role="dialog" aria-modal="true" aria-labelledby="pwa-update-title" aria-describedby="pwa-update-description">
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
