import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import https from 'node:https';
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

// Native HTTPS with an explicit direct agent ignores HTTP(S)_PROXY; TLS verification stays enabled.
const direct = new https.Agent({ keepAlive: true, maxSockets: 4 });
function readRange(url, start, end) {
  return new Promise((done, reject) => {
    const request = https.get(url, { agent: direct, headers: {
      Range: `bytes=${start}-${end}`, 'Cache-Control': 'no-cache',
    } }, response => {
      const chunks = [];
      let length = 0;
      response.on('data', chunk => {
        length += chunk.length;
        if (length > end - start + 1) response.destroy(new Error('Oversize range response'));
        else chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => done({ status: response.statusCode, headers: response.headers, bytes: Buffer.concat(chunks) }));
    });
    const timer = setTimeout(() => request.destroy(new Error('Range request timed out')), 45_000);
    request.on('close', () => clearTimeout(timer));
    request.on('error', reject);
  });
}
async function inspect(name, expected, allowMissing) {
  console.log(`Checking ${name}: ${expected.length} bytes (direct HTTPS)`);
  const hash = createHash('sha256');
  for (let start = 0; start < expected.length; start += 1024 * 1024) {
    const end = Math.min(expected.length - 1, start + 1024 * 1024 - 1);
    let response;
    for (let attempt = 0; ; attempt++) {
      try { response = await readRange(root + prefix + name, start, end); break; }
      catch (error) {
        if (attempt === 2) throw error;
        console.log(`Retry transport ${name} offset=${start}: ${error.message}`);
        await new Promise(done => setTimeout(done, 2000 * (attempt + 1)));
      }
    }
    if (response.status === 404 && allowMissing && start === 0) return false;
    assert.equal(response.status, 206, `Range download unavailable: ${name}`);
    assert.equal(response.headers['content-range'], `bytes ${start}-${end}/${expected.length}`, `Incorrect range: ${name}`);
    assert.equal(response.bytes.length, end - start + 1, `Truncated range: ${name}`);
    hash.update(response.bytes);
    if ((end + 1) % (8 * 1024 * 1024) === 0) console.log(`Received ${name}: ${end + 1}/${expected.length}`);
  }
  assert.equal(hash.digest('hex'), sha(expected), `Public object hash differs: ${name}`);
  evidence.push({ name, bytes: expected.length, sha256: sha(expected), status: 206 });
  console.log(`PASS ${name} (${expected.length} bytes)`);
  return true;
}

try {
  const names = readdirSync(dir).sort();
  async function processObject(name) {
    assert.match(name, /^[A-Za-z0-9][A-Za-z0-9._-]*$/);
    const bytes = readFileSync(join(dir, name));
    if (await inspect(name, bytes, mode === 'upload')) return;
    // No upsert: an existing object with different bytes is a hard stop.
    const result = spawnSync('tcb', ['storage', 'objects', 'upload', join(dir, name), prefix + name,
      '-b', bucket, '-e', env, '--resumable', '--cache-control', '31536000'],
    { stdio: 'inherit', timeout: 15 * 60_000 });
    assert.equal(result.status, 0, `Upload failed: ${name}`);
    await inspect(name, bytes, false);
  }
  // Uploads stay sequential; read-only verification uses four bounded download workers.
  const workers = Array.from({ length: mode === 'verify' ? 4 : 1 }, async () => {
    while (names.length) await processObject(names.shift());
  });
  const outcomes = await Promise.allSettled(workers);
  const failure = outcomes.find(outcome => outcome.status === 'rejected');
  if (failure) throw failure.reason;
  console.log(`Verified ${evidence.length} immutable version assets; no shell/latest.json was written.`);
} finally {
  direct.destroy();
  writeFileSync('artifacts/cloudbase-update-evidence/objects.json', JSON.stringify({
    source: plan.source, shell: plan.shell, web: plan.web, root, mode, evidence,
  }, null, 2) + '\n');
}
