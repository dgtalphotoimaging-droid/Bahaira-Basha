#!/usr/bin/env node
/* Runs the headless suites: each one is stub + game + assertions in a child process. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const stub = fs.readFileSync(path.join(__dirname, 'stub.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'nisk.html'), 'utf8');
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error('no <script> found in nisk.html'); process.exit(1); }
const game = m[1];

const suites = [
  ['gameplay', 'smoke.js'],
  ['seeding', 'seed.js'],
  ['world', 'world.js']
];

let failed = 0;
for (const [name, file] of suites) {
  const body = fs.readFileSync(path.join(__dirname, file), 'utf8');
  const tmp = path.join(os.tmpdir(), 'nisk-test-' + name + '.js');
  fs.writeFileSync(tmp, stub + '\n' + game + '\n' + body);
  try {
    const out = execFileSync(process.execPath, [tmp], {
      encoding: 'utf8', timeout: 120000,
      env: Object.assign({}, process.env, { NISK_ROOT: ROOT })
    });
    const pass = (out.match(/^PASS/gm) || []).length;
    console.log('  ' + name.padEnd(10) + pass + ' passed');
    if (out.includes('FAILURES') || (out.match(/^FAIL/gm) || []).length) {
      console.log(out);
      failed++;
    }
  } catch (e) {
    console.log('  ' + name.padEnd(10) + 'crash');
    console.log((e.stdout || '') + (e.stderr || ''));
    failed++;
  } finally {
    try { fs.unlinkSync(tmp); } catch (err) {}
  }
}

/* the server unit tests do not need the browser stub */
try {
  const out = execFileSync(process.execPath, [path.join(__dirname, 'raycast.js')], {
    encoding: 'utf8', timeout: 60000, env: Object.assign({}, process.env, { NISK_ROOT: ROOT })
  });
  const pass = (out.match(/^PASS/gm) || []).length;
  console.log('  ' + 'netcode'.padEnd(10) + pass + ' passed');
  if ((out.match(/^FAIL/gm) || []).length) { console.log(out); failed++; }
} catch (e) {
  console.log('  netcode    crash');
  console.log((e.stdout || '') + (e.stderr || ''));
  failed++;
}

console.log(failed ? '\n' + failed + ' suite(s) failed' : '\nall suites passed');
process.exit(failed ? 1 : 0);
