import { cloudScope, database } from '../data/localDatabase';

export type TodoSession = {
  date: string;
  savedToday: string;
  followsToday: boolean;
  view: 'date' | 'all';
  categoryId: string;
  completedOpen: boolean;
};

export type AnniversarySession = {
  filter: '全部' | '即将到来' | '累计中' | '已过去';
  query: string;
  grid: boolean;
};

export type PeriodSession = {
  selected: string;
  month: string;
};

export type HomeSession = {
  quickAddOpen: boolean;
  quickAddText: string;
};

export type TodoDraft = {
  todoId?: number;
  text: string;
  formDate: string;
  unscheduled?: boolean;
  categoryId: string;
  time: string;
  favorite: boolean;
};

export type AnniversaryDraft = {
  id?: number;
  name: string;
  date: string;
  note: string;
  theme: string;
  yearly: boolean;
};

type PageSessionStore = {
  todo?: TodoSession;
  anniversary?: AnniversarySession;
  period?: PeriodSession;
  home?: HomeSession;
  todoDraft?: TodoDraft;
  anniversaryDraft?: AnniversaryDraft;
};

const storagePrefix = 'cozy-days:page-session:';

// Scoped by active account database instance so switching accounts never leaks UI state.
const sessions = new WeakMap<object, PageSessionStore>();

function scopeStorageKey(scope = cloudScope): string | null {
  return scope ? `${storagePrefix}${scope.spaceId}:${scope.userId}` : null;
}

function readPersistedStore(key: string): PageSessionStore {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed as PageSessionStore : {};
  } catch {
    return {};
  }
}

function writePersistedStore(key: string, store: PageSessionStore) {
  try {
    window.localStorage.setItem(key, JSON.stringify(store));
  } catch {
    // Ignore storage quota or private-mode failures; in-memory session remains intact.
  }
}

function currentStore(): PageSessionStore {
  const scope = database;
  let store = sessions.get(scope);
  if (!store) {
    const key = scopeStorageKey();
    store = key ? readPersistedStore(key) : {};
    sessions.set(scope, store);
  }
  return store;
}

export function persistPageSession() {
  const key = scopeStorageKey();
  if (!key) return;
  writePersistedStore(key, currentStore());
}

export function clearPageSession() {
  sessions.delete(database);
  const key = scopeStorageKey();
  if (!key) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access failures.
  }
}

export function getPageSession<K extends keyof PageSessionStore>(key: K): PageSessionStore[K] {
  return currentStore()[key];
}

export function setPageSession<K extends keyof PageSessionStore>(key: K, value: PageSessionStore[K]) {
  const store = currentStore();
  if (value === undefined) delete store[key];
  else store[key] = value;
  const storageKey = scopeStorageKey();
  if (storageKey) writePersistedStore(storageKey, store);
}
