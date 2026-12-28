import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import semver from 'semver';

export const digest = data => createHash('sha256').update(data).digest('hex');
export const json = file => JSON.parse(readFileSync(file, 'utf8'));
export const format = x => JSON.stringify(x, null, 2) + '\n';
export function key(p) {
  assert.match(p.name, /^(@knolo\/[a-z-]+|n8n-nodes-knolo)$/);
  return p.name.replace(/^@knolo\//, '').replace(/^n8n-nodes-knolo$/, 'n8n');
}
export const query = p => key(p).replaceAll('-', ' ') + ' runtime';

export function assess(p, runtime) {
  assert.ok(semver.valid(runtime), 'Expected an exact Node version');
  if (p.status === 404) return 'unavailable';
  assert.equal(p.status, 200);
  if (p.deprecated) return 'deprecated';
  if (p.engine !== p.sourceEngine) return 'manifest drift';
  if (p.engine === null) return 'undeclared';
  assert.ok(semver.validRange(p.engine));
  return semver.satisfies(runtime, p.engine) ? 'matches' : 'outside range';
}

export function cards(catalog) {
  const d = catalog.captured.slice(0, 10);
  const fingerprint = digest(format(catalog));
  const rows = catalog.packages.map(p => {
    const lines = [
      '# ' + query(p) + ' | ' + p.name + '@' + p.version,
      'Snapshot ' + d + ' UTC. Check npm availability before selecting a Node runtime.',
      'Repository engines.node = ' + (p.sourceEngine ?? 'undeclared') + '.',
    ];
    if (p.status === 404) {
      lines.push('npm exact version returned HTTP 404. Package index returned HTTP ' +
        p.catalogStatus + '. No public install was verified for this version.',
        'Do not turn a workspace requirement into an npm install recommendation. ' +
        'Refresh both records before retrying or reviewing a source build.');
    } else if (p.deprecated || p.engine !== p.sourceEngine) {
      lines.push('npm reports ' + (p.engine ?? 'no range') + '. Check deprecation and differences before choosing a runtime.');
    } else if (p.engine === null) {
      lines.push('npm HTTP 200. No engines.node declaration. Compatibility is unknown. ' +
        'Check host constraints and run the integration on the intended runtime. Do not inherit the CLI minimum.');
    } else {
      lines.push('npm HTTP 200. Published engines.node = ' + p.engine + '.',
        'LTS releases matching this direct constraint at capture: ' +
        (catalog.lts.filter(x => assess(p, x.version) === 'matches').map(x => x.version).join(', ') || 'none') + '.',
        'Also check host, peer and transitive dependency requirements before rollout.');
    }
    lines.push('Manifest: ' + p.source, 'Registry: ' + p.registry, 'Catalog SHA-256: ' + fingerprint);
    return { p, text: lines.join('\n') + '\n' };
  });
  assert.equal(new Set(rows.map(row => key(row.p))).size, rows.length);
  return rows;
}
