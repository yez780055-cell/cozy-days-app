import { createContext, useState, type ReactNode } from 'react';
import type { WorldZone } from './types';

export const DESK_RETURN_MS = 880;

type IslandState = {
  zone: WorldZone | null;
  ready: boolean;
  setReady: (value: boolean) => void;
  settled: boolean;
  setSettled: (value: boolean) => void;
  date?: string;
  setDate: (date: string) => void;
};

export const IslandContext = createContext<IslandState | null>(null);

export function IslandProvider({ zone, children }: { zone: WorldZone | null; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settled, setSettled] = useState(false);
  const [date, setDate] = useState<string>();
  return (
    <IslandContext.Provider value={{ zone, ready, setReady, settled, setSettled, date, setDate }}>
      {children}
    </IslandContext.Provider>
  );
}
