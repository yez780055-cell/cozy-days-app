import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { verifyRelease } from './android-web-auto.mjs';

// Fixed destination: credentials cannot redirect signed assets to another environment.
const env = 'vicarious-cardinal-d6c5m0ec4d9c0';
const bucket = 'cozy-days-updates';
const root = `https://${env}.api.tcloudbasegateway.com/v1/storages/object/public/${bucket}/`;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const [mode, directory] = process.argv.slice(2);
assert.ok(['verify', 'upload'].includes(mode) && directory, 'Expected verify|upload <version-directory>');
const dir = resolve(directory);
const plan = JSON.parse(readFileSync(join(dir, 'provenance.json')));
// This first migration batch mirrors shell 3 only. A new APK shell needs separately approved packaging.
assert.equal(plan.shell, 3);
verifyRelease(dir, readFileSync(join(dir, 'signer.cer')), plan, undefined, plan.source);
const prefix = `shell-3/web-${plan.web}/`;
const evidence = [];
mkdirSync('artifacts/cloudbase-update-evidence', { recursive: true });

async function inspect(name, expected, allowMissing) {
  const response = await fetch(root + prefix + name, {
    redirect: 'error', signal: AbortSignal.timeout(120_000),
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (response.status === 404 && allowMissing) { await response.body?.cancel(); return false; }
  assert.equal(response.status, 200, `Public object unavailable: ${name}`);
  const declared = response.headers.get('content-length');
  if (declared !== null) assert.equal(Number(declared), expected.length, `Object length differs: ${name}`);
  const hash = createHash('sha256');
  let received = 0;
  for await (const chunk of response.body) {
    received += chunk.length;
    assert.ok(received <= expected.length, `Oversize object: ${name}`);
    hash.update(chunk);
  }
  assert.equal(received, expected.length, `Truncated object: ${name}`);
  assert.equal(hash.digest('hex'), sha(expected), `Public object hash differs: ${name}`);
  evidence.push({ name, bytes: received, sha256: sha(expected), status: 200 });
  console.log(`PASS ${name} (${received} bytes)`);
  return true;
}

try {
  for (const name of readdirSync(dir).sort()) {
    assert.match(name, /^[A-Za-z0-9][A-Za-z0-9._-]*$/);
    const bytes = readFileSync(join(dir, name));
    if (await inspect(name, bytes, mode === 'upload')) continue;
    // No upsert: an existing object with different bytes is a hard stop.
    const result = spawnSync('tcb', ['storage', 'objects', 'upload', join(dir, name), prefix + name,
      '-b', bucket, '-e', env, '--resumable', '--cache-control', '31536000'],
    { stdio: 'inherit', timeout: 15 * 60_000 });
    assert.equal(result.status, 0, `Upload failed: ${name}`);
    await inspect(name, bytes, false);
  }
  console.log(`Verified ${evidence.length} immutable version assets; no shell/latest.json was written.`);
} finally {
  writeFileSync('artifacts/cloudbase-update-evidence/objects.json', JSON.stringify({
    source: plan.source, shell: plan.shell, web: plan.web, root, mode, evidence,
  }, null, 2) + '\n');
}
