import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { planTests, selectPublishedWebBaseline, collectPlan } from './ci-plan.mjs';

test('ordinary UI changes use related tests and smoke without full or CloudBase', () => {
  const p = planTests(['src/styles/global.css']);
  assert.equal(p.full, false); assert.equal(p.cloud, false); assert.equal(p.smoke, true);
  assert.ok(p.webTests.includes('tests/decorations.spec.ts'));
  assert.ok(!p.webTests.includes('tests/period.spec.ts'));
});
test('candidate packages include Android update verification without full regression', () => {
  const p = planTests(['src/features/home/HomePage.tsx'], { tier: 'candidate' });
  assert.equal(p.full, false); assert.equal(p.android, true); assert.equal(p.cloud, false);
  assert.deepEqual(p.webTests, ['tests/home-ux.spec.ts', 'tests/startup-readiness.spec.ts']);
});

test('candidate baseline uses only public releases for the selected shell', () => {
  const release = (shell, web, extra = {}) => ({ tag_name: `android-web-shell-${shell}-web-${web}`, draft: false, prerelease: false, ...extra });
  const releases = [release(2, 9), release(3, 3), release(3, 15, { draft: true }),
    release(3, 14, { prerelease: true }), release(3, 4), release(4, 99),
    { tag_name: 'android-web-shell-3-web-20' }];
  assert.equal(selectPublishedWebBaseline(releases).tag_name, 'android-web-shell-3-web-4');
  assert.equal(selectPublishedWebBaseline(releases, 2).tag_name, 'android-web-shell-2-web-9');
  assert.throws(() => selectPublishedWebBaseline([release(2, 9)], 3), /baseline/);
  assert.throws(() => selectPublishedWebBaseline(releases, 4), /Unsupported/);
  assert.throws(() => selectPublishedWebBaseline([release(3, '01'), release(3, '2147483648')]), /baseline/);
});

test('formal and explicit full collection stays complete without a release lookup', () => {
  for (const env of [{ CI_TEST_TIER: 'formal' }, { CI_TEST_TIER: 'full' }, { CI_FULL: 'true' }]) {
    const plan = collectPlan(env);
    assert.equal(plan.full, true);
    assert.equal(plan.cloud, true); assert.equal(plan.android, true); assert.equal(plan.pages, true);
    assert.equal(plan.base, plan.source);
  }
  const explicit = collectPlan({ CI_TEST_TIER: 'formal', CI_CHANGE_BASE: 'HEAD' });
  assert.equal(explicit.full, true);
});

test('collection resolves the selected public target and fails closed before planning without one', () => {
  const releases = [
    { tag_name: 'android-web-shell-2-web-9', draft: false, prerelease: false },
    { tag_name: 'android-web-shell-3-web-4', draft: false, prerelease: false },
    { tag_name: 'android-web-shell-3-web-99', draft: true, prerelease: false },
  ];
  for (const shell of [2, 3]) {
    const tag = releases[shell - 2].tag_name;
    const expected = spawnSync('git', ['rev-parse', tag + '^{commit}'], { encoding: 'utf8' });
    assert.equal(expected.status, 0);
    const plan = collectPlan({ CI_TEST_TIER: 'candidate', CI_TARGET_SHELL: String(shell) }, () => releases);
    assert.equal(plan.base, expected.stdout.trim());
    assert.equal(plan.targetShell, shell);
    // Both historical releases precede the lunar SQL migration in HEAD.
    assert.equal(plan.full, true);
    assert.ok(plan.reasons.includes('database migration / schema change'));
  }
  assert.throws(() => collectPlan({ CI_TEST_TIER: 'candidate' }, () => releases.slice(0, 1)), /baseline/);
  assert.throws(() => collectPlan({ CI_TEST_TIER: 'candidate' }, () => { throw new Error('API unavailable'); }), /API unavailable/);
  const noLookup = () => { throw new Error('Unexpected release lookup'); };
  for (const env of [{ CI_TEST_TIER: 'formal' }, { CI_TEST_TIER: 'full' }, { CI_FULL: 'true' }])
    assert.equal(collectPlan(env, noLookup).full, true);
  assert.equal(collectPlan({ CI_TEST_TIER: 'candidate', CI_CHANGE_BASE: 'HEAD' }, noLookup).base,
    collectPlan({ CI_TEST_TIER: 'formal' }, noLookup).source);
});
test('CloudBase logic adds corresponding checks without automatically running full', () => {
  const p = planTests(['src/data/cloudSync.ts']);
  assert.equal(p.full, false); assert.equal(p.cloud, true); assert.equal(p.androidCloudSuite, true);
});
test('SQL migrations and IndexedDB schema changes require the complete gate', () => {
  assert.equal(planTests(['cloudbase/003_changes.sql']).full, true);
  assert.equal(planTests(['src/data/database.ts'], { schemaChanged: true }).full, true);
});

test('generated lunar migration does not overflow collection and still requires the complete gate', () => {
  const plan = collectPlan({ CI_CHANGE_BASE: '4969796', CI_TEST_TIER: 'pr' });
  assert.equal(plan.full, true);
  assert.ok(plan.changedFiles.includes('scripts/generate-lunar-sql.mjs'));
});
test('full validation builds Pages before Web tests that consume its output', () => {
  const result = spawnSync(process.execPath, ['scripts/ci-run.mjs'], {
    encoding: 'utf8', env: { ...process.env, CI: 'false', CI_DRY_RUN: 'true', CI_TEST_TIER: 'full', CI_CHANGE_BASE: 'HEAD' },
  });
  assert.equal(result.status, 0, result.stderr);
  const pages = result.stdout.indexOf('> npm run build:pages');
  const web = result.stdout.indexOf('> npm run test:e2e');
  assert.ok(pages >= 0 && web > pages, result.stdout);
});
test('formal releases cannot weaken the complete gate with a small changed scope', () => {
  const p = planTests(['README.md'], { tier: 'formal' });
  assert.equal(p.full, true); assert.equal(p.pages, true); assert.equal(p.cloud, true);
  assert.equal(p.android, true); assert.equal(p.androidCloudSuite, true);
});
test('critical architecture and explicit full requests remain supported', () => {
  assert.equal(planTests([], { fullRequested: true }).full, true);
  assert.equal(planTests([], { tier: 'full' }).full, true);
});
test('CI-only changes are build and smoke, not full regressions', () => {
  const p = planTests(['.github/workflows/verify-pr.yml', 'scripts/ci-run.mjs']);
  assert.equal(p.full, false); assert.equal(p.android, false); assert.deepEqual(p.webTests, []);
});
test('unknown profiles cannot silently disable the formal gate', () => {
  assert.throws(() => planTests([], { tier: 'quick-release' }), /Unknown validation tier/);
});

test('native update changes run focused checks; final formal releases retain the full gate', () => {
  const native = planTests(['android/app/src/main/java/com/littledays/app/OnlineWebUpdates.java']);
  assert.equal(native.full, false); assert.equal(native.nativeDelta, true); assert.equal(native.android, true);
  assert.equal(planTests(['android/app/src/main/java/com/littledays/app/OnlineWebUpdates.java'], { tier: 'formal' }).full, true);
  const p = planTests(['cloudbase/issue_invitations.sql']);
  assert.equal(p.cloud, true); assert.equal(p.full, false);
});

test('unmapped shared app logic retains a small regression set', () => {
  const p = planTests(['src/utils/dateMath.ts']);
  assert.equal(p.full, false); assert.ok(p.webTests.includes('tests/period.spec.ts'));
});

test('shared persistence and backup changes cover local and unified CloudBase paths', () => {
  for (const path of ['src/data/database.ts', 'src/data/localDatabase.ts', 'src/data/storageAccess.ts',
    'src/data/backupModel.ts', 'src/data/cloudStore.ts', 'src/data/cloudSync.ts']) {
    const plan = planTests([path]);
    assert.equal(plan.cloud, true, path);
    assert.equal(plan.androidCloudSuite, true, path);
    assert.ok(plan.webTests.includes('tests/todo-concurrency.spec.ts'), path);
  }
});

test('anniversary model selects calendar and storage contracts', () => {
  const plan = planTests(['src/features/anniversary/model.ts']);
  for (const name of ['anniversary', 'anniversary-calendar', 'anniversary-storage'])
    assert.ok(plan.webTests.includes(`tests/${name}.spec.ts`), name);
  assert.equal(plan.full, false);
});

test('startup health owners select the readiness contract tests', () => {
  for (const path of ['src/native/window.ts', 'src/native/startupReadiness.ts', 'src/app/App.tsx', 'src/features/home/HomePage.tsx'])
    assert.ok(planTests([path]).webTests.includes('tests/startup-readiness.spec.ts'), path);
});

test('ART scope covers production updater, fixtures and the policy that controls its gate', () => {
  for (const path of ['android/app/src/main/java/com/littledays/app/MainActivity.java',
    'scripts/VerifyAndroidWeb.java', 'scripts/test-android-delta.mjs', 'scripts/write-web-inventory.mjs',
    'tests-android/web-update.spec.ts', '.github/workflows/verify-pr.yml',
    '.github/workflows/android-delta-tests.yml', 'scripts/ci-plan.mjs', 'scripts/ci-plan.test.mjs', 'scripts/ci-run.mjs'])
    assert.equal(planTests([path]).nativeDelta, true, path);
  assert.equal(planTests(['src/styles/global.css']).nativeDelta, false);
  assert.equal(planTests([], { fullRequested: true }).nativeDelta, true);
});

// Execute the exact gate scripts so a skipped/cancelled dependency cannot pass
// just because a text assertion found a needs declaration in the YAML.
function gateScript(path, job) {
  const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  const block = text.split(`\n  ${job}:\n`)[1];
  assert.ok(block, job);
  const script = block.match(/node --input-type=module <<'JS'\n([\s\S]*?)\n          JS/);
  assert.ok(script, job);
  return script[1].replace(/^ {10}/gm, '');
}
function gatePasses(script, env) {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8', env: { ...process.env, ...env },
  });
  assert.ifError(result.error);
  return result.status === 0;
}
test('draft PRs plan only build and smoke, while ready PRs plan full PR diff and critical changes trigger full', () => {
  const draftUi = planTests(['src/features/todo/TodoPage.tsx', 'src/data/cloudSync.ts'], { tier: 'pr', draft: true });
  assert.equal(draftUi.draft, true);
  assert.equal(draftUi.smoke, true);
  assert.equal(draftUi.full, false);
  assert.equal(draftUi.cloud, false);
  assert.equal(draftUi.android, false);
  assert.equal(draftUi.pages, false);
  assert.equal(draftUi.nativeDelta, false);
  assert.deepEqual(draftUi.webTests, []);
  assert.deepEqual(draftUi.modules, []);

  // Same SHA converted from draft -> ready_for_review plans full affected scope against base
  const readyUi = planTests(['src/features/todo/TodoPage.tsx', 'src/data/cloudSync.ts'], { tier: 'pr', draft: false });
  assert.equal(readyUi.draft, false);
  assert.equal(readyUi.cloud, true);
  assert.ok(readyUi.webTests.includes('tests/todo.spec.ts'));
  assert.ok(readyUi.webTests.includes('tests/todo-concurrency.spec.ts'));

  // Ready PR with critical change / migration / label still triggers full regression
  const readyCritical = planTests(['cloudbase/003_changes.sql'], { tier: 'pr', draft: false });
  assert.equal(readyCritical.full, true);
  assert.equal(readyCritical.nativeDelta, true);
  assert.equal(planTests(['src/styles/global.css'], { tier: 'pr', fullRequested: true, draft: false }).full, true);

  // Formal / full / candidate tiers can never be narrowed by draft flag
  assert.equal(planTests(['README.md'], { tier: 'formal', draft: true }).full, true);
  assert.equal(planTests(['README.md'], { tier: 'full', draft: true }).full, true);
  assert.equal(planTests(['src/features/home/HomePage.tsx'], { tier: 'candidate', draft: true }).android, true);
});

test('draft PR dry-run executes only unified build and startup smoke', () => {
  const result = spawnSync(process.execPath, ['scripts/ci-run.mjs'], {
    encoding: 'utf8',
    env: { ...process.env, CI: 'false', CI_DRY_RUN: 'true', CI_TEST_TIER: 'pr', CI_PR_DRAFT: 'true', CI_CHANGE_BASE: '4969796' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /> npm run build/);
  assert.match(result.stdout, /playwright\.smoke\.config\.ts/);
  assert.doesNotMatch(result.stdout, /test:e2e|test:pages|test:cloudbase|build:android|playwright\.android\.config\.ts/);
});

test('ready PR dry-run omits unused legacy build before vite-dev webTests', () => {
  const result = spawnSync(process.execPath, ['scripts/ci-run.mjs'], {
    encoding: 'utf8',
    env: { ...process.env, CI: 'false', CI_DRY_RUN: 'true', CI_TEST_TIER: 'pr', CI_PR_DRAFT: 'false', CI_CHANGE_BASE: 'HEAD~1' },
  });
  assert.equal(result.status, 0, result.stderr);
  const buildCalls = result.stdout.match(/> npm run build$/gm) ?? [];
  assert.equal(buildCalls.length, 1, 'Expected only one unified build in ci-run.mjs');
});

test('verifyMergedPrChecks and candidate PR reuse fail closed on scope mismatch, workflow provenance, or missing plan', async () => {
  const { verifyMergedPrChecks } = await import('./ci-plan.mjs');
  const mergeSha = 'a'.repeat(40);
  const headSha = 'b'.repeat(40);
  const readOk = path => path.endsWith('/pulls')
    ? [{ number: 52, merged_at: '2026-12-08T00:00:00Z', merge_commit_sha: mergeSha, head: { sha: headSha } }]
    : { workflow_runs: [{ id: 999, head_sha: headSha, event: 'pull_request', status: 'completed', conclusion: 'success' }] };
  const prPlanOk = {
    tier: 'pr',
    draft: false,
    full: false,
    source: headSha,
    smoke: true,
    pages: false,
    webTests: ['tests/todo.spec.ts', 'tests/todo-concurrency.spec.ts'],
  };

  const ok = verifyMergedPrChecks(
    mergeSha,
    ['src/features/todo/TodoPage.tsx'],
    { webTests: ['tests/todo.spec.ts'], pages: false },
    { readApi: readOk, sameTree: () => true, readPrPlan: () => prPlanOk },
  );
  assert.equal(ok.verified, true);
  assert.equal(ok.prNumber, 52);
  assert.equal(ok.runId, 999);

  const synthetic = { ...prPlanOk, source: 'c'.repeat(40), prHead: headSha, testedTree: 'd'.repeat(40) };
  for (const [overrides, expected] of [[{}, true], [{ testedTree: mergeSha }, false],
    [{ prHead: mergeSha }, false], [{ source: '' }, false], [{ smoke: false }, false]]) {
    const proof = verifyMergedPrChecks(mergeSha, ['src/features/todo/TodoPage.tsx'],
      { webTests: ['tests/todo.spec.ts'] }, {
        readApi: readOk, sameTree: () => true, treeOf: () => synthetic.testedTree,
        readPrPlan: () => ({ ...synthetic, ...overrides }),
      });
    assert.equal(proof.verified, expected, JSON.stringify(overrides));
  }
  assert.ok(readFileSync('.github/workflows/verify-pr.yml', 'utf8')
    .includes('name: validation-plan-${{ github.event.pull_request.head.sha }}'));

  // Release baseline diff wider than PR base diff (e.g. extra webTest or pages) must fail closed
  const widerWebTests = verifyMergedPrChecks(
    mergeSha,
    ['src/features/todo/TodoPage.tsx'],
    { webTests: ['tests/todo.spec.ts', 'tests/anniversary.spec.ts'], pages: false },
    { readApi: readOk, sameTree: () => true, readPrPlan: () => prPlanOk },
  );
  assert.equal(widerWebTests.verified, false);
  assert.match(widerWebTests.reason, /anniversary\.spec\.ts/);

  const widerPages = verifyMergedPrChecks(
    mergeSha,
    ['src/features/todo/TodoPage.tsx'],
    { webTests: ['tests/todo.spec.ts'], pages: true },
    { readApi: readOk, sameTree: () => true, readPrPlan: () => prPlanOk },
  );
  assert.equal(widerPages.verified, false);
  assert.match(widerPages.reason, /pages/);

  // Draft or mismatched-source PR plan must fail closed
  const draftPlan = verifyMergedPrChecks(
    mergeSha,
    ['src/features/todo/TodoPage.tsx'],
    { webTests: ['tests/todo.spec.ts'], pages: false },
    { readApi: readOk, sameTree: () => true, readPrPlan: () => ({ ...prPlanOk, draft: true }) },
  );
  assert.equal(draftPlan.verified, false);

  // Missing validation-plan artifact must fail closed
  const missingArtifact = verifyMergedPrChecks(
    mergeSha,
    ['src/features/todo/TodoPage.tsx'],
    { webTests: ['tests/todo.spec.ts'], pages: false },
    { readApi: readOk, sameTree: () => true, readPrPlan: () => { throw new Error('artifact missing'); } },
  );
  assert.equal(missingArtifact.verified, false);

  // Core build/CI changes must never skip desktop checks
  const infra = verifyMergedPrChecks(
    mergeSha,
    ['vite.config.ts'],
    { webTests: [], pages: false },
    { readApi: readOk, sameTree: () => true, readPrPlan: () => prPlanOk },
  );
  assert.equal(infra.verified, false);

  // Diverged merge tree must fail closed
  const diverged = verifyMergedPrChecks(
    mergeSha,
    ['src/features/todo/TodoPage.tsx'],
    { webTests: ['tests/todo.spec.ts'], pages: false },
    { readApi: readOk, sameTree: () => false, readPrPlan: () => prPlanOk },
  );
  assert.equal(diverged.verified, false);

  // Missing or failed verify-pr.yml run must fail closed
  const failedRun = verifyMergedPrChecks(
    mergeSha,
    ['src/features/todo/TodoPage.tsx'],
    { webTests: ['tests/todo.spec.ts'], pages: false },
    {
      readApi: path => path.endsWith('/pulls') ? readOk(path)
        : { workflow_runs: [{ id: 999, head_sha: headSha, event: 'pull_request', status: 'completed', conclusion: 'failure' }] },
      sameTree: () => true,
      readPrPlan: () => prPlanOk,
    },
  );
  assert.equal(failedRun.verified, false);

  // Lookup error must fail closed
  const errored = verifyMergedPrChecks(
    mergeSha,
    ['src/features/todo/TodoPage.tsx'],
    { webTests: ['tests/todo.spec.ts'], pages: false },
    { readApi: () => { throw new Error('network error'); }, sameTree: () => true, readPrPlan: () => prPlanOk },
  );
  assert.equal(errored.verified, false);

  // CloudBase tests must never be gated off by desktop PR reuse
  assert.match(readFileSync('scripts/ci-run.mjs', 'utf8'), /if \(plan\.cloud\) run\(\['run', 'test:cloudbase'/);
});

test('collectPlan and CLI outputs handle draft push, same-SHA ready_for_review, and critical-change label via GITHUB_EVENT_PATH', () => {
  const tmpDir = '/tmp/cozy-ci-plan-test-' + process.pid;
  mkdirSync(tmpDir, { recursive: true });
  try {
    const baseSha = spawnSync('git', ['rev-parse', '4969796'], { encoding: 'utf8' }).stdout.trim();
    const writeEvent = (name, payload) => {
      const p = `${tmpDir}/${name}.json`;
      writeFileSync(p, JSON.stringify(payload));
      return p;
    };

    // 1. Draft push -> lightweight mode=draft, native=false
    const draftEvent = writeEvent('draft', { action: 'synchronize', pull_request: { draft: true, base: { sha: baseSha }, labels: [] } });
    const draftOut = `${tmpDir}/draft.out`;
    const draftCli = spawnSync(process.execPath, ['scripts/ci-plan.mjs'], {
      encoding: 'utf8',
      env: { ...process.env, CI_TEST_TIER: 'pr', GITHUB_EVENT_PATH: draftEvent, GITHUB_OUTPUT: draftOut },
    });
    assert.equal(draftCli.status, 0, draftCli.stderr);
    const draftPlan = JSON.parse(draftCli.stdout);
    assert.equal(draftPlan.draft, true);
    assert.equal(draftPlan.full, false);
    assert.deepEqual(draftPlan.webTests, []);
    assert.match(readFileSync(draftOut, 'utf8'), /native=false\nmode=draft\n/);

    // 2. Same SHA converted to ready_for_review -> formal-pr mode, full PR diff (includes lunar SQL migration -> full=true)
    const readyEvent = writeEvent('ready', { action: 'ready_for_review', pull_request: { draft: false, base: { sha: baseSha }, labels: [] } });
    const readyOut = `${tmpDir}/ready.out`;
    const readyCli = spawnSync(process.execPath, ['scripts/ci-plan.mjs'], {
      encoding: 'utf8',
      env: { ...process.env, CI_TEST_TIER: 'pr', GITHUB_EVENT_PATH: readyEvent, GITHUB_OUTPUT: readyOut },
    });
    assert.equal(readyCli.status, 0, readyCli.stderr);
    const readyPlan = JSON.parse(readyCli.stdout);
    assert.equal(readyPlan.draft, false);
    assert.equal(readyPlan.source, draftPlan.source);
    assert.equal(readyPlan.full, true);
    assert.match(readFileSync(readyOut, 'utf8'), /native=true\nmode=formal-pr\n/);

    // 3. Ready PR subsequent push with ci:full label -> formal-pr mode, full=true
    const labelEvent = writeEvent('label', { action: 'synchronize', pull_request: { draft: false, base: { sha: 'HEAD' }, labels: [{ name: 'ci:full' }] } });
    const labelPlan = collectPlan({ CI_TEST_TIER: 'pr', GITHUB_EVENT_PATH: labelEvent });
    assert.equal(labelPlan.draft, false);
    assert.equal(labelPlan.full, true);
    assert.equal(labelPlan.nativeDelta, true);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
    rmSync('ci-test-plan.json', { force: true });
  }
});

test('final verify fails for draft PRs, live draft, non-formal-pr mode, or every non-success dependency', () => {
  const path = '.github/workflows/verify-pr.yml';
  const text = readFileSync(path, 'utf8');
  assert.match(text, /types: \[opened, synchronize, reopened, ready_for_review, converted_to_draft, labeled, unlabeled\]/);
  assert.match(text, /verify:\s+name: verify\s+if: always\(\)\s+needs: \[validation, native-delta, cloudbase-mirror-check\]/);
  const script = gateScript(path, 'verify');
  const statuses = ['success', 'failure', 'cancelled', 'skipped', ''];
  for (const validation of statuses) for (const native of statuses) for (const mirror of statuses)
    assert.equal(gatePasses(script, {
      PR_DRAFT: 'false',
      LIVE_PR_DRAFT: 'false',
      VALIDATION_MODE: 'formal-pr',
      VALIDATION_RESULT: validation,
      NATIVE_RESULT: native,
      CLOUDBASE_MIRROR_RESULT: mirror,
    }), validation === 'success' && native === 'success' && mirror === 'success', `${validation}/${native}/${mirror}`);

  // Draft event, live draft (e.g. re-run old ready event after converted_to_draft), or non-formal-pr/unknown mode must fail closed
  for (const [prDraft, liveDraft, mode] of [
    ['true', 'false', 'formal-pr'],
    ['true', '', 'draft'],
    ['', 'false', 'formal-pr'],
    ['false', 'true', 'formal-pr'],
    ['false', '', 'formal-pr'],
    ['false', 'false', 'draft'],
    ['false', 'false', ''],
    ['false', 'false', 'unknown'],
  ]) {
    assert.equal(gatePasses(script, {
      PR_DRAFT: prDraft,
      LIVE_PR_DRAFT: liveDraft,
      VALIDATION_MODE: mode,
      VALIDATION_RESULT: 'success',
      NATIVE_RESULT: 'success',
      CLOUDBASE_MIRROR_RESULT: 'success',
    }), false, `${prDraft}/${liveDraft}/${mode}`);
  }
});
test('reusable ART gate only permits an explicit inapplicable skip', () => {
  const path = '.github/workflows/android-delta-tests.yml';
  const text = readFileSync(path, 'utf8');
  assert.match(text, /result:\s+if: always\(\)\s+needs: \[scope, delta\]/);
  assert.match(text, /run: node scripts\/ci-plan\.mjs/);
  const script = gateScript(path, 'result');
  for (const scope of ['success', 'failure', 'cancelled', 'skipped', ''])
    for (const required of ['true', 'false', ''])
      for (const delta of ['success', 'failure', 'cancelled', 'skipped', ''])
        assert.equal(gatePasses(script, { SCOPE_RESULT: scope, NATIVE_REQUIRED: required, DELTA_RESULT: delta }),
          scope === 'success' && (required === 'true' && delta === 'success' || required === 'false' && delta === 'skipped'),
          `${scope}/${required}/${delta}`);
});

test('world changes retain homepage and startup checks in mixed PRs', () => {
  const p = planTests(['src/world/summary.ts', 'src/features/todo/TodoPage.tsx']);
  for (const spec of ['home-ux', 'startup-readiness', 'todo', 'period', 'anniversary'])
    assert.ok(p.webTests.includes('tests/' + spec + '.spec.ts'));
});
