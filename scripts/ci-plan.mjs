import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

export function selectPublishedWebBaseline(releases, shell = 3) {
  if (![2, 3].includes(shell)) throw new Error('Unsupported target shell');
  const pattern = new RegExp(`^android-web-shell-${shell}-web-([1-9][0-9]*)$`);
  const published = releases.filter(release => release.draft === false && release.prerelease === false)
    .map(release => ({ release, revision: Number(pattern.exec(release.tag_name)?.[1] ?? 0) }))
    .filter(entry => Number.isSafeInteger(entry.revision) && entry.revision > 0 && entry.revision <= 2147483647)
    .sort((a, b) => b.revision - a.revision);
  if (!published.length) throw new Error(`A published shell ${shell} baseline is required`);
  return published[0].release;
}

function publishedReleases() {
  return JSON.parse(execFileSync('gh', ['api', '--paginate', '--slurp',
    'repos/yez780055-cell/cozy-days-app/releases?per_page=100'], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 })).flat();
}

export function planTests(paths, { tier = 'pr', fullRequested = false, schemaChanged = false, draft = false } = {}) {
  if (!['pr', 'candidate', 'formal', 'full'].includes(tier)) throw new Error('Unknown validation tier');
  const changed = [...new Set(paths)];
  if (draft && tier === 'pr') {
    return {
      tier,
      draft: true,
      full: false,
      reasons: ['draft PR lightweight check'],
      modules: [],
      smoke: true,
      cloud: false,
      android: false,
      pages: false,
      nativeDelta: false,
      webTests: [],
      androidInteraction: false,
      androidCloudSuite: false,
    };
  }
  const migrations = changed.some(p => /^cloudbase\/\d+.*\.sql$/.test(p)
    || /^scripts\/generate-lunar-sql\.mjs$/.test(p)
    || /^(src|migrations)\/.*(?:\/migrations?\/|migration|schema)/i.test(p));
  const criticalNative = changed.some(p => /^scripts\/(?:PackAndroidWeb|VerifyAndroidWeb)\.java$/.test(p) || /^android\/app\/src\/main\/java\/.*(?:OnlineWebUpdates|GitHubWebReleases|WebBundles)\.java$/.test(p));
  const full = tier === 'formal' || tier === 'full' || fullRequested || schemaChanged || migrations;
  const web = new Set();
  const modules = new Set();
  let cloud = false, android = tier === 'candidate' || criticalNative, nativeInteraction = false, pages = false;
  const add = (module, ...tests) => { modules.add(module); tests.forEach(t => web.add('tests/' + t + '.spec.ts')); };
  for (const p of changed) {
    if (/^src\/world\//.test(p)) add('world', 'home-ux', 'startup-readiness', 'todo', 'period', 'anniversary');
    if (/^src\/app\//.test(p)) add('app', 'home-ux', 'todo');
    if (/^src\/main\.tsx$/.test(p)) { cloud = true; modules.add('cloudbase'); }
    if (/^src\/(?:native\/(?:window|startupReadiness)|app\/App\.tsx|features\/home\/HomePage\.tsx|main\.tsx)|^tests\/startup-readiness/.test(p))
      add('startup', 'startup-readiness');
    if (/^src\/components\/(?:Modal|Sheet|DatePicker|Confirm)/.test(p)) add('shared-interaction', 'todo', 'anniversary');
    if (/^(?:vite|capacitor)\.config/.test(p)) android = true;
    if (/^src\/features\/todo\/|^tests\/todo/.test(p))
      add('todo', 'todo', 'todo-concurrency');
    if (/^src\/features\/anniversary\/|^tests\/anniversary/.test(p)) {
      add('anniversary', 'anniversary', 'anniversary-storage');
      if (/date|timing|model\.ts$/i.test(p)) add('anniversary', 'anniversary-calendar');
      if (/photo|backup/i.test(p)) add('anniversary', 'anniversary-storage');
    }
    if (/^src\/features\/period\/|^tests\/period/.test(p)) {
      add('period', 'period');
      if (/recovery/i.test(p)) add('period', 'period-recovery');
    }
    if (/^src\/features\/home\/|^tests\/home-ux/.test(p)) add('home', 'home-ux');
    if (/^src\/(?:components|styles|assets)\/|^public\/assets\//.test(p))
      add('appearance', 'home-ux', 'decorations');
    if (/^src\/data\/|^src\/features\/cloud\/|^cloudbase\/|^tests\/cloudbase|^playwright\.cloudbase/.test(p)) {
      cloud = true; modules.add('cloudbase');
    }
    if (/^src\/data\//.test(p)) add('data-concurrency', 'todo-concurrency', 'cloud-reconcile', 'recovery-archive');
    if (/^src\/data\//.test(p) && !/^src\/data\/cloud/.test(p)
      || /^src\/features\/settings\/Backup/.test(p)) add('data', 'data-safety', 'todo-concurrency');
    if (/^src\/features\/settings\//.test(p) && !/Backup/.test(p)) add('settings', 'data-safety');
    if (/^src\/native\/|^tests-android\/|^android\//.test(p)) { android = true; modules.add('android'); }
    if (/^src\/native\/(?:back|window)|^tests-android\/interaction/.test(p)) nativeInteraction = true;
    if (/^src\/PwaUpdate|^src\/pwa|^scripts\/pwa-|^tests\/pwa/.test(p)) add('pwa', 'pwa-update');
    if (/^src\/pwa|^src\/PwaUpdate|^scripts\/pwa-|^tests\/(?:pages|pwa)|^public\/(?:review|icons|manifest)|^vite\.config/.test(p))
      pages = true;
    if (/^public\/review\//.test(p)) add('review', 'review-evidence');
    if (/^tests\/.*\.spec\.ts$/.test(p) && !/\/(?:cloudbase|ci-smoke|pages|pwa)\.spec\.ts$/.test(p)) web.add(p);
  }
  if (!modules.size && changed.some(p => /^src\//.test(p))) add('shared-logic', 'todo', 'period', 'anniversary');
  if (full) { cloud = true; android = true; pages = true; }
  const reasons = [
    ...(tier === 'formal' ? ['formal release'] : []),
    ...(tier === 'full' ? ['explicit full regression'] : []),
    ...(fullRequested ? ['critical change / architecture label'] : []),
    ...(migrations || schemaChanged ? ['database migration / schema change'] : []),
  ];
  // Shared by the PR gate and the reusable ART workflow, including gate changes.
  const nativeDelta = full || changed.some(p => /^android\/|^tests-android\/|^scripts\/(?:PackAndroidWeb|VerifyAndroidWeb|test-android|write-web-inventory)|^scripts\/ci-(?:plan|run)(?:\.test)?\.mjs$|^\.github\/workflows\/(?:verify-pr|android-delta-tests)\.yml$/.test(p));
  return { tier, draft: false, full, reasons, modules: [...modules].sort(), smoke: true, cloud, android, pages, nativeDelta,
    webTests: [...web].sort(), androidInteraction: nativeInteraction || full,
    androidCloudSuite: full || cloud };
}

function git(...args) { return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim(); }

function ghApiJson(path) {
  return JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));
}

export function treesIdentical(a, b) {
  try {
    execFileSync('git', ['diff', '--quiet', a, b, '--']);
    return true;
  } catch {
    return false;
  }
}

function readPrPlanArtifact(runId, headSha) {
  const dir = mkdtempSync(join(tmpdir(), 'cozy-pr-plan-'));
  try {
    execFileSync('gh', [
      'run', 'download', String(runId),
      '-R', 'yez780055-cell/cozy-days-app',
      '-n', `validation-plan-${headSha}`,
      '--dir', dir,
    ], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    return JSON.parse(readFileSync(join(dir, 'ci-test-plan.json'), 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function verifyMergedPrChecks(sourceSha, changedFiles, requiredPlan, {
  readApi = ghApiJson,
  sameTree = treesIdentical,
  readPrPlan = readPrPlanArtifact,
  treeOf = sha => git('rev-parse', '--verify', sha + '^{tree}'),
} = {}) {
  const coreInfra = changedFiles.some(p =>
    /^(?:vite\.config\.ts|package(?:-lock)?\.json|playwright.*\.ts|scripts\/ci-(?:plan|run)(?:\.test)?\.mjs)$/.test(p));
  if (coreInfra) return { verified: false, reason: 'core build or CI policy changed' };
  try {
    const pulls = readApi(`repos/yez780055-cell/cozy-days-app/commits/${sourceSha}/pulls`);
    const merged = (Array.isArray(pulls) ? pulls : []).find(
      pr => pr.merged_at && pr.merge_commit_sha === sourceSha && /^[a-f0-9]{40}$/.test(pr.head?.sha || ''),
    );
    if (!merged) return { verified: false, reason: 'no matching merged PR found' };
    if (!sameTree(merged.head.sha, sourceSha)) {
      return { verified: false, reason: 'merge tree differs from PR head' };
    }
    const runsData = readApi(
      `repos/yez780055-cell/cozy-days-app/actions/workflows/verify-pr.yml/runs?head_sha=${merged.head.sha}&event=pull_request&status=completed&per_page=20`,
    );
    const prRun = (runsData?.workflow_runs ?? []).find(
      run => run.head_sha === merged.head.sha
        && run.event === 'pull_request'
        && run.status === 'completed'
        && run.conclusion === 'success',
    );
    if (!prRun) return { verified: false, reason: 'no successful verify-pr.yml run for PR head' };
    const prPlan = readPrPlan(prRun.id, merged.head.sha);
    // pull_request checks out a synthetic merge. Preserve its SHA and compare
    // its exact tree with main before reusing any desktop test results.
    const matchingSource = prPlan?.source === merged.head.sha || (
      prPlan?.prHead === merged.head.sha && /^[a-f0-9]{40}$/.test(prPlan.source)
      && prPlan.testedTree === treeOf(sourceSha)
    );
    if (!matchingSource || prPlan.tier !== 'pr' || prPlan.draft !== false || prPlan.smoke !== true) {
      return { verified: false, reason: 'PR validation-plan provenance mismatch' };
    }
    if (!prPlan.full) {
      const coveredTests = new Set(Array.isArray(prPlan.webTests) ? prPlan.webTests : []);
      const missingTests = (requiredPlan?.webTests ?? []).filter(test => !coveredTests.has(test));
      if (missingTests.length) {
        return { verified: false, reason: `PR plan missing webTests: ${missingTests.join(', ')}` };
      }
      if (requiredPlan?.pages && prPlan.pages !== true) {
        return { verified: false, reason: 'PR plan did not cover pages checks' };
      }
    }
    return { verified: true, prNumber: merged.number, headSha: merged.head.sha, runId: prRun.id };
  } catch (error) {
    return { verified: false, reason: `PR verification lookup failed: ${error?.message || 'unknown'}` };
  }
}

export function collectPlan(env = process.env, readReleases = publishedReleases, verifyPr = verifyMergedPrChecks) {
  const event = env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')) : {};
  const tier = env.CI_TEST_TIER || 'pr';
  const draft = tier === 'pr' && (env.CI_PR_DRAFT !== undefined ? env.CI_PR_DRAFT === 'true' : event.pull_request?.draft === true);
  const labels = (event.pull_request?.labels ?? []).map(label => label.name);
  const fullRequested = env.CI_FULL === 'true' || labels.some(label => ['ci:full', 'critical-change', 'architecture'].includes(label));
  const shell = Number(env.CI_TARGET_SHELL ?? 3);
  if (![2, 3].includes(shell)) throw new Error('Unsupported target shell');
  let base = env.CI_CHANGE_BASE || event.pull_request?.base?.sha;
  if (!base) {
    // Explicit full validation needs no release baseline and never narrows its tests.
    base = ['formal', 'full'].includes(tier) || fullRequested
      ? 'HEAD' : selectPublishedWebBaseline(readReleases(), shell).tag_name;
  }
  const baseSha = git('rev-parse', '--verify', '--end-of-options', base + '^{commit}');
  const sourceSha = git('rev-parse', 'HEAD');
  const paths = git('diff', '--name-only', '-z', baseSha, 'HEAD', '--').split('\0').filter(Boolean);
  const schemaChanged = draft ? false : git('diff', '--unified=0', baseSha, 'HEAD', '--',
    'src/data/database.ts', 'src/data/localDatabase.ts', 'src/data/periodDatabase.ts', 'cloudbase',
    // Numbered SQL migrations already force the full gate by path. Avoid loading
    // their potentially large generated data into the schema-text detector.
    ':(exclude)cloudbase/[0-9]*.sql')
    .split('\n').some(line => /^[+-](?![+-])/.test(line)
      && /(?:\.version\s*\(|\.stores\s*\(|\.upgrade\s*\(|\b(?:DATABASE_VERSION|SCHEMA_VERSION)\b|\b(?:CREATE|ALTER|DROP)\s+(?:TABLE|SCHEMA|COLUMN)\b)/i.test(line));
  const plan = planTests(paths, { tier, schemaChanged, fullRequested, draft });
  let prVerification = { verified: false, reason: 'not applicable' };
  if (tier === 'candidate' && !plan.full && env.CI_REUSE_PR_WEB === 'true') {
    prVerification = verifyPr(sourceSha, paths, plan);
  }
  return {
    ...plan,
    reusePrWebChecks: prVerification.verified,
    prVerification,
    targetShell: shell,
    base: baseSha,
    source: sourceSha,
    ...(tier === 'pr' && event.pull_request ? {
      prHead: event.pull_request.head?.sha,
      testedTree: git('rev-parse', 'HEAD^{tree}'),
    } : {}),
    changedFiles: paths,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = collectPlan();
  writeFileSync('ci-test-plan.json', JSON.stringify(plan, null, 2) + '\n');
  console.log(JSON.stringify(plan, null, 2));
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `native=${plan.nativeDelta}\nmode=${plan.draft ? 'draft' : 'formal-pr'}\n`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    '## Validation plan\n\nTier: **' + (plan.draft ? 'draft' : plan.full ? 'full' : plan.tier) + '**\n\nModules: '
    + (plan.modules.join(', ') || 'build and smoke only') + '\n\nPR reuse: '
    + (plan.reusePrWebChecks ? `verified (#${plan.prVerification.prNumber})` : plan.prVerification.reason)
    + '\n\nFull gate: ' + (plan.reasons.join('; ') || 'not requested') + '\n');
}
