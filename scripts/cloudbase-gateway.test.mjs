import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  parseHttpsOrigin,
  resolveCloudbaseApiBase,
} from './cloudbase-gateway.mjs';

import { resolveCloudbaseGateway } from '../src/data/cloudbaseGateway.ts';

const direct = 'https://example.api.tcloudbasegateway.com';
const STAGING_PROXY = 'https://cozy-days-cloudbase-proxy-staging.yez780055.workers.dev';
const VITE_BIN = join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');

function readBuiltJs(outDir) {
  const assetsDir = join(outDir, 'assets');
  return readdirSync(assetsDir)
    .filter(name => name.endsWith('.js'))
    .map(name => readFileSync(join(assetsDir, name), 'utf8'))
    .join('\n');
}

function runViteBuild(args, extraEnv = {}) {
  const env = { ...process.env, VITE_CLOUDBASE_ENABLED: 'true', ...extraEnv };
  if (!('VITE_CLOUDBASE_API_BASE' in extraEnv)) delete env.VITE_CLOUDBASE_API_BASE;
  return spawnSync(process.execPath, [VITE_BIN, 'build', ...args], {
    cwd: process.cwd(),
    env,
    encoding: 'utf8',
    timeout: 60_000,
  });
}

test('gateway resolver enforces pages-only opt-in and direct default for web, dev, and android', () => {
  for (const mode of ['production', 'development', 'android', 'preview']) {
    assert.equal(resolveCloudbaseApiBase({ mode, rawBase: STAGING_PROXY }), '');
    assert.equal(resolveCloudbaseGateway(mode, STAGING_PROXY, direct), direct);
  }
  for (const rawBase of ['', undefined, ` ${STAGING_PROXY}/ `]) {
    const expected = rawBase ? STAGING_PROXY : direct;
    assert.equal(resolveCloudbaseApiBase({ mode: 'pages', rawBase }) || direct, expected);
    assert.equal(resolveCloudbaseGateway('pages', rawBase, direct), expected);
  }
});

test('pages gateway parser rejects non-https, path suffixes, query, fragment, credentials, and malformed URLs', () => {
  for (const invalid of [
    'http://cozy-days-cloudbase-proxy-staging.yez780055.workers.dev',
    `${STAGING_PROXY}/auth/v1/signin`,
    `${STAGING_PROXY}?foo=bar`,
    `${STAGING_PROXY}#frag`,
    'https://user:pass@cozy-days-cloudbase-proxy-staging.yez780055.workers.dev',
    'not-a-url',
    'javascript:alert(1)',
  ]) {
    assert.throws(() => parseHttpsOrigin(invalid), /Invalid VITE_CLOUDBASE_API_BASE/, invalid);
    assert.throws(() => resolveCloudbaseApiBase({ mode: 'pages', rawBase: invalid }), /Invalid VITE_CLOUDBASE_API_BASE/, invalid);
    assert.throws(() => resolveCloudbaseGateway('pages', invalid, direct), /Invalid VITE_CLOUDBASE_API_BASE/);
    assert.equal(resolveCloudbaseGateway('android', invalid, direct), direct);
    // Non-pages modes ignore even malformed values so accidental env noise cannot break Android/default builds.
    assert.equal(resolveCloudbaseApiBase({ mode: 'android', rawBase: invalid }), '');
  }
});

test('workflow isolation: VITE_CLOUDBASE_API_BASE is scoped only to Pages build step and absent from Android workflows', () => {
  const deployPages = readFileSync('.github/workflows/deploy-pages.yml', 'utf8').replace(/\r\n/g, '\n');
  const matches = deployPages.match(/VITE_CLOUDBASE_API_BASE/g) ?? [];
  assert.equal(matches.length, 2, 'Expected exactly one env key/var mapping in deploy-pages.yml');
  assert.match(deployPages, /name: Build the unified production frontend\n\s+env:\n\s+VITE_CLOUDBASE_API_BASE: \$\{\{ vars\.VITE_CLOUDBASE_API_BASE \}\}\n\s+run: npm run build:pages/);
  for (const file of [
    '.github/workflows/android-web-auto.yml',
    '.github/workflows/android-web-release.yml',
    '.github/workflows/android-apk.yml',
  ]) {
    const content = readFileSync(file, 'utf8');
    assert.doesNotMatch(content, /VITE_CLOUDBASE_API_BASE/, `${file} must never reference VITE_CLOUDBASE_API_BASE`);
  }
});

test('real Vite build artifacts enforce target gateway selection and fail closed on invalid Pages proxy URL', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'cozy-gateway-build-'));
  try {
    // 1. Default web build with injected proxy env -> must ignore proxy and keep direct gateway.
    const webDir = join(tempRoot, 'dist-web');
    const webRes = runViteBuild(['--outDir', webDir], { VITE_CLOUDBASE_API_BASE: STAGING_PROXY });
    assert.equal(webRes.status, 0, webRes.stderr || webRes.stdout);
    const webJs = readBuiltJs(webDir);
    assert.ok(webJs.includes('.api.tcloudbasegateway.com'), 'Default web bundle must retain direct gateway');
    assert.ok(!webJs.includes(STAGING_PROXY), 'Default web bundle must never embed injected proxy URL');

    // 2. Android build with injected proxy env -> must ignore proxy and keep direct gateway.
    const androidDir = join(tempRoot, 'dist-android');
    const androidRes = runViteBuild(['--mode', 'android', '--outDir', androidDir], { VITE_CLOUDBASE_API_BASE: STAGING_PROXY });
    assert.equal(androidRes.status, 0, androidRes.stderr || androidRes.stdout);
    const androidJs = readBuiltJs(androidDir);
    assert.ok(androidJs.includes('.api.tcloudbasegateway.com'), 'Android bundle must retain direct gateway');
    assert.ok(!androidJs.includes(STAGING_PROXY), 'Android bundle must never embed injected proxy URL');

    // 3. Pages build without proxy env -> keeps direct gateway.
    const pagesDefaultDir = join(tempRoot, 'dist-pages-default');
    const pagesDefaultRes = runViteBuild(['--mode', 'pages', '--base=/cozy-days-app/', '--outDir', pagesDefaultDir]);
    assert.equal(pagesDefaultRes.status, 0, pagesDefaultRes.stderr || pagesDefaultRes.stdout);
    const pagesDefaultJs = readBuiltJs(pagesDefaultDir);
    assert.ok(pagesDefaultJs.includes('.api.tcloudbasegateway.com'), 'Pages build without proxy var must keep direct gateway');
    assert.ok(!pagesDefaultJs.includes(STAGING_PROXY));

    // 4. Pages build with valid HTTPS proxy env -> embeds normalized proxy origin.
    const pagesProxyDir = join(tempRoot, 'dist-pages-proxy');
    const pagesProxyRes = runViteBuild(['--mode', 'pages', '--base=/cozy-days-app/', '--outDir', pagesProxyDir], {
      VITE_CLOUDBASE_API_BASE: `${STAGING_PROXY}/`,
    });
    assert.equal(pagesProxyRes.status, 0, pagesProxyRes.stderr || pagesProxyRes.stdout);
    const pagesProxyJs = readBuiltJs(pagesProxyDir);
    assert.ok(pagesProxyJs.includes(STAGING_PROXY), 'Pages build with proxy var must embed normalized proxy origin');
    assert.ok(!pagesProxyJs.includes(`${STAGING_PROXY}/`), 'Pages build must strip trailing slash from proxy origin');

    // 5. Pages build with invalid proxy env -> must fail closed.
    const pagesBadDir = join(tempRoot, 'dist-pages-bad');
    const pagesBadRes = runViteBuild(['--mode', 'pages', '--base=/cozy-days-app/', '--outDir', pagesBadDir], {
      VITE_CLOUDBASE_API_BASE: 'http://insecure.example.com',
    });
    assert.notEqual(pagesBadRes.status, 0, 'Invalid VITE_CLOUDBASE_API_BASE must fail Pages build');
    assert.match(pagesBadRes.stderr + pagesBadRes.stdout, /Invalid VITE_CLOUDBASE_API_BASE/);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('TypeScript project build passes with cloudbaseGateway integration', () => {
  execFileSync(process.execPath, [join(process.cwd(), 'node_modules', 'typescript', 'bin', 'tsc'), '-b'], {
    cwd: process.cwd(),
    stdio: 'pipe',
  });
});
