import { equalValue, type CloudKind, type CloudValue } from './cloudTypes';

export type MergeOutcome =
  | { merged: true; value: Record<string, unknown>; localFields: string[]; remoteFields: string[] }
  | { merged: false; conflictFields: string[] };

const mergeableKinds = new Set<CloudKind>(['todo', 'category', 'anniversary', 'day', 'cycle']);
const anniversaryCalendarGroup = new Set(['date', 'calendar', 'lunarDate', 'timingMode', 'yearly', 'specialDays']);
const immutableKeys = new Set(['id', 'createdAt']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function equalField(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left === undefined || right === undefined) return false;
  if (left === null || right === null) return false;
  if (typeof left !== typeof right) return false;
  if (typeof left === 'object') {
    return equalValue(left as CloudValue, right as CloudValue);
  }
  return false;
}

function cloneField<T>(value: T): T {
  return value !== null && typeof value === 'object' ? structuredClone(value) : value;
}

function setOwnProperty(target: Record<string, unknown>, key: string, value: unknown) {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

/**
 * Field-level three-way merge using the last synced server record (`base`) as
 * common ancestor. Preserves unknown fields and original IDs. Returns
 * `merged: false` whenever any field (or coupled calendar group) has divergent
 * concurrent edits, or when creation/deletion/array-level records are involved.
 */
export function mergeThreeWay(
  kind: CloudKind,
  base: CloudValue,
  local: CloudValue,
  remote: CloudValue,
): MergeOutcome {
  if (!mergeableKinds.has(kind)) return { merged: false, conflictFields: ['*'] };
  if (!isPlainObject(base) || !isPlainObject(local) || !isPlainObject(remote)) {
    return { merged: false, conflictFields: ['*'] };
  }

  // Immutable identity fields must agree across all three snapshots.
  for (const key of immutableKeys) {
    if ((key in base || key in local || key in remote)
      && (!equalField(base[key], local[key]) || !equalField(base[key], remote[key]))) {
      return { merged: false, conflictFields: [key] };
    }
  }
  if (kind === 'day' && (base.date !== local.date || base.date !== remote.date)) {
    return { merged: false, conflictFields: ['date'] };
  }

  const keys = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)]);
  const merged: Record<string, unknown> = {};
  const localFields: string[] = [];
  const remoteFields: string[] = [];
  const conflictFields: string[] = [];

  for (const key of keys) {
    const hasBase = Object.prototype.hasOwnProperty.call(base, key);
    const hasLocal = Object.prototype.hasOwnProperty.call(local, key);
    const hasRemote = Object.prototype.hasOwnProperty.call(remote, key);
    const baseVal = hasBase ? base[key] : undefined;
    const localVal = hasLocal ? local[key] : undefined;
    const remoteVal = hasRemote ? remote[key] : undefined;

    if (key === 'updatedAt' && typeof localVal === 'number' && typeof remoteVal === 'number') {
      setOwnProperty(merged, key, Math.max(localVal, remoteVal));
      continue;
    }

    const localChanged = hasBase !== hasLocal || !equalField(baseVal, localVal);
    const remoteChanged = hasBase !== hasRemote || !equalField(baseVal, remoteVal);

    if (localChanged && remoteChanged) {
      if (hasLocal === hasRemote && equalField(localVal, remoteVal)) {
        if (hasRemote) setOwnProperty(merged, key, cloneField(remoteVal));
      } else {
        conflictFields.push(key);
      }
      continue;
    }

    if (localChanged) {
      localFields.push(key);
      if (hasLocal) setOwnProperty(merged, key, cloneField(localVal));
      continue;
    }

    if (remoteChanged) {
      remoteFields.push(key);
      if (hasRemote) setOwnProperty(merged, key, cloneField(remoteVal));
      continue;
    }

    if (hasRemote) setOwnProperty(merged, key, cloneField(remoteVal));
  }

  // Coupled calendar fields in anniversaries must not be split across edits.
  if (kind === 'anniversary') {
    const localTouchedCalendar = localFields.some(field => anniversaryCalendarGroup.has(field));
    const remoteTouchedCalendar = remoteFields.some(field => anniversaryCalendarGroup.has(field));
    if (localTouchedCalendar && remoteTouchedCalendar) {
      conflictFields.push('calendar');
    }
  }

  // Category name & key are coupled (normalized uniqueness key).
  if (kind === 'category') {
    const localTouchedName = localFields.includes('name') || localFields.includes('key');
    const remoteTouchedName = remoteFields.includes('name') || remoteFields.includes('key');
    if (localTouchedName && remoteTouchedName) {
      conflictFields.push('name');
    }
  }

  if (conflictFields.length > 0) {
    return { merged: false, conflictFields };
  }

  return { merged: true, value: merged, localFields, remoteFields };
}
