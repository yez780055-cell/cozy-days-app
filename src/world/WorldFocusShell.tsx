import type { ReactNode } from 'react';
import { ArrowLeft, BookOpen, Flower2, Image as ImageIcon } from 'lucide-react';
import { WorldStage } from './WorldStage';
import type { WorldSummary, WorldZone } from './types';
import './world-workspaces.css';

const FOCUS_META: Record<
  WorldZone,
  { title: string; subtitle: (s: WorldSummary) => string; Icon: typeof BookOpen }
> = {
  todo: {
    title: '书桌手账本',
    subtitle: s =>
      s.todo.total > 0
        ? `今日 ${s.todo.done}/${s.todo.total}${s.todo.overdue > 0 ? ` · 另有 ${s.todo.overdue} 件待补完` : ''}`
        : '今日待办空白页',
    Icon: BookOpen,
  },
  anniversary: {
    title: '记忆拱门相册',
    subtitle: s =>
      s.anniversary.featured
        ? `${s.anniversary.featured.name} · ${s.anniversary.featured.days === 0 ? '今天' : `${s.anniversary.featured.days} 天后`}`
        : `已收藏 ${s.anniversary.count} 个纪念日`,
    Icon: ImageIcon,
  },
  period: {
    title: '植物翻牌日历',
    subtitle: s =>
      s.period.hasData && s.period.cycleDay !== undefined
        ? `周期第 ${s.period.cycleDay} 天 · ${s.period.countdownText}`
        : '记录每一次花期与状态',
    Icon: Flower2,
  },
};

export function WorldFocusShell({
  zone,
  summary,
  onBackHome,
  onSwitchZone,
  children,
}: {
  zone: WorldZone;
  summary: WorldSummary;
  onBackHome: () => void;
  onSwitchZone: (next: WorldZone) => void;
  children: ReactNode;
}) {
  const meta = FOCUS_META[zone];
  const Icon = meta.Icon;

  return (
    <div className={`world-focus-shell world-focus-shell--${zone}`}>
      {/* Live Zoomed-In 3D Object Hero Viewport */}
      <div className="world-focus-hero">
        <div className="world-focus-overlay-top">
          <button
            type="button"
            className="world-focus-back"
            aria-label="回到微缩生态岛"
            onClick={onBackHome}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>回到生态岛</span>
          </button>
          <div className="world-focus-pill" aria-live="polite">
            <Icon size={13} aria-hidden="true" />
            <span>{meta.title}</span>
            <em>{meta.subtitle(summary)}</em>
          </div>
        </div>

        <WorldStage
          summary={summary}
          focus={zone}
          compact
          onSelectZone={onSwitchZone}
        />
      </div>

      {/* Craft-Styled In-World Workspace Surface */}
      <div className={`world-workspace world-workspace--${zone}`}>
        {children}
      </div>
    </div>
  );
}
