import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import https from 'node:https';
import { verifyRelease } from './android-web-auto.mjs';
import { mirrorPlan, synchronize } from './cloudbase-update-plan.mjs';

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
mkdirSync('artifacts/cloudbase-update-evidence', { recursive: true });

// Native HTTPS with an explicit direct agent ignores HTTP(S)_PROXY; TLS verification stays enabled.
const direct = new https.Agent({ keepAlive: true, maxSockets: 4 });
function readRange(url, start, end) {
  return new Promise((done, reject) => {
    const request = https.get(url, { agent: direct, method: end < start ? 'HEAD' : 'GET', headers: {
      ...(end < start ? {} : { Range: `bytes=${start}-${end}` }), 'Accept-Encoding': 'identity', 'Cache-Control': 'no-cache',
    } }, response => {
      const chunks = [];
      let length = 0;
      response.on('data', chunk => {
        length += chunk.length;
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
async function inspect(name, expected, allowMissing) {
  console.log(`Checking ${name}: ${expected.length} bytes (direct HTTPS)`);
  const hash = createHash('sha256');
  for (let start = 0; start < Math.max(1, expected.length); start += 1024 * 1024) {
    const end = Math.min(expected.length - 1, start + 1024 * 1024 - 1);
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
      copy: async (source, target) => cli(['storage', 'objects', 'cp', source, target]),
      upload: async item => cli(['storage', 'objects', 'upload', item.path, item.key, '--cache-control', '31536000']),
    }, stats);
  }
  console.log(JSON.stringify(stats));
  console.log('No complete package or active shell/latest.json was uploaded.');
} finally {
  direct.destroy();
  writeFileSync('artifacts/cloudbase-update-evidence/objects.json', JSON.stringify({
    source: plan.source, shell: plan.shell, web: plan.web, root, mode, stats, evidence,
  }, null, 2) + '\n');
}
