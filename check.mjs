import { readFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
import { digest, json, key, query, assess, format } from './model.mjs';
import { isolated, replay, verifyBundle } from './knolo.mjs';

const args = process.argv.slice(2);
const explain = args[0] === '--why';
const folder = resolve(explain ? 'proof' : args[0] || 'proof');
const source = resolve(explain ? 'catalog.json' : args[1] || 'catalog.json');
const catalog = json(source);
const pin = json(join(folder, 'pin.json'));
assert.equal(digest(readFileSync(source)), pin.catalogSha256);
assert.equal(catalog.packages.length, pin.chunks);
const focus = catalog.packages.find(p => p.name === (explain ? args[1] : '@knolo/openclaw'));
assert(focus, 'Select a full name from node fit.mjs');
const bundle = json(join(folder, 'receipt.json'));
assert.equal(bundle.receipt.query, query(catalog.packages.find(p => key(p) === 'openclaw')));
assert.deepEqual(bundle.policy, json(join(folder, 'policy.json')));
assert.equal(bundle.receipt.stateRoot, pin.stateRoot);
assert.equal(bundle.receipt.hitCount, 1);
await isolated(async ctx => {
  const { verify, cite } = verifyBundle(ctx.cli, folder);
  assert.equal(verify, readFileSync(join(folder, 'verify.json'), 'utf8'));
  assert.equal(cite, readFileSync(join(folder, 'cite.json'), 'utf8'));
  const { config, ids } = await replay(ctx, folder, catalog, pin);
  assert.equal(ids.size, pin.chunks);
  assert.equal(ids.get('openclaw').objectId, bundle.receipt.returned[0].objectId);
  if (explain) {
    const { text, id } = ids.get(key(focus));
    const fresh = join(ctx.home, 'fresh');
    mkdirSync(fresh);
    copyFileSync(join(folder, 'skills.v5'), join(fresh, 'skills.v5'));
    ctx.cli('receipt', 'export', id, '--config', config, '--redact', '--out', join(fresh, 'receipt.json'));
    const output = verifyBundle(ctx.cli, fresh);
    console.log(text + '\nCurrent Node ' + process.version + ' | ' + assess(focus, process.version));
    console.log('Query integrity checked.');
    if (args[2] === '--save') {
      assert(args[3], 'Choose a new directory');
      const dest = resolve(args[3]);
      mkdirSync(dest);
      for (const file of ['skills.v5', 'receipt.json']) copyFileSync(join(fresh, file), join(dest, file));
      console.log(output.verify + output.cite);
    }
    return;
  }
  console.log(format({ node: process.version, catalog: pin.catalogSha256, image: pin.sha256,
    stateRoot: pin.stateRoot, mcpTopHitsMatched: ids.size, packages: catalog.packages.map(p => p.name),
    savedReceipt: JSON.parse(verify), citation: JSON.parse(cite) }).trimEnd());
});
