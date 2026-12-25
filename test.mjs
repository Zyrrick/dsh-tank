import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTrainingClient, makeTools } from './training.js';
import { apply } from './index.js';

const opts = { source: '{}', seed: 42 };
const round = (start, result) => ({
  seed: 42, start, result, reason: 'test_fixture', playTicks: 60,
  stats: { eliminations: result === 'win' ? 1 : 0, deaths: result === 'loss' ? 1 : 0, selfDestructs: 0 }
});
const report = () => ({
  seed: 42, opponent: 'easy', status: 'complete',
  totals: { wins: 1, losses: 0, draws: 1, eliminations: 1, deaths: 0, selfDestructs: 0 },
  rounds: [round(1, 'win'), round(2, 'draw')]
});
const reply = obj => Response.json(obj);
const withSend = send => createTrainingClient({ environment: {}, send });

test('uses only the local training endpoint, swaps starts, and returns a bounded summary', async () => {
  const client = withSend(async (url, req) => {
    assert.equal(url.href, 'http://127.0.0.1:8080/api/training/elimination');
    assert.deepEqual(JSON.parse(req.body), { source: '{}', seed: 42, maps: 1, opponent: 'easy' });
    assert.equal(req.method, 'POST');
    assert.equal(req.redirect, 'error');
    assert.equal(req.headers.Authorization, undefined);
    return reply(report());
  });
  const result = await client.trial(opts);
  assert.deepEqual(result.counts, { win: 1, loss: 0, draw: 1, error: 0 });
  assert.deepEqual(result.totals, { wins: 1, losses: 0, draws: 1, eliminations: 1, deaths: 0, selfDestructs: 0 });
  assert.deepEqual(result.rounds.map(r => [r.start, r.seconds, r.eliminations, r.deaths, r.selfDestructs]), [[1, 1, 1, 0, 0], [2, 1, 0, 0, 0]]);
});

test('registers trial and benchmark DSH tools; rules are available without network', async () => {
  const registered = [];
  apply({ tools: { register: tool => registered.push(tool) } });
  assert.deepEqual(registered.map(t => t.name), [
    'tank_rules',
    'tank_trial',
    'tank_benchmark_spec',
    'tank_benchmark',
    'tank_agent_prepare',
    'tank_agent_preview',
    'tank_agent_local_referee',
    'tank_agent_train',
    'tank_agent_freeze'
  ]);
  assert.deepEqual(JSON.parse(await registered[0].execute()).opponents, ['dumb', 'easy', 'normal', 'hard']);
  const trial = makeTools(withSend(async () => reply(report())))[1];
  assert.equal(JSON.parse(await trial.execute(opts)).maps, 1);
});

test('rejects out-of-bounds inputs and nonlocal addresses before sending', async () => {
  const neverSend = () => assert.fail('unexpected network request');
  for (const override of [{ source: ' ' }, { source: '中'.repeat(10923) },
    { maps: 4 }, { seed: null }, { seed: 2147483647 }, { opponent: 'custom' }])
    await assert.rejects(withSend(neverSend).trial({ ...opts, ...override }));
  for (const url of ['https://example.invalid', 'http://127.0.0.1/path', 'http://localhost:8080', 'http://user@127.0.0.1'])
    await assert.rejects(createTrainingClient({ environment: { DSH_TANK_URL: url }, send: neverSend }).trial(opts));
  await assert.rejects(withSend(neverSend).trial(opts, AbortSignal.abort()), /取消/);
});

test('does not retry throttling; conveys upstream source diagnostics', async () => {
  let calls = 0;
  await assert.rejects(withSend(async () => {
    calls++;
    return new Response('', { status: 429, headers: { 'Retry-After': '5' } });
  }).trial(opts), /等待 5 秒.*未自动重试/);
  assert.equal(calls, 1);
  await assert.rejects(withSend(async () => Response.json({ message: 'bad CEL' }, { status: 400 }))
    .trial(opts), /bad CEL/);
});

test('validates report and bounds response; does not expose opponent diagnostics', async () => {
  const invalid = report();
  invalid.status = 'invalid';
  invalid.totals.draws = 0;
  invalid.rounds[1] = { ...round(2, 'error'), failures: [
    { side: 'pilot', message: 'pilot\nproblem' }, { side: 'opponent', message: 'private diagnostic' }
  ] };
  const result = await withSend(async () => reply(invalid)).trial(opts);
  assert.equal(result.counts.error, 1);
  assert.equal(result.rounds[1].failures[0].message, 'pilot problem');
  assert.doesNotMatch(JSON.stringify(result), /private diagnostic/);
  await assert.rejects(withSend(async () => reply({ ...report(), totals: {} })).trial(opts), /不一致/);
  await assert.rejects(withSend(async () => new Response('x'.repeat(131073))).trial(opts), /回包过大/);
});
