import { assess, digest, format, json } from './model.mjs';
import semver from 'semver';

const catalog = json(new URL('./catalog.json', import.meta.url));
const pin = json(new URL('./proof/pin.json', import.meta.url));
if (digest(format(catalog)) !== pin.catalogSha256) throw Error('Catalog differs from the saved pin');
const [runtime = process.version, ...names] = process.argv.slice(2);
if (!semver.valid(runtime)) throw Error('Supply an exact Node version or run without arguments.');
const selected = names.length ? [...new Set(names)].map(name => {
  const p = catalog.packages.find(item => item.name === name);
  if (!p) throw Error('Package outside this snapshot: ' + name);
  return p;
}) : catalog.packages;
console.log('Node ' + runtime + ' | npm snapshot ' + catalog.captured);
for (const p of selected) {
  const result = assess(p, runtime);
  console.log((p.name + '@' + p.version).padEnd(32), (p.engine ?? 'n/a').padEnd(12), result);
  if (result !== 'matches') process.exitCode = 1;
}
const matches = catalog.lts.filter(x => selected.every(p => assess(p, x.version) === 'matches'));
console.log('Common LTS releases sampled at capture:', matches.map(x => x.version).join(', ') || 'none verified');
console.log('Direct engines only. Host and dependency compatibility require separate checks.');
