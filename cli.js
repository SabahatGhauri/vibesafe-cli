#!/usr/bin/env node
// VibeSafe CLI — scan code for security issues from the terminal.
//   vibesafe scan [path]        scan a file or folder (default: current dir)
//   VIBESAFE_API_KEY=...        your vibesafe_sk_ key (or pass --key)
// Exits non-zero when critical issues are found (great for CI/pre-commit).

import fs from 'node:fs';
import path from 'node:path';

const API = process.env.VIBESAFE_API_BASE || 'https://vibesafe-api.vercel.app/api/scan';
const VERSION = '1.0.0';

const EXT_LANG = {
  js:'JavaScript', jsx:'JavaScript', mjs:'JavaScript', cjs:'JavaScript',
  ts:'TypeScript', tsx:'TypeScript', py:'Python', java:'Java', cs:'.NET / C#',
  html:'HTML', htm:'HTML', css:'CSS', json:'JSON', jsonc:'JSON',
  env:'Environment file', md:'Markdown', markdown:'Markdown',
  yml:'YAML', yaml:'YAML', sql:'SQL',
};
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'out', 'vendor', '.vercel', 'coverage']);

// tiny ANSI helpers (respect NO_COLOR)
const useColor = !process.env.NO_COLOR && process.stdout.isTTY;
const c = (code, s) => useColor ? `\x1b[${code}m${s}\x1b[0m` : s;
const red = s => c('31', s), yellow = s => c('33', s), green = s => c('32', s), dim = s => c('2', s), bold = s => c('1', s), cyan = s => c('36', s);

function parseArgs(argv) {
  const a = { cmd: null, target: '.', key: process.env.VIBESAFE_API_KEY || '', failOn: 'critical', json: false, max: 50 };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t === '--key') a.key = argv[++i];
    else if (t === '--fail-on') a.failOn = argv[++i];
    else if (t === '--json') a.json = true;
    else if (t === '--max') a.max = Number(argv[++i]);
    else if (t === '-h' || t === '--help') a.cmd = 'help';
    else if (t === '-v' || t === '--version') a.cmd = 'version';
    else if (!a.cmd) a.cmd = t;
    else rest.push(t);
  }
  if (rest.length) a.target = rest[0];
  // Allow `vibesafe-scan ./src` (scan is the implicit command).
  if (a.cmd && ['scan','help','version'].indexOf(a.cmd) === -1) { a.target = a.cmd; a.cmd = 'scan'; }
  return a;
}

function detectLanguage(file) {
  const name = path.basename(file);
  return /^\.env(\..+)?$/i.test(name) ? 'Environment file' : EXT_LANG[(name.split('.').pop() || '').toLowerCase()];
}

function collectFiles(target, max) {
  const out = [];
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  const walk = dir => {
    if (out.length >= max) return;
    for (const name of fs.readdirSync(dir)) {
      if (out.length >= max) return;
      if (SKIP_DIRS.has(name) || name.startsWith('.git')) continue;
      const p = path.join(dir, name);
      const st = fs.lstatSync(p);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(p);
      else if (st.isFile() && detectLanguage(name)) out.push(p);
    }
  };
  walk(target);
  return out;
}

async function scanFile(file, key) {
  let code; try { code = fs.readFileSync(file, 'utf8'); } catch { return { file, error: 'cannot read file' }; }
  if (!code) return { file, score: 100, issues: [] };
  if (code.length > 100000) return { file, error: 'file exceeds the 100,000-character scan limit' };
  const lang = detectLanguage(file);
  try {
    const r = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
      body: JSON.stringify({ code, language: lang, source: 'cli' }),
      signal: AbortSignal.timeout(60000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return { file, error: data.error || `scan failed (${r.status})` };
    if (!data || !Number.isFinite(data.score) || data.score < 0 || data.score > 100 || !Array.isArray(data.issues)
      || data.issues.some(i => !i || !['critical', 'warning', 'info'].includes(i.severity))) {
      return { file, error: 'invalid scan response' };
    }
    if (data.coverage?.truncated) return { file, score: data.score, issues: data.issues, error: 'scan coverage is incomplete' };
    return { file, score: data.score, issues: data.issues };
  } catch (e) { return { file, error: e.message }; }
}

function printResult(res) {
  if (res.error) { console.log(`${yellow('⚠')}  ${res.file} — ${res.error}`); return; }
  const crit = res.issues.filter(i => i.severity === 'critical');
  const warn = res.issues.filter(i => i.severity === 'warning');
  const info = res.issues.filter(i => i.severity === 'info');
  const scoreStr = res.score >= 75 ? green(res.score) : res.score >= 50 ? yellow(res.score) : red(res.score);
  if (res.issues.length === 0) { console.log(`${green('✓')}  ${res.file}  ${dim('(' + res.score + '/100, clean)')}`); return; }
  console.log(`${crit.length ? red('✗') : yellow('•')}  ${bold(res.file)}  ${scoreStr}/100 ${dim('·')} ${red(crit.length + ' critical')} ${yellow(warn.length + ' warning')} ${dim(info.length + ' info')}`);
  for (const i of [...crit, ...warn]) {
    const tag = i.severity === 'critical' ? red('CRITICAL') : yellow('WARNING');
    console.log(`     [${tag}] ${i.title}${i.line ? dim(' (' + i.line + ')') : ''}`);
    if (i.after) console.log(`        ${dim('fix:')} ${green(i.after)}`);
  }
}

const HELP = `${bold('VibeSafe CLI')} v${VERSION} — scan code for security issues

${bold('Usage')}
  vibesafe-scan [path]        Scan a file or folder (default: current directory)

${bold('Options')}
  --key <key>       Your vibesafe_sk_ API key (or set VIBESAFE_API_KEY)
  --fail-on <lvl>   Exit non-zero on: critical (default) | warning | never
  --max <n>         Max files to scan (default 50)
  --json            Output raw JSON
  -h, --help        Show this help
  -v, --version     Show version

${bold('Examples')}
  export VIBESAFE_API_KEY=vibesafe_sk_...
  vibesafe-scan ./src
  vibesafe-scan app.js --fail-on warning

Get a free key at ${cyan('https://vibesafe.info')} → API keys.`;

async function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.cmd === 'version') { console.log('vibesafe-scan ' + VERSION); return; }
  if (!a.cmd || a.cmd === 'help') { console.log(HELP); return; }
  if (a.cmd !== 'scan') { console.log(`Unknown command "${a.cmd}".\n`); console.log(HELP); process.exitCode = 2; return; }
  if (!['critical', 'warning', 'never'].includes(a.failOn)) throw new Error('--fail-on must be critical, warning, or never');
  if (!Number.isSafeInteger(a.max) || a.max < 1) throw new Error('--max must be a positive integer');
  if (!a.key || !a.key.startsWith('vibesafe_sk_')) {
    console.error(red('No API key.') + ' Set VIBESAFE_API_KEY (or --key). Get one free at https://vibesafe.info → API keys.');
    process.exitCode = 2; return;
  }
  let files;
  try { files = collectFiles(a.target, a.max + 1); }
  catch (e) { console.error(red('Cannot read ' + a.target + ': ' + e.message)); process.exitCode = 2; return; }
  if (!files.length) { console.log(dim('No scannable files found in ' + a.target)); return; }
  const limitReached = files.length > a.max;
  files = files.slice(0, a.max);

  if (!a.json) console.log(dim(`VibeSafe: scanning ${files.length} file(s)…\n`));
  const results = [];
  for (const f of files) {
    const r = await scanFile(f, a.key);
    if (r) { results.push(r); if (!a.json) printResult(r); }
  }

  const crit = results.reduce((n, r) => n + (r.issues ? r.issues.filter(i => i.severity === 'critical').length : 0), 0);
  const warn = results.reduce((n, r) => n + (r.issues ? r.issues.filter(i => i.severity === 'warning').length : 0), 0);

  const incomplete = limitReached || results.some(r => r.error);
  if (a.json) { console.log(JSON.stringify({ files: results, criticals: crit, warnings: warn, incomplete, limitReached }, null, 2)); }
  else {
    console.log('\n' + bold(`Done: ${results.length} file(s) · ${red(crit + ' critical')} · ${yellow(warn + ' warning')}`));
    if (crit) console.log(dim('Fix criticals before deploying. Details + one-click fixes at https://vibesafe.info'));
  }

  const shouldFail = (a.failOn === 'critical' && crit > 0) || (a.failOn === 'warning' && (crit + warn) > 0);
  if (incomplete) console.error('Scan incomplete: one or more files failed or exceeded a scan limit.');
  process.exitCode = incomplete ? 2 : shouldFail ? 1 : 0;
}

main().catch(e => { console.error(red('vibesafe: ' + e.message)); process.exitCode = 2; return; });
