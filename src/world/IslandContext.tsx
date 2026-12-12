import { createContext, useState, type ReactNode } from 'react';
import type { WorldZone } from './types';

export type Journal = { date: string; tasks: { text: string; completed: boolean }[] };
type IslandState = {
  zone: WorldZone | null;
  ready: boolean;
  setReady: (value: boolean) => void;
  cards?: string[];
  setCards: (cards: string[]) => void;
  journal?: Journal;
  setJournal: (value: Journal) => void;
};

export const IslandContext = createContext<IslandState | null>(null);

export function IslandProvider({ zone, children }: { zone: WorldZone | null; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cards, setCards] = useState<string[]>();
  const [journal, setJournal] = useState<Journal>();
  return (
    <IslandContext.Provider value={{ zone, cards, setCards, ready, setReady, journal, setJournal }}>
      {children}
    </IslandContext.Provider>
  );
}
