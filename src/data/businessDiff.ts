import type { Backup } from './backupModel';
import type { SyncConflict } from './cloudTypes';
import { anniversaryRepository, categoryRepository, todoRepository } from './database';
import { periodRepository } from '../features/period/repository';

export type ConflictDiffView = {
  shared: boolean;
  lines: string[];
};

type Dict = Record<string, unknown>;

function asDict(value: object | null): Dict | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Dict) : null;
}

function textOf(value: unknown, empty = '无'): string {
  if (value === undefined || value === null || value === '') return empty;
  if (typeof value === 'boolean') return value ? '是' : '否';
  if (Array.isArray(value)) return value.length ? value.join('、') : empty;
  return String(value);
}

function pushFieldDiff(lines: string[], label: string, cloudVal: string, localVal: string) {
  if (cloudVal !== localVal) lines.push(`${label}：云端「${cloudVal}」 → 本机「${localVal}」`);
}

function summarizeRecord(kind: SyncConflict['kind'], value: object | null): string {
  if (!value) return '已删除或不存在';
  if (kind === 'periods' && Array.isArray(value)) {
    const items = value as Array<{ start?: string; end?: string }>;
    return items.length ? `共 ${items.length} 段经期（最近 ${items[items.length - 1]?.start ?? ''}）` : '暂无经期记录';
  }
  const d = asDict(value);
  if (!d) return '记录内容';
  if (kind === 'todo') return `「${textOf(d.text)}」（${textOf(d.date)} · ${d.completed ? '已完成' : '未完成'}）`;
  if (kind === 'category') return `分类「${textOf(d.name)}」`;
  if (kind === 'anniversary') return `「${textOf(d.name)}」（${textOf(d.date)} · ${textOf(d.theme, '生活')}）`;
  if (kind === 'day') return `${textOf(d.date)}（流量：${textOf(d.flow)}，心情：${textOf(d.mood)}）`;
  if (kind === 'cycle') return `默认周期 ${textOf(d.cycleLength)} 天 / 经期 ${textOf(d.periodLength)} 天`;
  return '记录内容';
}

export function describeConflictDiff(conflict: SyncConflict): ConflictDiffView {
  const shared = conflict.kind === 'anniversary' || conflict.kind === 'periods' || conflict.kind === 'day' || conflict.kind === 'cycle';
  const lines: string[] = [];
  if (conflict.attempted === null) {
    lines.push(`本机操作：删除了这条记录`);
    lines.push(`云端当前：${summarizeRecord(conflict.kind, conflict.latest)}`);
    return { shared, lines };
  }
  if (conflict.latest === null) {
    lines.push(`云端当前：记录已不存在或已被删除`);
    lines.push(`本机副本：${summarizeRecord(conflict.kind, conflict.attempted)}`);
    return { shared, lines };
  }
  if (conflict.kind === 'periods') {
    lines.push(`云端当前：${summarizeRecord('periods', conflict.latest)}`);
    lines.push(`本机副本：${summarizeRecord('periods', conflict.attempted)}`);
    return { shared, lines };
  }
  const local = asDict(conflict.attempted);
  const cloud = asDict(conflict.latest);
  if (local && cloud) {
    if (conflict.kind === 'todo') {
      pushFieldDiff(lines, '内容', textOf(cloud.text), textOf(local.text));
      pushFieldDiff(lines, '日期', textOf(cloud.date), textOf(local.date));
      pushFieldDiff(lines, '时间', textOf(cloud.time, '全天'), textOf(local.time, '全天'));
      pushFieldDiff(lines, '状态', cloud.completed ? '已完成' : '未完成', local.completed ? '已完成' : '未完成');
      pushFieldDiff(lines, '收藏', cloud.favorite ? '已收藏' : '未收藏', local.favorite ? '已收藏' : '未收藏');
    } else if (conflict.kind === 'category') {
      pushFieldDiff(lines, '名称', textOf(cloud.name), textOf(local.name));
    } else if (conflict.kind === 'anniversary') {
      pushFieldDiff(lines, '名称', textOf(cloud.name), textOf(local.name));
      pushFieldDiff(lines, '日期', textOf(cloud.date), textOf(local.date));
      pushFieldDiff(lines, '主题', textOf(cloud.theme, '生活'), textOf(local.theme, '生活'));
      pushFieldDiff(lines, '每年重复', cloud.yearly ? '是' : '否', local.yearly ? '是' : '否');
      pushFieldDiff(lines, '备注', textOf(cloud.note), textOf(local.note));
      const cloudImg = cloud.backgroundImage ? '已设置' : '无';
      const localImg = local.backgroundImage ? '已设置' : '无';
      if (cloudImg !== localImg || cloud.backgroundImage !== local.backgroundImage) {
        lines.push(`背景图片：云端「${cloudImg}」 → 本机「${localImg}」`);
      }
    } else if (conflict.kind === 'day') {
      pushFieldDiff(lines, '流量', textOf(cloud.flow), textOf(local.flow));
      pushFieldDiff(lines, '心情', textOf(cloud.mood), textOf(local.mood));
      pushFieldDiff(lines, '身体状况', textOf(cloud.symptoms), textOf(local.symptoms));
    } else if (conflict.kind === 'cycle') {
      pushFieldDiff(lines, '默认周期长度', `${textOf(cloud.cycleLength)} 天`, `${textOf(local.cycleLength)} 天`);
      pushFieldDiff(lines, '默认经期长度', `${textOf(cloud.periodLength)} 天`, `${textOf(local.periodLength)} 天`);
    }
  }
  if (!lines.length) {
    lines.push(`云端当前：${summarizeRecord(conflict.kind, conflict.latest)}`);
    lines.push(`本机副本：${summarizeRecord(conflict.kind, conflict.attempted)}`);
  }
  return { shared, lines };
}

export type BackupImpactPreview = {
  currentTodos: number;
  currentCategories: number;
  currentAnniversaries: number;
  currentPeriods: number;
  newTodos: number;
  newCategories: number;
  newAnniversaries: number;
  newPeriods: number;
};

export async function previewBackupImpact(backup: Backup): Promise<BackupImpactPreview> {
  const [todos, categories, anniversaries, period] = await Promise.all([
    todoRepository.all(),
    categoryRepository.all(),
    anniversaryRepository.all(),
    periodRepository.load(),
  ]);
  const todoIds = new Set(todos.map(item => item.id).filter((id): id is number => id !== undefined));
  const categoryIds = new Set(categories.map(item => item.id));
  const categoryKeys = new Set(categories.map(item => item.key));
  const annIds = new Set(anniversaries.map(item => item.id).filter((id): id is number => id !== undefined));
  const periodIds = new Set(period.periods.map(item => item.id));

  return {
    currentTodos: todos.length,
    currentCategories: categories.length,
    currentAnniversaries: anniversaries.length,
    currentPeriods: period.periods.length,
    newTodos: backup.records.todos.filter(item => item.id === undefined || !todoIds.has(item.id)).length,
    newCategories: backup.records.categories.filter(item => !categoryIds.has(item.id) && !categoryKeys.has(item.key)).length,
    newAnniversaries: backup.records.anniversaries.filter(item => item.id === undefined || !annIds.has(item.id)).length,
    newPeriods: (backup.records.period?.periods ?? []).filter(item => !periodIds.has(item.id)).length,
  };
}
