import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { digest, json, cards, key, query } from './model.mjs';

const bin = (pkg, command) => fileURLToPath(new URL(
  './node_modules/@knolo/' + pkg + '/bin/' + command + '.mjs', import.meta.url));

export async function isolated(fn) {
  const home = mkdtempSync(join(tmpdir(), 'runtime-fit-'));
  const opts = { cwd: home, env: { HOME: home, USERPROFILE: home, PATH: process.env.PATH } };
  function run(name, command, args) {
    return execFileSync(process.execPath, [bin(name, command), ...args],
      { ...opts, encoding: 'utf8', timeout: 30000, stdio: ['ignore','pipe','pipe'] });
  }
  const cli = (...args) => run('cli', 'knolo', args);
  const box = (...args) => JSON.parse(run('box', 'knolo-box', args));
  try { return await fn({ home, opts, cli, box }); }
  finally { rmSync(home, { recursive: true, force: true }); }
}

// Query an independently mounted copy through the official stdio server.
export async function replay(ctx, folder, catalog, pin) {
  const { home, cli, opts } = ctx;
  const config = join(home, 'mount.json');
  const file = join(home, 'copy.v5');
  const policy = join(home, 'copy-policy.json');
  copyFileSync(join(folder, 'skills.v5'), file);
  copyFileSync(join(folder, 'policy.json'), policy);
  assert.equal(digest(readFileSync(file)), pin.sha256);
  cli('verify', file);
  mkdirSync(join(home, 'audit'));
  cli('mount', 'add', 'sha256:' + pin.sha256, '--path', file, '--policy', policy,
    '--config', config, '--id', 'skills', '--agent', 'runtime-fit', '--audit-dir', join(home, 'audit'));
  const proc = spawn(process.execPath, [bin('mcp','knolo-mcp'), '--config',config],
    { ...opts, stdio: ['pipe','pipe','inherit'] });
  const stream = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  const timer = setTimeout(() => proc.kill(), 45000);
  let seq = 0;
  function send(msg) { proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n'); }
  async function rpc(method, params) {
    const id = ++seq;
    send({ method, params, id });
    for (;;) {
      const line = await stream.next();
      assert(!line.done, 'MCP server stopped or timed out');
      const msg = JSON.parse(line.value);
      if (msg.id !== id) continue;
      assert(!msg.error && !msg.result.isError, JSON.stringify(msg.error || msg.result.content));
      return msg.result;
    }
  }
  async function call(name, args) {
    return (await rpc('tools/call', { name, arguments: args })).structuredContent;
  }
  try {
    const ready = await rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {},
      clientInfo: { name: 'knolo-runtime-fit', version: '1.0.0' } });
    assert.equal(ready.serverInfo.name, 'knolo');
    send({ method: 'notifications/initialized' });
    const verified = (await call('knolo_verify', { imageId: 'skills' })).results[0];
    assert.equal(verified.valid, true);
    assert.equal(verified.stateRoot, pin.stateRoot);
    assert.equal((await call('knolo_status', {})).mounts[0].stateRoot, pin.stateRoot);
    const ids = new Map();
    for (const { p, text } of cards(catalog)) {
      const result = await call('knolo_search', { query: query(p), imageIds: ['skills'] });
      const hit = result.hits[0];
      assert.equal(hit?.stateRoot, pin.stateRoot, p.name);
      const { imageId, objectId, stateRoot } = hit;
      const object = await call('knolo_get', { imageId, objectId, stateRoot });
      const prefix = 'source: skills/' + key(p) + '/SKILL.md\nlocator: lines 1-' +
        text.split('\n').length + '\n\n';
      assert.equal(object.content.trim(), prefix + text.trim(), 'Top hit differs for ' + p.name);
      const id = result.receipts[0].receiptId;
      assert.match(id, /^qr_[0-9a-f]+$/);
      assert.equal(json(join(home, 'audit', id + '.json')).version, 'openclaw-knolo-query-v1');
      ids.set(key(p), { id, text, objectId });
    }
    return { config, ids };
  } finally {
    clearTimeout(timer);
    proc.stdin.end();
    proc.kill();
  }
}

export function verifyBundle(cli, folder) {
  const args = [join(folder, 'receipt.json'), '--pack', join(folder, 'skills.v5')];
  const verify = cli('receipt', 'verify', ...args);
  const cite = cli('receipt', 'cite', ...args);
  const checked = JSON.parse(verify);
  assert.equal(checked.ok, true);
  assert.equal(checked.integrity, 'record-and-replay');
  assert.equal(checked.decision, 'allow');
  assert.equal(checked.redactedCaller, true);
  const cited = JSON.parse(cite);
  assert.equal(cited.bundleSha256, 'sha256-' + digest(readFileSync(args[0])));
  assert.equal(cited.pack.byteSha256, digest(readFileSync(args[2])));
  return { verify, cite };
}
