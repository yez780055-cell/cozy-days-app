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

export async function synchronize(items, { mode, inspect, upload, copy, legacyPrefixes = [] }, stats) {
  Object.assign(stats, { uploadedObjects: 0, uploadedObjectBytes: 0, uploadedMetadata: 0, uploadedMetadataBytes: 0,
    reusedObjects: 0, reusedObjectBytes: 0, copiedObjects: 0, copiedObjectBytes: 0, reusedMetadata: 0 });
  for (const item of items) {
    // No directory enumeration: full packages cannot enter this allowlist.
    assert.ok(item.object ? /^objects\/file-[a-f0-9]{64}$/.test(item.key)
      : /^shell-3\/web-[1-9][0-9]*\/(web-manifest\.json|web-manifest\.sig|latest\.json|provenance\.json)$/.test(item.key));
    assert.equal(item.data.length, item.bytes);
    if (await inspect(item.key, item.data, mode === 'upload')) {
      if (item.object) { stats.reusedObjects++; stats.reusedObjectBytes += item.bytes; }
      else stats.reusedMetadata++;
      continue;
    }
    assert.equal(mode, 'upload', 'Missing object in verification mode');
    let copied = false;
    if (item.object) for (const prefix of legacyPrefixes) {
      assert.match(prefix, /^shell-3\/web-[1-9][0-9]*\/$/);
      if (await inspect(prefix + item.name, item.data, true)) {
        await copy(prefix + item.name, item.key);
        stats.copiedObjects++; stats.copiedObjectBytes += item.bytes;
        copied = true; break;
      }
    }
    if (!copied) {
      await upload(item);
      if (item.object) { stats.uploadedObjects++; stats.uploadedObjectBytes += item.bytes; }
      else { stats.uploadedMetadata++; stats.uploadedMetadataBytes += item.bytes; }
    }
    await inspect(item.key, item.data, false);
  }
  return stats;
}
