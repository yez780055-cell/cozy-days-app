import { useSyncExternalStore } from 'react';
import { database } from '../data/localDatabase';
import { todoRepository, TodoConflictError, type Todo } from '../data/database';
import { equalValue } from '../data/cloudTypes';

export type UndoRecord = {
  token: number;
  snapshot: Todo;
  label: string;
  kind: 'toggle' | 'delete';
  expiresAt: number;
  undone?: boolean;
};

export type TodoUndoExecutor = {
  complete: (id: number, completed: boolean, baseline?: Todo) => Promise<boolean>;
  remove: (id: number, baseline?: Todo) => Promise<boolean>;
  restore: (snapshot: Todo, onRestored?: (row: Todo) => void) => Promise<boolean>;
};

export const todoUndoChangedEvent = 'cozy-days:todo-undo-changed';

type ScopeUndoState = {
  undos: UndoRecord[];
  history: UndoRecord[];
  expected: Map<number, Todo | null>;
  busy: Set<number>;
  sequence: number;
  error: string;
};

const scopes = new WeakMap<object, ScopeUndoState>();
const listeners = new Set<() => void>();
let activeExecutor: { scope: object; executor: TodoUndoExecutor } | null = null;
let snapshotVersion = 0;

function getScope(): ScopeUndoState {
  const key = database;
  let state = scopes.get(key);
  if (!state) {
    state = { undos: [], history: [], expected: new Map(), busy: new Set(), sequence: 0, error: '' };
    scopes.set(key, state);
  }
  return state;
}

function emit() {
  snapshotVersion++;
  listeners.forEach(listener => listener());
}

export function subscribeTodoUndo(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function registerTodoUndoExecutor(executor: TodoUndoExecutor) {
  const entry = { scope: database, executor };
  activeExecutor = entry;
  return () => {
    if (activeExecutor === entry) activeExecutor = null;
  };
}

export function recordTodoUndo(
  snapshot: Todo,
  expectedAfter: Todo | null,
  label: string,
  kind: UndoRecord['kind'],
) {
  if (snapshot.id === undefined) return;
  const state = getScope();
  state.expected.set(snapshot.id, expectedAfter);
  const record: UndoRecord = {
    token: ++state.sequence,
    snapshot,
    label,
    kind,
    expiresAt: Date.now() + 10000,
  };
  state.history.push(record);
  state.undos = [...state.undos, record];
  state.error = '';
  emit();
}

export function expireTodoUndo(token: number) {
  const state = getScope();
  state.undos = state.undos.filter(record => record.token !== token);
  const liveIds = new Set(state.undos.map(record => record.snapshot.id));
  if (!state.busy.size) {
    state.history = state.history.filter(record => liveIds.has(record.snapshot.id));
    for (const id of state.expected.keys()) {
      if (!liveIds.has(id)) state.expected.delete(id);
    }
  }
  emit();
}

export function notifyTodoCategoryReassigned(changes: { before: Todo; after: Todo }[]) {
  const state = getScope();
  for (const { before, after } of changes) {
    if (before.id === undefined) continue;
    const expected = state.expected.get(before.id);
    if (expected && equalValue(expected, before)) state.expected.set(before.id, after);
  }
}

export function clearTodoUndoError() {
  const state = getScope();
  if (!state.error) return;
  state.error = '';
  emit();
}

async function runFallbackAction(
  target: Todo | null,
  expected: Todo | null,
  snapshot: Todo,
  onRestored: (row: Todo) => void,
): Promise<{ ok: boolean; error?: string }> {
  try {
    if (target === null) {
      if (expected !== null) await todoRepository.remove(snapshot.id!, expected);
    } else if (expected !== null) {
      await todoRepository.update(snapshot.id!, { completed: target.completed }, expected);
    } else {
      const row = await todoRepository.restore({ ...snapshot, completed: target.completed });
      onRestored(structuredClone(row));
    }
    window.dispatchEvent(new Event(todoUndoChangedEvent));
    return { ok: true };
  } catch (reason) {
    window.dispatchEvent(new Event(todoUndoChangedEvent));
    return {
      ok: false,
      error: reason instanceof TodoConflictError ? reason.message : '撤销失败，请重试。',
    };
  }
}

export async function performTodoUndo(token: number) {
  const scopeKey = database;
  const state = getScope();
  const record = state.undos.find(item => item.token === token);
  if (!record || Date.now() >= record.expiresAt || state.busy.size) return;
  state.busy.add(token);
  const operations = state.history.filter(item => item.snapshot.id === record.snapshot.id);
  let target: Todo | null = operations[0].snapshot;
  for (const item of operations) {
    if (item.undone || item.token === token) continue;
    target = item.kind === 'delete' ? null : { ...item.snapshot, completed: !item.snapshot.completed };
  }
  const id = record.snapshot.id!;
  if (!state.expected.has(id)) {
    state.busy.delete(token);
    return;
  }
  const expected = state.expected.get(id)!;
  let restored: Todo | undefined;
  let success = false;
  let errorMessage = '';
  const executor = activeExecutor?.scope === scopeKey ? activeExecutor.executor : null;
  if (executor) {
    success = target === null
      ? (expected === null || await executor.remove(id, expected))
      : expected !== null
        ? await executor.complete(id, target.completed, expected)
        : await executor.restore({ ...record.snapshot, completed: target.completed }, row => { restored = row; });
  } else {
    const result = await runFallbackAction(target, expected, record.snapshot, row => { restored = row; });
    success = result.ok;
    errorMessage = result.error ?? '';
  }
  if (success) {
    if (target === null) state.expected.set(id, null);
    else if (expected !== null) state.expected.set(id, { ...expected, completed: target.completed });
    else if (restored) state.expected.set(id, restored);
    else state.expected.delete(id);
    record.undone = true;
    state.error = '';
    expireTodoUndo(token);
  } else if (errorMessage) {
    state.error = errorMessage;
    emit();
  }
  state.busy.delete(token);
}

let cachedVersion = -1;
let cachedScope: object | null = null;
let cachedSnapshot: { undos: UndoRecord[]; error: string } = { undos: [], error: '' };

function getSnapshot() {
  const scope = database;
  if (cachedVersion === snapshotVersion && cachedScope === scope) return cachedSnapshot;
  const state = getScope();
  cachedVersion = snapshotVersion;
  cachedScope = scope;
  cachedSnapshot = { undos: state.undos, error: state.error };
  return cachedSnapshot;
}

export function useTodoUndo() {
  return useSyncExternalStore(subscribeTodoUndo, getSnapshot);
}
