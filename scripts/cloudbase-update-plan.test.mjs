import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mirrorPlan, synchronize, feedDecision } from './cloudbase-update-plan.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
function release(web, files) {
  const payloads = new Map(files.map(([path, content]) => [path, Buffer.from(content)]));
  const manifest = { files: [...payloads].map(([path, bytes]) => ({ path, sha256: hash(bytes), bytes: bytes.length })) };
  const items = mirrorPlan(manifest, { shell: 3, web }).map(item => {
    const data = item.object ? [...payloads.values()].find(bytes => `file-${hash(bytes)}` === item.name)
      : Buffer.from(`${web}:${item.name}`);
    return { ...item, data, bytes: data.length };
  });
  return { items, manifest };
}
function cloud(store = new Map()) {
  const uploads = [], copies = [];
  return { store, uploads, copies, mode: 'upload',
    inspect: async (key, expected, missing) => {
      if (!store.has(key)) { assert.ok(missing, `Missing ${key}`); return false; }
      assert.equal(hash(store.get(key)), hash(expected), `Remote mismatch ${key}`); return true;
    },
    upload: async item => { assert.ok(!store.has(item.key)); store.set(item.key, item.data); uploads.push(item); },
    copy: async (source, target) => { assert.ok(!store.has(target)); store.set(target, store.get(source)); copies.push(target); },
  };
}

test('shared hashes deduplicate across paths and versions; same version retry uploads zero', async () => {
  const remote = cloud();
  const v1 = release(14, [['index.html', 'html'], ['assets/a', 'font'], ['assets/alias', 'font']]);
  const first = await synchronize(v1.items, remote, {});
  assert.equal(first.uploadedObjects, 2);
  assert.equal(first.uploadedObjectBytes, 8);
  const again = await synchronize(v1.items, remote, {});
  assert.equal(again.uploadedObjects + again.uploadedMetadata, 0);
  const v2 = release(15, [['index.html', 'html'], ['assets/a', 'font'], ['assets/new', 'new-code']]);
  const second = await synchronize(v2.items, remote, {});
  assert.equal(second.uploadedObjects, 1); assert.equal(second.uploadedObjectBytes, 8);
  assert.equal(second.reusedObjects, 2); assert.equal(second.uploadedMetadata, 4);
  assert.ok(remote.uploads.every(item => !item.key.endsWith('.cozyupdate')));
  assert.ok(remote.uploads.every(item => !/^shell-3\/latest/.test(item.key)));
});

test('first pool migration copies verified legacy bytes server-side without uploading object data', async () => {
  const { items } = release(14, [['index.html', 'html'], ['assets/font', 'large-unchanged-font']]);
  const remote = cloud();
  for (const item of items.filter(item => item.object)) remote.store.set('shell-3/web-13/' + item.name, item.data);
  const stats = await synchronize(items, { ...remote, legacyPrefixes: ['shell-3/web-13/'] }, {});
  assert.equal(stats.copiedObjects, 2); assert.equal(stats.uploadedObjectBytes, 0);
  assert.equal(remote.uploads.length, 4);
});

test('existing hash mismatch or unapproved full-package item fails before any write', async () => {
  const { items } = release(14, [['index.html', 'html']]);
  const remote = cloud(new Map([[items[0].key, Buffer.from('corrupt')]]));
  await assert.rejects(synchronize(items, remote, {}), /Remote mismatch/);
  assert.equal(remote.uploads.length + remote.copies.length, 0);
  await assert.rejects(synchronize([{ ...items[0], key: 'shell-3/web-14/Cozy-Days-Web-3-14.cozyupdate' }], cloud(), {}));
});

test('malformed hashes and conflicting lengths are rejected by the plan', () => {
  assert.throws(() => mirrorPlan({ files: [{ sha256: '../escape', bytes: 1 }] }, { shell: 3, web: 14 }));
  const sha256 = 'a'.repeat(64);
  assert.throws(() => mirrorPlan({ files: [{ sha256, bytes: 1 }, { sha256, bytes: 2 }] }, { shell: 3, web: 14 }));
});

test('resource preflight stops all writes even when a large missing object appears last', async () => {
  const {items} = release(17, [['index.html', 'small'], ['assets/new', 'large-new-code']]);
  const remote = cloud();
  await assert.rejects(synchronize(items, {...remote, maxNewBytes: 5}, {}), /budget/);
  assert.equal(remote.uploads.length + remote.copies.length, 0);
});
test('feed activation is monotonic and the same revision cannot change identity', () => {
  const next = {schema: 1, shell: 3, web: 17, bytes: 135, sha256: 'a'.repeat(64), objectLayout: 'sha256-v1'};
  assert.equal(feedDecision(null, next), 'create');
  assert.equal(feedDecision({...next, web: 16}, next), 'advance');
  assert.equal(feedDecision(next, next), 'reuse');
  assert.throws(() => feedDecision({...next, web: 18}, next), /backwards/);
  assert.throws(() => feedDecision({...next, sha256: 'b'.repeat(64)}, next), /identity/);
  assert.throws(() => feedDecision({...next, shell: 4}, next));
});
