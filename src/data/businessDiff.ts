import { mergeBackup, type Backup, type BackupRecords } from './backupModel';
import type { SyncConflict } from './cloudTypes';
import { database } from './localDatabase';
import { periodDatabase } from './periodDatabase';
import { validPeriodData } from '../features/period/repository';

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

function formatPeriodSpan(item: { start?: string; end?: string }) {
  return `${item.start ?? '?'} ~ ${item.end ?? '进行中'}`;
}

function summarizeRecord(kind: SyncConflict['kind'], value: object | null): string {
  if (!value) return '已删除或不存在';
  if (kind === 'periods' && Array.isArray(value)) {
    const items = value as Array<{ start?: string; end?: string }>;
    if (!items.length) return '暂无经期记录';
    const recent = items.slice(-2).map(formatPeriodSpan).join('、');
    return `共 ${items.length} 段经期（含 ${recent}）`;
  }
  const d = asDict(value);
  if (!d) return '记录内容';
  if (kind === 'todo') return `「${textOf(d.text)}」（${d.unscheduled ? '无日期' : textOf(d.date)} · ${d.completed ? '已完成' : '未完成'}）`;
  if (kind === 'category') return `分类「${textOf(d.name)}」`;
  if (kind === 'anniversary') return `「${textOf(d.name)}」（${textOf(d.date)} · ${textOf(d.theme, '生活')}）`;
  if (kind === 'day') return `${textOf(d.date)}（流量：${textOf(d.flow)}，心情：${textOf(d.mood)}）`;
  if (kind === 'cycle') return `默认周期 ${textOf(d.cycleLength)} 天 / 经期 ${textOf(d.periodLength)} 天`;
  return '记录内容';
}

function diffPeriods(cloudRaw: object, localRaw: object): string[] {
  const cloud = Array.isArray(cloudRaw) ? (cloudRaw as Array<{ start?: string; end?: string }>) : [];
  const local = Array.isArray(localRaw) ? (localRaw as Array<{ start?: string; end?: string }>) : [];
  const cloudSpans = new Set(cloud.map(formatPeriodSpan));
  const localSpans = new Set(local.map(formatPeriodSpan));
  const added = [...localSpans].filter(span => !cloudSpans.has(span));
  const removed = [...cloudSpans].filter(span => !localSpans.has(span));
  const lines: string[] = [];
  if (added.length) lines.push(`本机新增或调整：${added.join('、')}`);
  if (removed.length) lines.push(`云端原有：${removed.join('、')}`);
  if (!lines.length && cloud.length !== local.length) {
    lines.push(`云端 ${cloud.length} 段经期 → 本机 ${local.length} 段经期`);
  }
  return lines;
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
    lines.push(...diffPeriods(conflict.latest, conflict.attempted));
    if (!lines.length) lines.push('另有经期内部字段变化，可展开下方原始 JSON 查看详情。');
    return { shared, lines };
  }
  const local = asDict(conflict.attempted);
  const cloud = asDict(conflict.latest);
  if (local && cloud) {
    if (conflict.kind === 'todo') {
      pushFieldDiff(lines, '内容', textOf(cloud.text), textOf(local.text));
      pushFieldDiff(lines, '日期', cloud.unscheduled ? '无日期' : textOf(cloud.date), local.unscheduled ? '无日期' : textOf(local.date));
      pushFieldDiff(lines, '时间', textOf(cloud.time, '全天'), textOf(local.time, '全天'));
      pushFieldDiff(lines, '状态', cloud.completed ? '已完成' : '未完成', local.completed ? '已完成' : '未完成');
      pushFieldDiff(lines, '收藏', cloud.favorite ? '已收藏' : '未收藏', local.favorite ? '已收藏' : '未收藏');
      if (cloud.categoryId !== local.categoryId) lines.push('所属分类发生了变更');
    } else if (conflict.kind === 'category') {
      pushFieldDiff(lines, '名称', textOf(cloud.name), textOf(local.name));
    } else if (conflict.kind === 'anniversary') {
      pushFieldDiff(lines, '名称', textOf(cloud.name), textOf(local.name));
      pushFieldDiff(lines, '日期', textOf(cloud.date), textOf(local.date));
      pushFieldDiff(lines, '主题', textOf(cloud.theme, '生活'), textOf(local.theme, '生活'));
      pushFieldDiff(lines, '历法', cloud.calendar === 'lunar' ? '农历' : '公历', local.calendar === 'lunar' ? '农历' : '公历');
      pushFieldDiff(lines, '计时方式', cloud.timingMode === 'cumulative' ? '正计时' : '倒计时', local.timingMode === 'cumulative' ? '正计时' : '倒计时');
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
    lines.push('另有其他字段变化，可展开下方原始 JSON 查看详情。');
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
  periodConflicts: number;
};

// Strictly read-only preview using 'r' IndexedDB transactions; never repairs, rolls back, or writes outbox.
export async function previewBackupImpact(backup: Backup): Promise<BackupImpactPreview | undefined> {
  const [journal, periodRecord] = await periodDatabase.transaction('r', periodDatabase.state, () =>
    periodDatabase.state.bulkGet(['restore-journal', 'local']),
  );
  if (journal) return undefined;

  const [todos, categories, anniversaries] = await database.transaction(
    'r',
    database.todos,
    database.categories,
    database.anniversaries,
    () => Promise.all([
      database.todos.orderBy('createdAt').toArray(),
      database.categories.orderBy('createdAt').toArray(),
      database.anniversaries.orderBy('createdAt').toArray(),
    ]),
  );

  const localPeriod = validPeriodData(periodRecord?.value) ? periodRecord.value : null;
  const localRecords: BackupRecords = {
    todos: todos.filter((row): row is typeof row & { id: number } => typeof row.id === 'number'),
    categories,
    anniversaries: anniversaries.filter((row): row is typeof row & { id: number } => typeof row.id === 'number'),
    period: localPeriod,
  };
  const merged = mergeBackup(localRecords, backup.records);

  return {
    currentTodos: localRecords.todos.length,
    currentCategories: localRecords.categories.length,
    currentAnniversaries: localRecords.anniversaries.length,
    currentPeriods: localPeriod?.periods.length ?? 0,
    newTodos: Math.max(0, merged.records.todos.length - localRecords.todos.length),
    newCategories: Math.max(0, merged.records.categories.length - localRecords.categories.length),
    newAnniversaries: Math.max(0, merged.records.anniversaries.length - localRecords.anniversaries.length),
    newPeriods: Math.max(0, (merged.records.period?.periods.length ?? 0) - (localPeriod?.periods.length ?? 0)),
    periodConflicts: merged.periodConflicts,
  };
}
