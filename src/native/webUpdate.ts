import { useSyncExternalStore } from 'react';
import { persistPageSession } from '../app/pageSession';
import { AndroidShell, androidPageReady, type WebUpdateProgress } from './shell';

type Version = Awaited<ReturnType<typeof AndroidShell.updateInfo>>;
type Release = NonNullable<Awaited<ReturnType<typeof AndroidShell.checkOnlineUpdate>>['release']>;
type Status = 'idle' | 'checking' | 'unconfigured' | 'current' | 'available' | 'shellUpgrade'
  | 'staging' | 'staged' | 'offline' | 'checkFailed'
  | 'importing' | 'restoring' | 'nativeFailed' | 'installed' | 'rolledBack' | 'onlineFailed' | WebUpdateProgress['stage'];

let state: {
  status: Status;
  version?: Version;
  release?: Release;
  stagedWeb?: number;
  newerShell?: number;
  truncated?: boolean;
  prompt: boolean;
  feedback: boolean;
  error?: string;
  received: number;
  total?: number;
} = {
  status: 'idle', prompt: false, feedback: false, received: 0,
};
// Keep the startup check idempotent across React remounts.
let startupChecked = false;
let dismissed = false;
let lastCheck = 0;

// No polling while idle. Recheck only on foreground/reconnect after a quiet result.
export function refreshWebUpdate() {
  if (!startupChecked || dismissed || document.hidden || !navigator.onLine || state.prompt) return;
  if (!['current', 'offline', 'checkFailed'].includes(state.status)) return;
  if (Date.now() - lastCheck < 5 * 60_000) return;
  void checkWebUpdate(true, true);
}
const listeners = new Set<() => void>();

function setState(next: Partial<typeof state>) {
  state = { ...state, ...next };
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useWebUpdate = () => useSyncExternalStore(subscribe, () => state);

export function isOnlineUpdateBusy(status: Status) {
  return status === 'downloading' || status === 'verifying' || status === 'installing';
}

export function isUpdateBusy(status: Status) {
  return isOnlineUpdateBusy(status) || status === 'staging' || status === 'checking' || status === 'importing' || status === 'restoring';
}

function message(cause: unknown, fallback: string) {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

export async function checkWebUpdate(startup = false, refresh = false) {
  if (isUpdateBusy(state.status) || (startup && startupChecked && !refresh)) return;
  if (startup) startupChecked = true;
  setState({
    status: 'checking', release: undefined, newerShell: undefined, truncated: undefined,
    error: undefined, prompt: false, feedback: !startup,
  });
  try {
    await androidPageReady;
    const version = await AndroidShell.updateInfo();
    setState({ version, stagedWeb: version.stagedWeb });
    if (version.outcome) { setState({ status: version.outcome, prompt: true, feedback: true }); return; }
    if (version.stagedWeb && version.stagedWeb > version.web) {
      setState({ status: 'staged', stagedWeb: version.stagedWeb, prompt: true, feedback: true });
      return;
    }
    if (!navigator.onLine) { setState({ status: 'offline', prompt: false }); return; }
    lastCheck = Date.now();
    const { configured, release, shellUpgradeAvailable, newerShell, truncated } = await AndroidShell.checkOnlineUpdate({ retryFailed: !startup, prerelease: false });
    if (release) {
      setState({ status: 'available', release, newerShell, truncated: false, prompt: true });
    } else if (shellUpgradeAvailable || truncated) {
      setState({
        status: 'shellUpgrade',
        release: undefined,
        newerShell,
        truncated: !!truncated,
        prompt: !startup,
      });
    } else {
      setState({ status: configured ? 'current' : 'unconfigured', release: undefined, prompt: false });
    }
  } catch (cause) {
    setState({ status: navigator.onLine ? 'checkFailed' : 'offline', prompt: false,
      error: startup ? undefined : message(cause, '暂时无法检查更新。可以继续使用本地网页。') });
  }
}

export function dismissWebUpdate() {
  if (state.status === 'available') dismissed = true;
  if (!isOnlineUpdateBusy(state.status) && state.status !== 'checking') setState({ prompt: false });
}

export async function stageOnlineWebUpdate() {
  const release = state.release;
  if (!release || isUpdateBusy(state.status)) return;
  if (!state.version?.supportsTwoStage || typeof AndroidShell.stageOnlineUpdate !== 'function') {
    return installOnlineWebUpdate();
  }
  setState({ status: 'staging', feedback: true, received: 0, total: release.bytes, error: undefined, prompt: true });
  try {
    const listener = await AndroidShell.addListener('webUpdateProgress', progress => {
      setState({ received: progress.received, total: progress.total });
    });
    try {
      const result = await AndroidShell.stageOnlineUpdate({ web: release.web });
      setState({ status: 'staged', stagedWeb: result.web, prompt: true, error: undefined });
    } finally {
      void listener.remove();
    }
  } catch (cause) {
    const code = (cause as { code?: string } | null)?.code;
    if (code === 'UNIMPLEMENTED') {
      setState({ status: 'available' });
      return installOnlineWebUpdate();
    }
    setState({ status: 'onlineFailed', error: message(cause, '后台下载未完成，请重试。') });
  }
}

export async function activateStagedWebUpdate() {
  const targetWeb = state.stagedWeb ?? state.release?.web;
  if (!targetWeb || isUpdateBusy(state.status) || typeof AndroidShell.activateStagedUpdate !== 'function') return;
  // Persist active account drafts before switching WebView bundle.
  persistPageSession();
  setState({ status: 'installing', feedback: true, error: undefined, prompt: true });
  try {
    await AndroidShell.activateStagedUpdate({ web: targetWeb });
  } catch (cause) {
    setState({ status: 'onlineFailed', stagedWeb: undefined, error: message(cause, '切换更新未完成，请重试。') });
  }
}

export async function installOnlineWebUpdate() {
  const release = state.release;
  if (!release || isUpdateBusy(state.status)) return;
  persistPageSession();
  setState({ status: 'downloading', feedback: true, received: 0, total: undefined, error: undefined, prompt: true });
  try {
    const listener = await AndroidShell.addListener('webUpdateProgress', progress => {
      setState({ status: progress.stage, received: progress.received, total: progress.total });
    });
    try {
      await AndroidShell.installOnlineUpdate({ web: release.web });
      // The native shell reloads the document and reports the outcome after the new page is ready.
      setState({ status: 'installing' });
    } finally {
      void listener.remove();
    }
  } catch (cause) {
    setState({ status: 'onlineFailed', error: message(cause, '更新未完成，请重试。') });
  }
}

export async function runNativeWebUpdate(action: 'importUpdate' | 'restoreBundled') {
  if (isUpdateBusy(state.status)) return;
  const previous = state.status;
  setState({ feedback: true, status: action === 'importUpdate' ? 'importing' : 'restoring', error: undefined, prompt: false });
  try {
    await AndroidShell[action]();
    const version = await AndroidShell.updateInfo();
    if (version.web === state.version?.web) {
      setState({ version, status: previous === 'nativeFailed' ? 'idle' : previous });
    } else {
      setState({ version, release: undefined, status: 'idle' });
    }
  } catch (cause) {
    setState({ status: 'nativeFailed', error: message(cause, '暂时无法更新网页内容。') });
  }
}
