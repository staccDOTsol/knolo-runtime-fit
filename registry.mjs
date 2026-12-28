// Collect only release facts. No package code is downloaded or executed here.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import semver from 'semver';

const revision = '386962ea771253944ed2f33ac99b098270770d76';
const workspaces = ['cli', 'box', 'mcp', 'core', 'knolo-tools', 'ai-sdk',
  'openai-agents', 'n8n-nodes-knolo', 'mastra', 'langchain', 'llamaindex', 'openclaw'];
const index = 'https://nodejs.org/dist/index.json';
const schedule = 'https://raw.githubusercontent.com/nodejs/Release/main/schedule.json';

async function read(url, allowMissing = false) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
  if (allowMissing && response.status === 404) return null;
  assert.equal(response.status, 200, url + ' returned ' + response.status);
  return response.json();
}
const captured = new Date().toISOString();
const day = captured.slice(0, 10);
const timeline = await read(schedule);
const releases = await read(index);
const lts = [];
for (const [line, dates] of Object.entries(timeline)) {
  if (!dates.lts || dates.lts > day || dates.end <= day) continue;
  const latest = releases.filter(row => row.version.startsWith(line + '.') && row.lts && row.date <= day)
    .sort((a, b) => semver.rcompare(a.version, b.version))[0];
  assert.ok(latest, 'No LTS release found for ' + line);
  lts.push({ version: latest.version, released: latest.date, end: dates.end });
}
assert.ok(lts.length > 0);
const packages = [];
for (const workspace of workspaces) {
  const source = 'https://raw.githubusercontent.com/HiveForensics-AI/knolo-core/' +
    revision + '/packages/' + workspace + '/package.json';
  const manifest = await read(source);
  const { name, version } = manifest;
  assert.equal(manifest.license, 'Apache-2.0');
  assert.ok(/^(@knolo\/[a-z-]+|n8n-nodes-knolo)$/.test(name) && semver.valid(version));
  const base = 'https://registry.npmjs.org/' + name.replace('/', '%2F');
  const registry = base + '/' + version;
  const published = await read(registry, true);
  const entry = { name, version, source, sourceEngine: manifest.engines?.node ?? null, registry };
  if (published) {
    assert.equal(published.name, name);
    assert.equal(published.version, version);
    assert.match(published.dist.integrity, /^sha512-/);
    Object.assign(entry, { status: 200, engine: published.engines?.node ?? null,
      integrity: published.dist.integrity, deprecated: !!published.deprecated });
  } else {
    // A missing version endpoint alone is insufficient. Cross-check the package index.
    const catalog = await read(base, true);
    assert.ok(!catalog || !Object.hasOwn(catalog.versions, version), 'Inconsistent npm metadata');
    Object.assign(entry, { status: 404, catalogStatus: catalog ? 200 : 404, engine: null });
  }
  for (const range of [entry.engine, entry.sourceEngine]) {
    if (range !== null) assert.ok(range.trim() && semver.validRange(range));
  }
  console.log(name, version, entry.status, entry.engine, entry.sourceEngine);
  packages.push(entry);
}
const data = { captured, revision, index, schedule, lts, packages };
writeFileSync(process.argv[2] ?? 'catalog.json', JSON.stringify(data, null, 2) + '\n', {flag: 'wx'});
