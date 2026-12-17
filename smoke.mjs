import v1 from './protocol/v1.json' with { type: 'json' };
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [dshRoot, installedEntry] = process.argv.slice(2);
if (!dshRoot) throw new Error('用法：node smoke.mjs <DSH npm 安装目录> [已安装插件入口]');
const require = createRequire(join(resolve(dshRoot), 'package.json'));
const load = name => import(pathToFileURL(require.resolve(name)));
const plugin = await import(installedEntry ? pathToFileURL(resolve(installedEntry)).href : './index.js');
const [{ Context }, { default: Sessions }, { default: Projections }, { default: SystemPrompt },
  { default: Tools }, Native] = await Promise.all([
  '@deepseek-ai/cordis', '@deepseek-ai/dsh-session', '@deepseek-ai/dsh-session-projection',
  '@deepseek-ai/dsh-system-prompt', '@deepseek-ai/dsh-tools', '@deepseek-ai/dsh-tool-registry-native'
].map(load));
const ctx = new Context();
try {
  for (const component of [Sessions, Projections, SystemPrompt, Tools, Native, plugin])
    await ctx.plugin(component);
  const call = async (name, args) => {
    const { results } = await ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'tank-check-' + name, name, arguments: JSON.stringify(args) }],
      signal: new AbortController().signal
    });
    assert.equal(results[0].result.isError, false, JSON.stringify(results[0].result.content));
    return JSON.parse(results[0].result.value);
  };
  assert.match((await call('tank_rules', {})).language, /CEL/);
  const source = await readFile(new URL('./sample.cel', import.meta.url), 'utf8');
  assert.equal((await call('tank_benchmark_spec', {})).protocol.id, v1.id);
  const report = await call('tank_benchmark', { source });
  assert.equal(report.status, 'complete', JSON.stringify(report));
  assert.deepEqual(report.rows.map(row => row.opponent), ['easy', 'normal', 'hard']);
  for (const row of report.rows) {
    assert.deepEqual(row.rounds.map(r => [r.seed, r.start]), [[1729,1],[1729,2],[1730,1],[1730,2]]);
    assert.equal(Object.values(row.counts).reduce((a,b) => a+b,0), 4);
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  await ctx.fiber.dispose();
}
