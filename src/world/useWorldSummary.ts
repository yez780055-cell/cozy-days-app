import { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { anniversaryRepository, todoRepository, type Todo } from '../data/database';
import { cloudChanged } from '../data/cloudTypes';
import { database } from '../data/localDatabase';
import { periodDatabase } from '../data/periodDatabase';
import { todoUndoChangedEvent } from '../app/todoUndo';
import type { Anniversary } from '../features/anniversary/model';
import { emptyData, type PeriodData } from '../features/period/model';
import { periodRepository } from '../features/period/repository';
import { todayKey } from '../features/todo/dates';
import { buildWorldSummary } from './summary';
import type { WorldSummary } from './types';

/**
 * Live read-only projection of Todo, Anniversary, and Period data for the 3D Miniature World.
 * Subscribes via Dexie liveQuery + cloud/undo events with zero modifications to src/data/.
 */
export function useWorldSummary(isPairedSpace: boolean, restoreEpoch = 0): WorldSummary {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [anniversaries, setAnniversaries] = useState<Anniversary[]>([]);
  const [periodData, setPeriodData] = useState<PeriodData>(emptyData);
  const [today, setToday] = useState(todayKey);

  useEffect(() => {
    const refreshToday = () => setToday(todayKey());
    const timer = window.setInterval(refreshToday, 30000);
    window.addEventListener('focus', refreshToday);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refreshToday);
    };
  }, []);

  useEffect(() => {
    let alive = true;

    const readAll = () => {
      void Promise.all([
        todoRepository.all().catch(() => [] as Todo[]),
        anniversaryRepository.all().catch(() => [] as Anniversary[]),
        periodRepository.load().catch(() => emptyData()),
      ]).then(([t, a, p]) => {
        if (!alive) return;
        setTodos(t);
        setAnniversaries(a);
        setPeriodData(p);
      });
    };

    readAll();

    // Observe IndexedDB mutations reactively so checking a todo or toggling period immediately updates 3D objects
    const subMain = liveQuery(async () => {
      const [tCount, aCount] = await Promise.all([
        database.todos.toArray(),
        database.anniversaries.toArray(),
      ]);
      return { tCount, aCount };
    }).subscribe({
      next: ({ tCount, aCount }) => {
        if (!alive) return;
        setTodos(tCount);
        setAnniversaries(aCount);
      },
      error: () => {
        // Fallback to manual reads on cloud/undo events
      },
    });

    const subPeriod = liveQuery(async () => {
      const rec = await periodDatabase.state.get('local');
      return rec?.value;
    }).subscribe({
      next: () => {
        if (!alive) return;
        void periodRepository.load().then(p => {
          if (alive) setPeriodData(p);
        }).catch(() => {});
      },
      error: () => {},
    });

    window.addEventListener(cloudChanged, readAll);
    window.addEventListener(todoUndoChangedEvent, readAll);

    return () => {
      alive = false;
      subMain.unsubscribe();
      subPeriod.unsubscribe();
      window.removeEventListener(cloudChanged, readAll);
      window.removeEventListener(todoUndoChangedEvent, readAll);
    };
  }, [restoreEpoch]);

  return useMemo(
    () =>
      buildWorldSummary({
        todos,
        anniversaries,
        periodData,
        today,
        isPairedSpace,
      }),
    [todos, anniversaries, periodData, today, isPairedSpace],
  );
}
