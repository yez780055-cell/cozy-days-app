import assert from 'node:assert/strict';

export function mirrorPlan(manifest, plan) {
  assert.equal(plan.shell, 3);
  assert.ok(Number.isSafeInteger(plan.web) && plan.web >= 2);
  const objects = new Map();
  for (const file of manifest.files) {
    assert.match(file.sha256, /^[a-f0-9]{64}$/);
    assert.ok(Number.isSafeInteger(file.bytes) && file.bytes >= 0);
    const name = `file-${file.sha256}`;
    if (objects.has(name)) assert.equal(objects.get(name).bytes, file.bytes, 'Conflicting hash sizes');
    objects.set(name, { name, key: `objects/${name}`, bytes: file.bytes, object: true });
  }
  return [...objects.values(), ...['web-manifest.json', 'web-manifest.sig', 'latest.json', 'provenance.json']
    .map(name => ({ name, key: `shell-3/web-${plan.web}/${name}`, object: false }))];
}

export function feedDecision(previous, next) {
  assert.equal(next.schema, 1); assert.equal(next.shell, 3);
  assert.ok(Number.isSafeInteger(next.web) && next.web >= 2);
  assert.equal(next.objectLayout, 'sha256-v1');
  if (!previous) return 'create';
  assert.equal(previous.schema, 1); assert.equal(previous.shell, next.shell);
  assert.ok(Number.isSafeInteger(previous.web) && previous.web >= 2);
  assert.ok(previous.web <= next.web, 'Active feed cannot move backwards');
  if (previous.web === next.web) {
    for (const key of ['bytes', 'sha256', 'objectLayout'])
      assert.equal(previous[key], next[key], 'Active revision identity differs');
    return 'reuse';
  }
  return 'advance';
}

export async function synchronize(items, { mode, inspect, upload, copy, legacyPrefixes = [],
  maxNewBytes = 16 * 1024 * 1024, maxMetadataBytes = 64 * 1024,
  maxCopyBytes = 48 * 1024 * 1024, readConcurrency = 4, beforeWrite = async () => {} }, stats) {
  Object.assign(stats, { uploadedObjects: 0, uploadedObjectBytes: 0, uploadedMetadata: 0, uploadedMetadataBytes: 0,
    reusedObjects: 0, reusedObjectBytes: 0, copiedObjects: 0, copiedObjectBytes: 0, reusedMetadata: 0 });
  // Validate the entire allowlist before network access or any mutation.
  for (const item of items) {
    assert.ok(item.object ? /^objects\/file-[a-f0-9]{64}$/.test(item.key)
      : /^shell-3\/web-[1-9][0-9]*\/(web-manifest\.json|web-manifest\.sig|latest\.json|provenance\.json)$/.test(item.key));
    assert.equal(item.data.length, item.bytes);
  }
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Math.max(1, Math.min(readConcurrency, items.length));
  await Promise.all(Array.from({ length: workers }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      const item = items[idx];
      if (await inspect(item.key, item.data, mode === 'upload')) {
        results[idx] = { reused: true, item };
        continue;
      }
      assert.equal(mode, 'upload', 'Missing object in verification mode');
      let source;
      if (item.object) for (const prefix of legacyPrefixes) {
        assert.match(prefix, /^shell-3\/web-[1-9][0-9]*\/$/);
        if (await inspect(prefix + item.name, item.data, true)) { source = prefix + item.name; break; }
      }
      results[idx] = { reused: false, item, source };
    }
  }));
  const pending = [];
  for (const entry of results) {
    if (entry.reused) {
      if (entry.item.object) { stats.reusedObjects++; stats.reusedObjectBytes += entry.item.bytes; }
      else stats.reusedMetadata++;
    } else {
      pending.push({ item: entry.item, source: entry.source });
    }
  }
  const total = predicate => pending.filter(predicate).reduce((n, p) => n + p.item.bytes, 0);
  stats.preflight = { newObjectBytes: total(p => p.item.object && !p.source),
    metadataBytes: total(p => !p.item.object), copyBytes: total(p => !!p.source), writes: pending.length };
  assert.ok(stats.preflight.newObjectBytes <= maxNewBytes, 'New object storage/upload budget exceeded');
  assert.ok(stats.preflight.metadataBytes <= maxMetadataBytes, 'Metadata budget exceeded');
  assert.ok(stats.preflight.copyBytes <= maxCopyBytes, 'Server copy/storage budget exceeded');
  await beforeWrite(pending, stats.preflight);
  for (const { item, source } of pending) {
    if (source) {
      await copy(source, item.key); stats.copiedObjects++; stats.copiedObjectBytes += item.bytes;
    } else {
      await upload(item);
      if (item.object) { stats.uploadedObjects++; stats.uploadedObjectBytes += item.bytes; }
      else { stats.uploadedMetadata++; stats.uploadedMetadataBytes += item.bytes; }
    }
    await inspect(item.key, item.data, false);
  }
  return stats;
}
