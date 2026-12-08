import type { ReactNode } from 'react';
import { AnniversaryArchStage } from './AnniversaryArchStage';
import { PeriodPlantStage } from './PeriodPlantStage';
import { TodoBookStage } from './TodoBookStage';
import type { WorldSummary, WorldZone, WorldZoneOriginRect } from './types';
import './world-workspaces.css';

export function WorldFocusShell({
  zone,
  originRect = null,
  onClosingStart,
  onBackHome,
  registerBackHandler,
  children,
}: {
  zone: WorldZone;
  summary: WorldSummary;
  originRect?: WorldZoneOriginRect | null;
  onClosingStart?: () => void;
  onBackHome: () => void;
  registerBackHandler?: (handler: (() => void) | null) => void;
  children: ReactNode;
}) {
  if (zone === 'todo') {
    return (
      <TodoBookStage
        originRect={originRect}
        onClosingStart={onClosingStart}
        onBackHome={onBackHome}
        registerBackHandler={registerBackHandler}
      >
        {children}
      </TodoBookStage>
    );
  }

  if (zone === 'anniversary') {
    return (
      <AnniversaryArchStage
        originRect={originRect}
        onClosingStart={onClosingStart}
        onBackHome={onBackHome}
        registerBackHandler={registerBackHandler}
      >
        {children}
      </AnniversaryArchStage>
    );
  }

  if (zone === 'period') {
    return (
      <PeriodPlantStage
        originRect={originRect}
        onClosingStart={onClosingStart}
        onBackHome={onBackHome}
        registerBackHandler={registerBackHandler}
      >
        {children}
      </PeriodPlantStage>
    );
  }

  return (
    <div className={`world-focus-shell world-focus-shell--${zone}`}>
      <div className={`world-workspace world-workspace--${zone} world-workspace--flat`}>
        {children}
      </div>
    </div>
  );
}
