import { useContext, useEffect, useRef, useState, type ComponentProps } from 'react';
import { World25dStage } from './World25dStage';
import { IslandContext } from './IslandContext';
import { resolveTimeTheme, useWorldPreferences } from './worldPreferences';
import type { createIsland } from './island';
import './island.css';

export function IslandStage(props: ComponentProps<typeof World25dStage>) {
  const { summary, onSelectZone } = props;
  const { ready, setReady, zone, journal, cards } = useContext(IslandContext)!;
  const theme = resolveTimeTheme(useWorldPreferences().lighting);
  const [lit, setLit] = useState(true);
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createIsland>>();
  useEffect(() => {
    let active = true;
    const fail = () => {
      if (active) {
        setFailed(true);
        setReady(false);
      }
    };
    import('./island')
      .then(({ createIsland }) => {
        if (!active) return;
        scene.current = createIsland(root.current!, fail);
        setReady(true);
      })
      .catch(fail);
    return () => {
      active = false;
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [setReady]);
  useEffect(() => {
    if (ready) scene.current?.update(zone, summary, journal, lit, theme === 'evening', cards);
    else if (failed) scene.current?.dispose();
  }, [ready, failed, zone, summary, journal, lit, theme, cards]);

  if (failed) return <World25dStage {...props} />;
  const featured = summary.anniversary.featured;
  return (
    <div ref={root} className={`island-sky ${theme}`}>
      <canvas aria-hidden="true" />
      {ready && !zone && (
        <div className="island-objects">
          <button
            data-object="todo"
            aria-label={`进入待办手账，今日已完成 ${summary.todo.done} / ${summary.todo.total}`}
            onClick={() => onSelectZone('todo')}
          >
            <span>
              手账 · {summary.todo.done}/{summary.todo.total}
            </span>
          </button>
          <button
            data-object="anniversary"
            aria-label={`进入纪念日拱门${featured ? '，' + featured.name + ' ' + featured.days + '天' : ''}`}
            onClick={() => onSelectZone('anniversary')}
          >
            <span>纪念日</span>
          </button>
          <button
            data-object="period"
            aria-label={`进入生理期植物翻牌，${summary.period.countdownText}`}
            onClick={() => onSelectZone('period')}
          >
            <span>周期</span>
          </button>
          <button data-object="lamp" aria-label="桌灯" aria-pressed={lit} onClick={() => setLit(!lit)} />
        </div>
      )}
    </div>
  );
}
