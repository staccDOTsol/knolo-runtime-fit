import { join, resolve } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { json, key, cards, digest, format } from './model.mjs';
import { isolated, replay, verifyBundle } from './knolo.mjs';

const folder = resolve(process.argv[2] || 'rebuilt');
const source = resolve(process.argv[3] || 'catalog.json');
assert(!existsSync(folder), 'Use an unused output directory to preserve previous proofs.');
const catalog = json(source);
assert.equal(readFileSync(source, 'utf8'), format(catalog), 'Use registry.mjs output unchanged');
await isolated(async ctx => {
  const { home, box, cli } = ctx;
  const config = join(home, 'box.json');
  const skills = join(home, 'skills');
  mkdirSync(join(home, 'managed'));
  for (const { p, text } of cards(catalog)) {
    const path = join(skills, key(p));
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, 'SKILL.md'), text);
  }
  const init = box('init', '--config', config, '--skills', skills, '--managed-skills',
    join(home, 'managed'), '--agent', 'publisher');
  box('build', '--config', config);
  const out = join(home, 'share');
  const report = box('export', '--config', config, '--out', out, '--scope', 'skills', '--license', 'Apache-2.0');
  assert(report.ok && !report.findings.length && !report.overrides.length && report.images.length === 1);
  const { sha256, stateRoot, chunks } = report.images[0];
  assert.equal(chunks, catalog.packages.length);
  const pin = { sha256, stateRoot, chunks, catalogSha256: digest(readFileSync(source)) };
  copyFileSync(join(init.output, 'policy.json'), join(out, 'policy.json'));
  const { config: mount, ids } = await replay(ctx, out, catalog, pin);
  cli('receipt', 'export', ids.get('openclaw').id, '--config', mount, '--redact', '--out', join(out, 'receipt.json'));
  const { verify, cite } = verifyBundle(cli, out);
  mkdirSync(folder);
  for (const name of ['skills.v5', 'policy.json', 'receipt.json']) copyFileSync(join(out, name), join(folder, name));
  writeFileSync(join(folder, 'pin.json'), format(pin));
  writeFileSync(join(folder, 'verify.json'), verify);
  writeFileSync(join(folder, 'cite.json'), cite);
  console.log(format(pin) + verify + cite);
});
