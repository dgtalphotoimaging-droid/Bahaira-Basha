#!/usr/bin/env node
/* the resilience suite needs the browser harness plus a live server */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const stub = fs.readFileSync(path.join(__dirname, 'stub.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'nisk.html'), 'utf8');
const game = html.match(/<script>([\s\S]*)<\/script>/)[1];
const test = fs.readFileSync(path.join(__dirname, 'resilience.js'), 'utf8');
const tmp = path.join(os.tmpdir(), 'nisk-resilience.js');
fs.writeFileSync(tmp, stub + '\n' + game + '\n' + test);

try {
  const out = execFileSync(process.execPath, [tmp], {
    encoding: 'utf8', timeout: 120000,
    env: Object.assign({}, process.env, { NISK_ROOT: ROOT })
  });
  const pass = (out.match(/^PASS/gm) || []).length;
  console.log('  resilience ' + pass + ' passed');
  if ((out.match(/^FAIL/gm) || []).length) { console.log(out); process.exit(1); }
} catch (e) {
  console.log((e.stdout || '') + (e.stderr || ''));
  process.exit(1);
} finally {
  try { fs.unlinkSync(tmp); } catch (e) {}
}
