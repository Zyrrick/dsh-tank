import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { protocol, task, referenceProtocol, runBenchmark } from './benchmark.js';
import { apply } from './index.js';
const wait = async () => {};
const args = { source: '{}', modelId: 'example-model-snapshot' };
const complete = opponent => ({ opponent, status: 'complete', counts: { win: 2, loss: 1, draw: 1, error: 0 } });
test('registers DSH benchmark tools', () => {
  const names = [];
  apply({ tools: { register: t => names.push(t.name) } });
  assert.deepEqual(names, ['tank_rules','tank_trial','tank_benchmark_spec','tank_benchmark','tank_agent_prepare','tank_agent_preview','tank_agent_local_referee','tank_agent_train','tank_agent_freeze']);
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
  }}, args, undefined, { wait, references: [] });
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
test('same-model shows both results without a confirmed delta and rejects API-only baselines', async () => {
  const ref = { modelId: args.modelId, protocol: protocol.id, engineCommit: protocol.engineCommit,
    taskSha256: createHash('sha256').update(task).digest('hex'), measuredOn:'test fixture', attempts:2,
    settings:{protocol:referenceProtocol,entrypoint:'dsh headless'}, counts: Object.fromEntries(protocol.opponents.map(o => [o,[6,1,1]])) };
  const client = { trial: async a => complete(a.opponent) };
  const out = await runBenchmark(client, args, undefined, {wait, references:[ref,{...ref, protocol:'other'}, {...ref, settings:{temperature:0}}]});
  assert.equal(out.reference.rows.length, 1);
  assert.equal(out.reference.status, 'settings_unverified');
  assert.deepEqual(out.reference.rows[0].opponents.hard,{historical:{win:6,loss:1,draw:1},current:{win:2,loss:1,draw:1}});
});
test('compile rejection is a script error and has no measured rounds', async () => {
  const out = await runBenchmark({trial: async () => {
    throw Object.assign(new Error('compile'), {code:'invalid_script'});
  }}, args, undefined, {wait});
  assert.equal(out.status, 'script_error');
  assert.deepEqual(out.rows, []);
  assert.equal(out.blockedAt, 'easy');
});
test('shows the recorded reference catalog separately from a same-model comparison', async () => {
  const refs = [{
    modelId:'other-model', protocol:protocol.id, engineCommit:protocol.engineCommit,
    taskSha256:createHash('sha256').update(task).digest('hex'), measuredOn:'test fixture',
    attempts:1,totalAttempts:3,settings:{protocol:referenceProtocol,entrypoint:'dsh headless'},
    counts:Object.fromEntries(protocol.opponents.map(o=>[o,[2,1,1]]))
  }];
  const out=await runBenchmark({trial:async a=>complete(a.opponent)},args,undefined,{wait,references:refs});
  assert.equal(out.reference.status,'no_reference');
  assert.equal(out.referenceCatalog[0].sameModel,false);
  assert.equal(out.referenceCatalog[0].totalAttempts,3);
  assert.deepEqual(out.referenceCatalog[0].counts.easy,{win:2,loss:1,draw:1});
});

test('packaged task and guide still match the original first-draft measurements', async () => {
  const tools = [];
  apply({ tools: { register: tool => tools.push(tool) } });
  const invoke = async name => JSON.parse(await tools.find(t => t.name === name).execute({}));
  const spec = await invoke('tank_benchmark_spec');
  const digest = data => createHash('sha256').update(data).digest('hex');
  assert.equal(digest(spec.task), 'e17520a25cf35636c84a48607b0f369173b1e5282eb086cb8c1013a00e69679c');
  assert.equal(digest(spec.guide), '62412d675c26f3f4c06fa61f6b86883fde0d3666d376e5e0cf947c0e2df19685');
  assert.equal(spec.referenceCatalog.length, 3);
  assert.equal((await invoke('tank_rules')).scriptGuide, spec.strategyGuide);
});

test('benchmark lifecycle hooks report spec, per-tier progress, and completion cleanly', async () => {
  const events = [];
  const out = await runBenchmark(
    { trial: async a => complete(a.opponent) },
    args,
    undefined,
    {
      wait,
      references: [],
      onBegin: info => events.push(['begin', info.modelId]),
      onTierStart: info => events.push(['start', info.opponent]),
      onTierDone: info => events.push(['done', info.opponent, info.rows.length]),
      onResult: rep => events.push(['result', rep.status, rep.rows.length])
    }
  );
  assert.equal(out.status, 'complete');
  assert.deepEqual(events, [
    ['begin', 'example-model-snapshot'],
    ['start', 'easy'], ['done', 'easy', 1],
    ['start', 'normal'], ['done', 'normal', 2],
    ['start', 'hard'], ['done', 'hard', 3],
    ['result', 'complete', 3]
  ]);
});
