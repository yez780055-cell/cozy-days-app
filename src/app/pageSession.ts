import { database } from '../data/localDatabase';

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

type PageSessionStore = {
  todo?: TodoSession;
  anniversary?: AnniversarySession;
  period?: PeriodSession;
  home?: HomeSession;
};

// Scoped by active account database instance so switching accounts never leaks UI state.
const sessions = new WeakMap<object, PageSessionStore>();

function currentStore(): PageSessionStore {
  const scope = database;
  let store = sessions.get(scope);
  if (!store) {
    store = {};
    sessions.set(scope, store);
  }
  return store;
}

export function getPageSession<K extends keyof PageSessionStore>(key: K): PageSessionStore[K] {
  return currentStore()[key];
}

export function setPageSession<K extends keyof PageSessionStore>(key: K, value: PageSessionStore[K]) {
  currentStore()[key] = value;
}
