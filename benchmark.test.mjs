import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { protocol, task, runBenchmark } from './benchmark.js';
import { apply } from './index.js';
const wait = async () => {};
const args = { source: '{}', modelId: 'example-model-snapshot' };
const complete = opponent => ({ opponent, status: 'complete', counts: { win: 2, loss: 1, draw: 1, error: 0 } });
test('registers DSH benchmark tools', () => {
  const names = [];
  apply({ tools: { register: t => names.push(t.name) } });
  assert.deepEqual(names, ['tank_rules','tank_trial','tank_benchmark_spec','tank_benchmark']);
});
test('runs exact same source and fixture sequentially and no fabricated reference', async () => {
  const requested = [];
  let running = false;
  const output = await runBenchmark({trial: async a => {
    assert.equal(running, false);
    running = true;
    requested.push(a);
    await Promise.resolve();
    running = false;
    return complete(a.opponent);
  }}, args, undefined, { wait });
  assert.equal(output.status, 'complete');
  assert.equal(output.reference.status, 'no_reference');
  assert.deepEqual(requested, protocol.opponents.map(opponent => ({ source:'{}', opponent, seed:1729, maps:2 })));
});
test('invalid script is not a loss or a comparison', async () => {
  const out = await runBenchmark({ trial: async a => ({...complete(a.opponent), status:'invalid'}) }, args, undefined, {wait});
  assert.equal(out.status, 'script_error');
  assert.equal(out.rows.length, 1);
  assert.equal(out.reference.status, 'not_comparable');
});
test('transport error preserves earlier rounds but makes no comparison', async () => {
  const out = await runBenchmark({ trial: async a => {
    if (a.opponent === 'normal') throw new Error('local service busy');
    return complete(a.opponent);
  }}, args, undefined, {wait});
  assert.equal(out.status, 'incomplete');
  assert.equal(out.rows.length, 1);
  assert.equal(out.blockedAt, 'normal');
});
test('exact reference reports a percentage-point difference and rejects mismatched protocol', async () => {
  const ref = { modelId: args.modelId, protocol: protocol.id, engineCommit: protocol.engineCommit,
    taskSha256: createHash('sha256').update(task).digest('hex'), measuredOn:'test fixture', attempts:2,
    settings:{temperature:0}, counts: Object.fromEntries(protocol.opponents.map(o => [o,[6,1,1]])) };
  const client = { trial: async a => complete(a.opponent) };
  const out = await runBenchmark(client, args, undefined, {wait, references:[ref,{...ref, protocol:'other'}]});
  assert.equal(out.reference.rows.length, 1);
  assert.equal(out.reference.rows[0].opponents.hard.winRateDifferencePoints, -25);
});
test('compile rejection is a script error and has no measured rounds', async () => {
  const out = await runBenchmark({trial: async () => {
    throw Object.assign(new Error('compile'), {code:'invalid_script'});
  }}, args, undefined, {wait});
  assert.equal(out.status, 'script_error');
  assert.deepEqual(out.rows, []);
  assert.equal(out.blockedAt, 'easy');
});
