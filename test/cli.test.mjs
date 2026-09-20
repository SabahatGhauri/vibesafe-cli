import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
function run(t, scenario = {}, args = [], extraEnv = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibesafe-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'scenario.fixture'), JSON.stringify(scenario));
  fs.writeFileSync(path.join(dir, 'event.fixture'), JSON.stringify(scenario.event || { pull_request: { number: 1 } }));
  for (const [name, content] of Object.entries(scenario.contents || { 'app.js': 'const value = 1;' })) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  const env = { ...process.env, NODE_OPTIONS: '', VIBESAFE_API_BASE: '',
    VIBESAFE_TEST_SCENARIO: path.join(dir, 'scenario.fixture'),
    VIBESAFE_API_KEY: 'vibesafe_sk_test_only', INPUT_API_KEY: 'vibesafe_sk_test_only',
    INPUT_FAIL_ON: 'critical', INPUT_MAX_FILES: '25', INPUT_FAIL_ON_INCOMPLETE: 'true',
    INPUT_COMMENT: 'false', GH_TOKEN: '', GITHUB_REPOSITORY: 'example/repo',
    GITHUB_EVENT_PATH: path.join(dir, 'event.fixture'), GITHUB_STEP_SUMMARY: path.join(dir, 'summary.md'),
    ...extraEnv };
  const result = spawnSync(process.execPath, ['--import', pathToFileURL(path.join(root, 'test/mock-fetch.mjs')).href, path.join(root, ENTRY), ...args],
    { cwd: dir, env, encoding: 'utf8', timeout: 10000 });
  assert.ifError(result.error);
  result.summary = fs.existsSync(env.GITHUB_STEP_SUMMARY) ? fs.readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8') : '';
  return result;
}

const ENTRY = 'cli.js';
test('clean scan produces structured output and exit 0', t => {
  const r = run(t, {}, ['app.js', '--json']);
  assert.equal(r.status, 0, r.stderr); const data = JSON.parse(r.stdout);
  assert.equal(data.files[0].score, 100); assert.equal(data.incomplete, false);
});
for (const [name, scenario] of Object.entries({
  unauthorized: { status: 401, body: { error: 'invalid key' } },
  unavailable: { status: 503 }, malformed: { raw: '<html>upstream error</html>' },
  missingFields: { body: {} }, invalidIssue: { body: { score: 100, issues: [null] } },
  timeout: { networkError: 'TimeoutError' },
  partial: { body: { score: 100, issues: [], coverage: { truncated: true } } },
  oversized: { contents: { 'app.js': 'x'.repeat(100001) } }
})) test(name + ' exits 2 even when findings are non-blocking', t => {
  const r = run(t, scenario, ['app.js', '--json', '--fail-on', 'never']);
  assert.equal(r.status, 2, r.stdout + r.stderr); assert.equal(JSON.parse(r.stdout).incomplete, true);
});
test('critical finding exits 1', t => {
  const r = run(t, { body: { score: 10, issues: [{ severity: 'critical', title: 'Secret' }] } }, ['app.js']);
  assert.equal(r.status, 1); assert.match(r.stdout, /Secret/);
});
test('warning threshold is configurable', t => {
  const s = { body: { score: 70, issues: [{ severity: 'warning', title: 'Warning' }] } };
  assert.equal(run(t, s, ['app.js']).status, 0);
  assert.equal(run(t, s, ['app.js', '--fail-on', 'warning']).status, 1);
});
test('file cap cannot hide unscanned files', t => {
  const r = run(t, { contents: { 'a.js': 'const a=1', 'b.js': 'const b=2' } }, ['.', '--max', '1', '--json']);
  assert.equal(r.status, 2); const data = JSON.parse(r.stdout);
  assert.equal(data.files.length, 1); assert.equal(data.limitReached, true);
});
test('environment variants are discovered and correctly classified', t => {
  const r = run(t, { contents: { '.env.production': 'EXAMPLE=value' }, expectedLanguage: 'Environment file' }, ['.', '--json']);
  assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).files.length, 1);
});
for (const args of [['--max', '-1'], ['--max', '0'], ['--max', '1x'], ['--fail-on', 'typo']]) {
  test('rejects invalid options ' + args.join(' '), t => assert.equal(run(t, {}, ['app.js', ...args]).status, 2));
}
test('missing key exits 2', t => assert.equal(run(t, {}, ['app.js'], { VIBESAFE_API_KEY: '' }).status, 2));
test('missing path exits 2', t => assert.equal(run(t, {}, ['missing.js']).status, 2));
