import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import https from 'node:https';
import { verifyRelease } from './android-web-auto.mjs';
import { mirrorPlan, synchronize, feedDecision } from './cloudbase-update-plan.mjs';

// Fixed destination: credentials cannot redirect signed assets to another environment.
const env = 'vicarious-cardinal-d6c5m0ec4d9c0';
const bucket = 'cozy-days-updates';
const root = `https://${env}.api.tcloudbasegateway.com/v1/storages/object/public/${bucket}/`;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const [mode, directory] = process.argv.slice(2);
assert.ok(['verify', 'verify-legacy', 'upload'].includes(mode) && directory, 'Expected verify|verify-legacy|upload <version-directory>');
const dir = resolve(directory);
const plan = JSON.parse(readFileSync(join(dir, 'provenance.json')));
// This first migration batch mirrors shell 3 only. A new APK shell needs separately approved packaging.
assert.equal(plan.shell, 3);
verifyRelease(dir, readFileSync(join(dir, 'signer.cer')), plan, undefined, plan.source);
const prefix = `shell-3/web-${plan.web}/`;
const evidence = [];
const stats = {};
const activate = process.env.CLOUDBASE_ACTIVATE_FEED === 'true';
assert.ok(!activate || mode === 'upload', 'Activation requires verified upload mode');
const limits = { readBytes: 160 * 1024 * 1024, requests: 400, cliOperations: 64,
  newObjectBytes: 16 * 1024 * 1024, metadataBytes: 64 * 1024, copyBytes: 48 * 1024 * 1024 };
const usage = { reservedReadBytes: 0, responseBytes: 0, requests: 0, cliOperations: 0, feedUploadBytes: 0 };
const started = Date.now();
function budget(bytes = 0, cli = false) {
  assert.ok(Date.now() - started < 35 * 60_000, 'Mirror elapsed time budget exceeded');
  if (cli) assert.ok(++usage.cliOperations <= limits.cliOperations, 'Cloud operation budget exceeded');
  else {
    assert.ok(++usage.requests <= limits.requests, 'Read request budget exceeded');
    usage.reservedReadBytes += Math.max(bytes, 4096);
    assert.ok(usage.reservedReadBytes <= limits.readBytes, 'Cloud read/retry budget exceeded');
  }
}
mkdirSync('artifacts/cloudbase-update-evidence', { recursive: true });

// Native HTTPS with an explicit direct agent ignores HTTP(S)_PROXY; TLS verification stays enabled.
const direct = new https.Agent({ keepAlive: true, maxSockets: 4 });
function readRange(url, start, end) {
  budget(Math.max(0, end - start + 1));
  return new Promise((done, reject) => {
    const request = https.get(url, { agent: direct, method: end < start ? 'HEAD' : 'GET', headers: {
      ...(end < start ? {} : { Range: `bytes=${start}-${end}` }), 'Accept-Encoding': 'identity', 'Cache-Control': 'no-cache',
    } }, response => {
      const chunks = [];
      let length = 0;
      response.on('data', chunk => {
        length += chunk.length; usage.responseBytes += chunk.length;
        if (length > Math.max(end - start + 1, 4096)) response.destroy(new Error('Oversize range response'));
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
const INSPECT_RANGE_BYTES = 4 * 1024 * 1024;
async function inspect(name, expected, allowMissing) {
  console.log(`Checking ${name}: ${expected.length} bytes (direct HTTPS)`);
  const hash = createHash('sha256');
  for (let start = 0; start < Math.max(1, expected.length); start += INSPECT_RANGE_BYTES) {
    const end = Math.min(expected.length - 1, start + INSPECT_RANGE_BYTES - 1);
    let response;
    for (let attempt = 0; ; attempt++) {
      try { response = await readRange(root + name, start, end); break; }
      catch (error) {
        if (attempt === 2) throw error;
        console.log(`Retry transport ${name} offset=${start}: ${error.message}`);
        await new Promise(done => setTimeout(done, 2000 * (attempt + 1)));
      }
    }
    if (response.status === 404 && allowMissing && start === 0) return false;
    assert.equal(response.status, expected.length ? 206 : 200, `Range download unavailable: ${name}`);
    if (expected.length) assert.equal(response.headers['content-range'], `bytes ${start}-${end}/${expected.length}`, `Incorrect range: ${name}`);
    else assert.equal(Number(response.headers['content-length']), 0);
    assert.equal(response.bytes.length, Math.max(0, end - start + 1), `Truncated range: ${name}`);
    hash.update(response.bytes);
    if ((end + 1) % (8 * 1024 * 1024) === 0) console.log(`Received ${name}: ${end + 1}/${expected.length}`);
  }
  assert.equal(hash.digest('hex'), sha(expected), `Public object hash differs: ${name}`);
  evidence.push({ name, bytes: expected.length, sha256: sha(expected), status: 206 });
  console.log(`PASS ${name} (${expected.length} bytes)`);
  return true;
}

try {
  const manifest = JSON.parse(readFileSync(join(dir, 'web-manifest.json')));
  const items = mirrorPlan(manifest, plan).map(item => {
    let data = readFileSync(join(dir, item.name));
    let path = join(dir, item.name);
    if (item.name === 'latest.json' && mode !== 'verify-legacy') {
      data = Buffer.from(JSON.stringify({ ...JSON.parse(data), objectLayout: 'sha256-v1' }) + '\n');
      mkdirSync('artifacts/cloudbase-upload-input', { recursive: true });
      path = 'artifacts/cloudbase-upload-input/latest.json';
      writeFileSync(path, data);
    }
    return { ...item, data, path, bytes: data.length };
  });
  function cli(args) {
    budget(0, true);
    const directEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      !['http_proxy', 'https_proxy', 'all_proxy', 'tcb_test_proxy'].includes(key.toLowerCase())));
    directEnv.NO_PROXY = '*';
    const result = spawnSync(process.env.CLOUDBASE_CLI || 'tcb', [...args, '-b', bucket, '-e', env],
      { stdio: 'inherit', timeout: 3 * 60_000, env: directEnv });
    assert.equal(result.status, 0, 'CloudBase object operation failed (no overwrite attempted)');
  }
  if (mode === 'verify-legacy') {
    for (const item of items) await inspect(prefix + item.name, item.data, false);
  } else {
    const base = /^android-web-shell-3-web-([1-9][0-9]*)$/.exec(plan.base || '')?.[1];
    const legacyPrefixes = [...new Set([plan.web, base, ...(plan.web >= 13 ? [13] : [])].filter(Boolean))]
      .map(web => `shell-3/web-${web}/`);
    await synchronize(items, { mode, inspect, legacyPrefixes,
      maxNewBytes: limits.newObjectBytes, maxMetadataBytes: limits.metadataBytes, maxCopyBytes: limits.copyBytes,
      beforeWrite: async (pending, preflight) => {
        // Reserve all post-write verification (including transport retries) before the first write.
        const reads = pending.reduce((n, {item}) => {
          const range = INSPECT_RANGE_BYTES, tail = item.bytes % range;
          return n + Math.floor(item.bytes / range) * range + (tail ? Math.max(tail, 4096) : item.bytes ? 0 : 4096);
        }, 0) * 3;
        assert.ok(usage.cliOperations + pending.length + (activate ? 1 : 0) <= limits.cliOperations,
          'Planned cloud operation budget exceeded');
        const requests = pending.reduce((n, {item}) => n + Math.max(1, Math.ceil(item.bytes / INSPECT_RANGE_BYTES)), 0) * 3;
        assert.ok(usage.reservedReadBytes + reads + 32768 <= limits.readBytes, 'Post-write read budget exceeded');
        assert.ok(usage.requests + requests + 8 <= limits.requests, 'Post-write request budget exceeded');
        console.log('RESOURCE PREFLIGHT ' + JSON.stringify({ preflight, usage, limits,
          additionalStorageBytes: preflight.newObjectBytes + preflight.metadataBytes + preflight.copyBytes,
          otherResources: 'PG compute/shared quota, CLI internal API requests, CI/emulator minutes, artifacts, logs/cache; no free-cost assumption' }));
      },
      copy: async (source, target) => cli(['storage', 'objects', 'cp', source, target]),
      upload: async item => cli(['storage', 'objects', 'upload', item.path, item.key, '--cache-control', '31536000']),
    }, stats);
  }
  console.log(JSON.stringify(stats));
  if (activate) {
    // Immutable assets have all passed exact anonymous hashes before the single mutable pointer is touched.
    const nextBytes = items.find(item => item.name === 'latest.json').data;
    const next = JSON.parse(nextBytes);
    const response = await readRange(root + 'shell-3/latest.json', 0, 8191);
    assert.ok([200, 206, 404].includes(response.status), 'Cannot inspect existing active feed');
    const previous = response.status === 404 ? null : JSON.parse(response.bytes.toString('utf8'));
    const decision = feedDecision(previous, next);
    writeFileSync('artifacts/cloudbase-update-evidence/feed-before.json', JSON.stringify(previous, null, 2) + '\n');
    if (decision !== 'reuse') {
      cli(['storage', 'objects', 'upload', 'artifacts/cloudbase-upload-input/latest.json',
        'shell-3/latest.json', '--cache-control', '0', ...(previous ? ['--upsert'] : [])]);
      usage.feedUploadBytes = nextBytes.length;
    }
    await inspect('shell-3/latest.json', nextBytes, false);
    stats.activeFeed = { decision, web: next.web, bytes: nextBytes.length };
  }
  console.log('Complete package upload bytes: 0; active feed: ' + (activate ? 'verified' : 'unchanged'));
} finally {
  direct.destroy();
  writeFileSync('artifacts/cloudbase-update-evidence/objects.json', JSON.stringify({
    source: plan.source, shell: plan.shell, web: plan.web, root, mode, stats, usage, limits, evidence,
  }, null, 2) + '\n');
}
