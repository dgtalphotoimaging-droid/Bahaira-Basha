#!/usr/bin/env node
/* live server suites: protocol tests, then the real game client */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const env = Object.assign({}, process.env, { NISK_ROOT: ROOT });
let failed = 0;

function run(label, file, prelude) {
  let target = file;
  if (prelude) {
    const stub = fs.readFileSync(path.join(__dirname, 'stub.js'), 'utf8');
    const html = fs.readFileSync(path.join(ROOT, 'nisk.html'), 'utf8');
    const body = html.match(/<script>([\s\S]*)<\/script>/)[1];
    const test = fs.readFileSync(path.join(__dirname, file), 'utf8');
    target = path.join(os.tmpdir(), 'nisk-net-' + label + '.js');
    fs.writeFileSync(target, stub + '\n' + body + '\n' + test);
  }
  try {
    const out = execFileSync(process.execPath, [target], { encoding: 'utf8', timeout: 120000, env });
    const pass = (out.match(/^PASS/gm) || []).length;
    console.log('  ' + label.padEnd(8) + pass + ' passed');
    if ((out.match(/^FAIL/gm) || []).length) { console.log(out); failed++; }
  } catch (e) {
    console.log('  ' + label.padEnd(8) + 'crash');
    console.log((e.stdout || '') + (e.stderr || ''));
    failed++;
  } finally {
    if (prelude) { try { fs.unlinkSync(target); } catch (err) {} }
  }
}

run('server', path.join(__dirname, 'net.js'), false);
run('coop', 'coop.js', true);

console.log(failed ? '\n' + failed + ' suite(s) failed' : '\nall network suites passed');
process.exit(failed ? 1 : 0);
