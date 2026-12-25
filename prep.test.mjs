import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { makePrepTools, preparationProtocol } from './prep.js';
import { apply } from './index.js';

test('official prep separates training/holdout and freezes only the same verified CEL',async()=>{
  const calls=[];
  const client={async trial(args,_sig,limits){calls.push({args,limits});return {opponent:args.opponent,status:'complete',counts:{win:1,loss:1,draw:0}};}};
  let captured;
  const tools=makePrepTools(client,{cooldownMs:0,onResult:r=>{captured=r;},send:async()=>new Response(JSON.stringify({result:{structuredContent:{scenarios:[{},{},{}]}}}))});
  const invoke=async(n,a={})=>JSON.parse(await tools.find(t=>t.name==='tank_agent_'+n).execute(a));
  const {id,prompt}=await invoke('prepare');
  assert.match(prompt,/最多使用 4 次 preview_elimination_strategy 和 8 次/);
  await invoke('preview',{id,source:'{}'});
  for (const seed of [1729,8191]) for(const opponent of ['normal','hard']){
    assert.equal((await invoke('train',{id,source:'{}',seed,opponent})).status,'complete');
  }
  assert.equal((await invoke('freeze',{id,source:'{forward:true}'})).status,'error');
  const finish=await invoke('freeze',{id,source:'{}',modelId:'local-test'});
  assert.equal(finish.protocol,preparationProtocol);
  assert.equal(finish.heldOutSeed,31013);
  assert.deepEqual(captured,finish);
  assert.equal((await invoke('freeze',{id,source:'{}'})).status,'error');
  assert.deepEqual(calls.map(x=>x.args.maps),[8,8,8,8,2,2,2]);
});

test('browser registers the tab and host registers protected same-origin resources',()=>{
  let module; const names=[],routes=[];
  vm.runInNewContext(fs.readFileSync(new URL('./client.js',import.meta.url),'utf8'),{
    window:{__ModuleLoader__:{load(x){module=x;}}}
  });
  const client=module.factory(n=>{assert.equal(n,'react');return {createElement(){}};});
  client.apply({effect:fn=>fn(),sidebarRightTabs:{register:d=>names.push(d.guide[0].title())},
    slots:{inject:(_n,f)=>f(),register:({name,key})=>names.push(name+':'+key)}});
  assert.deepEqual(names,['模型能力评测','sidebar.right.pane.tab:dsh-tank']);
  apply({tools:{register(){}},inject:(ns,fn)=>{
    assert.deepEqual(ns,['webServer']);fn({webServer:{register:r=>routes.push(r)}})
  }});
  assert.deepEqual(routes.map(r=>[r.path,r.auth]),[
    ['/api/tank-plugin/dashboard','required'],
    ['/api/tank-plugin/replay','required'],
    ['/api/tank-plugin/demo','required']
  ]);
});

test('Web panel compares only complete results against same model, protocol and held-out maps',()=>{
  let mod,Panel;
  const prior={modelId:'test-model',protocol:preparationProtocol,heldOutSeed:31013,samples:1,counts:{easy:[1,2,1]}};
  const report={modelId:'test-model',protocol:preparationProtocol,heldOutSeed:31013,status:'complete',
    rows:[{opponent:'easy',counts:{win:2,loss:2,draw:0,error:0}}]};
  const data={result:report,prepared:[prior]};
  const React={createElement:(type,props,...children)=>({type,props,children}),Fragment:'fragment',
    useState:v=>[v===null?data:v,()=>{}],useEffect(){}};
  vm.runInNewContext(fs.readFileSync(new URL('./client.js',import.meta.url),'utf8'),{
    window:{__ModuleLoader__:{load(v){mod=v;}}}
  });
  mod.factory(()=>React).apply({effect:f=>f(),sidebarRightTabs:{register(){}},
    slots:{inject:(_n,f)=>f(),register:(_d,p)=>{Panel=p;}}});
  const scan=x=>[x,...(x?.children??[]).flatMap(scan)];
  const comparison=scan(Panel()).find(x=>typeof x?.type==='function'&&x.type.name==='SameModelReference').type;
  assert.ok(JSON.stringify(comparison({run:report,catalog:[prior]})).includes('+25 个百分点'));
  for(const alt of [{status:'invalid'},{modelId:'another'},{heldOutSeed:31014},{protocol:'other'}]){
    assert.equal(comparison({run:{...report,...alt},catalog:[prior]}),null);
  }
});

test('preparation uses the selected local service and preserves the recorded holdout sample',async()=>{
  const environment={DSH_TANK_URL:'http://127.0.0.1:19100'};
  const tools=makePrepTools({}, {environment, send:async url=>{
    assert.equal(url.href,environment.DSH_TANK_URL+'/mcp');
    return Response.json({result:{structuredContent:{scenarios:[{},{},{}]}}});
  }});
  const invoke=async(n,a={})=>JSON.parse(await tools.find(t=>t.name==='tank_agent_'+n).execute(a));
  const {id,protocol,prompt}=await invoke('prepare');
  assert.ok(prompt.includes(environment.DSH_TANK_URL+'/mcp'));
  assert.doesNotMatch(prompt,/\{\{[^}]+\}\}/);
  assert.equal((await invoke('preview',{id,source:'{}'})).previewCalls,1);
  const read=name=>JSON.parse(fs.readFileSync(new URL(name,import.meta.url),'utf8'));
  const sample=read('./protocol/prepared-reference.json').find(r=>r.modelId==='gpt-6.3-astra');
  const replay=read('./demo-replay.json');
  assert.equal(sample.protocol,protocol);
  assert.equal(sample.heldOutSeed,replay.seed);
  assert.equal(sample.sourceSha256,replay.sourceSha256);
  assert.deepEqual(sample.counts,{easy:[3,0,1],normal:[0,4,0],hard:[2,2,0]});
});

test('service errors do not consume budget, script errors do, and freeze reports missing items and partial failures', async () => {
  const incidents = [];
  const rejected = [];
  let trainAttempt = 0;
  const client = {
    async trial(args) {
      trainAttempt++;
      if (trainAttempt === 1) throw Object.assign(new Error('429 busy'), { code: 'throttled' });
      if (trainAttempt === 2) throw Object.assign(new Error('syntax fail'), { code: 'invalid_script' });
      if (args.seed === 31013 && args.opponent === 'normal') throw Object.assign(new Error('offline'), { code: 'service_unreachable' });
      return {
        seed: args.seed,
        opponent: args.opponent,
        status: 'complete',
        counts: { win: 1, loss: 1, draw: 0, error: 0 },
        rounds: [
          { seed: args.seed, start: 1, result: 'win', seconds: 10, reason: 'elimination', failures: [] },
          { seed: args.seed, start: 2, result: 'loss', seconds: 12, reason: 'elimination', failures: [] }
        ]
      };
    }
  };
  let previewAttempt = 0;
  const send = async () => {
    previewAttempt++;
    if (previewAttempt === 1) return new Response('', { status: 429 });
    return Response.json({ result: { structuredContent: { status: 'complete', scenarios: [{}, {}, {}] } } });
  };
  const tools = makePrepTools(client, {
    cooldownMs: 0,
    send,
    onIncident: inc => incidents.push(inc),
    onFreezeRejected: info => rejected.push(info)
  });
  const invoke = async (n, a = {}) => JSON.parse(await tools.find(t => t.name === 'tank_agent_' + n).execute(a));
  const { id } = await invoke('prepare');

  // Throttled preview should not consume budget
  const p0 = await invoke('preview', { id, source: '{}' });
  assert.equal(p0.status, 'service_error');
  assert.equal(p0.budgetConsumed, false);
  assert.equal(p0.previewCalls, 0);

  // Valid preview succeeds and counts 1
  const p1 = await invoke('preview', { id, source: '{}' });
  assert.equal(p1.previewCalls, 1);
  assert.equal(p1.remainingPreview, 3);
  assert.equal(p1.freezeChecklist.preview, true);

  // Throttled train does not consume budget
  const t0 = await invoke('train', { id, source: '{}', seed: 1729, opponent: 'normal' });
  assert.equal(t0.status, 'service_error');
  assert.equal(t0.budgetConsumed, false);
  assert.equal(t0.trainingCalls, 0);

  // Compile error train DOES consume budget
  const t1 = await invoke('train', { id, source: 'bad(', seed: 1729, opponent: 'normal' });
  assert.equal(t1.status, 'script_error');
  assert.equal(t1.budgetConsumed, true);
  assert.equal(t1.trainingCalls, 1);

  // Freeze rejected with exact missing checks
  const rej = await invoke('freeze', { id, source: '{}' });
  assert.equal(rej.status, 'error');
  assert.match(rej.message, /1729:normal/);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].missing.length, 4);

  // Complete all 4 combos for '{}'
  for (const seed of [1729, 8191]) {
    for (const opponent of ['normal', 'hard']) {
      const tr = await invoke('train', { id, source: '{}', seed, opponent });
      assert.equal(tr.status, 'complete');
    }
  }
  assert.equal(incidents.length, 2);

  // Freeze fails mid-way on normal -> preserves easy row, status incomplete
  const partial = await invoke('freeze', { id, source: '{}', modelId: 'test-model' });
  assert.equal(partial.status, 'incomplete');
  assert.equal(partial.blockedAt, 'normal');
  assert.equal(partial.rows.length, 1);
  assert.deepEqual(partial.skipped, ['normal', 'hard']);
});

test('replay API keeps live and historical demo strictly separated and validates multi-round replays', async () => {
  const tmpDir = fs.mkdtempSync(new URL('./.tmp-replay-', import.meta.url));
  const prevDir = process.env.DSH_TANK_REPLAY_DIR;
  process.env.DSH_TANK_REPLAY_DIR = tmpDir;
  try {
    const routes = new Map();
    apply({
      tools: { register() {} },
      inject: (_ns, fn) => fn({ webServer: { register: r => routes.set(r.path, r) } })
    });
    const callRoute = async (path, url) => {
      let status = 0, body = '';
      await routes.get(path).handler(
        { method: 'GET', url },
        { writeHead(s) { status = s; }, end(b) { body = b ?? ''; } }
      );
      return { status, body: body ? JSON.parse(body) : null };
    };
    // Live replay returns 404 when no run exists (never silently falls back to demo!)
    const liveMiss = await callRoute('/api/tank-plugin/replay', '/api/tank-plugin/replay');
    assert.equal(liveMiss.status, 404);
    // Sample replay returns historical demo with explicit replayKind
    const sampleHit = await callRoute('/api/tank-plugin/replay', '/api/tank-plugin/replay?sample=1');
    assert.equal(sampleHit.status, 200);
    assert.equal(sampleHit.body.replayKind, 'historical_demo');
    assert.equal(sampleHit.body.modelId, 'gpt-6.3-astra');
  } finally {
    if (prevDir === undefined) delete process.env.DSH_TANK_REPLAY_DIR;
    else process.env.DSH_TANK_REPLAY_DIR = prevDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('tank_trial is blocked while a prepared or first-draft evaluation is in progress', async () => {
  const registered = new Map();
  apply({ tools: { register: t => registered.set(t.name, t) } });
  const invoke = async (name, args = {}) => JSON.parse(await registered.get(name).execute(args));

  // Starting first-draft spec blocks standalone tank_trial
  await invoke('tank_benchmark_spec');
  const blockedFirst = await invoke('tank_trial', { source: '{}' });
  assert.equal(blockedFirst.status, 'error');
  assert.equal(blockedFirst.code, 'evaluation_in_progress');
  assert.match(blockedFirst.message, /首稿直测/);

  // Starting prepared evaluation blocks standalone tank_trial
  await invoke('tank_agent_prepare');
  const blockedPrep = await invoke('tank_trial', { source: '{}' });
  assert.equal(blockedPrep.status, 'error');
  assert.equal(blockedPrep.code, 'evaluation_in_progress');
  assert.match(blockedPrep.message, /8 次在线训练预算/);
});

test('tank_agent_local_referee enforces 256 planned rounds, counts failed runs, and reports unavailable without burning budget', async () => {
  // Without DSH_TANK_REFEREE_BIN and without runReferee -> unavailable, budget untouched
  const noBinTools = makePrepTools({}, { environment: {} });
  const invokeNoBin = async (n, a = {}) => JSON.parse(await noBinTools.find(t => t.name === 'tank_agent_' + n).execute(a));
  const prepNoBin = await invokeNoBin('prepare');
  assert.equal(prepNoBin.budgets.localRefereeRoundsMax, 256);
  assert.equal(prepNoBin.budgets.localRefereeAvailable, false);
  const unavail = await invokeNoBin('local_referee', { id: prepNoBin.id, sourceA: '{}', sourceB: '{}', maps: 8 });
  assert.equal(unavail.status, 'unavailable');
  assert.equal(unavail.budgetConsumed, false);
  assert.equal(unavail.localRoundsPlanned, 0);
  assert.equal(unavail.remainingLocalRounds, 256);

  // With injected runReferee -> counts planned rounds upfront (including failed runs) and enforces 256 cap
  let calls = 0;
  const localEvents = [];
  const tools = makePrepTools({}, {
    environment: {},
    onLocalReferee: e => localEvents.push(e),
    runReferee: async ({ maps, seedsList }) => {
      calls++;
      if (calls === 2) throw new Error('referee crashed');
      const usedSeeds = seedsList ?? Array.from({ length: maps }, (_, i) => 1000 + i);
      return {
        status: 'complete',
        report: {
          pairs: usedSeeds.map(seed => ({ seed })),
          summary: {
            mapsWon: [1, maps - 1],
            mapsTied: 0,
            mapsInvalid: 0,
            totals: [
              { wins: 2, losses: maps * 2 - 2, draws: 0, eliminations: 2, deaths: maps * 2 - 2, selfDestructs: 1 },
              { wins: maps * 2 - 2, losses: 2, draws: 0, eliminations: maps * 2 - 2, deaths: 2, selfDestructs: 0 }
            ]
          }
        }
      };
    }
  });
  const invoke = async (n, a = {}) => JSON.parse(await tools.find(t => t.name === 'tank_agent_' + n).execute(a));
  const prep = await invoke('prepare');
  assert.equal(prep.budgets.localRefereeAvailable, true);

  // Reject simultaneous maps + seeds
  const bothErr = await invoke('local_referee', { id: prep.id, sourceA: '{}', sourceB: '{}', maps: 2, seeds: '101,102' });
  assert.equal(bothErr.status, 'error');
  assert.match(bothErr.message, /不能同时指定/);

  // 1st run: 32 maps = 64 planned rounds
  const m1 = await invoke('local_referee', { id: prep.id, sourceA: '{}', sourceB: '{fire:true}', maps: 32 });
  assert.equal(m1.status, 'complete');
  assert.equal(m1.plannedRounds, 64);
  assert.equal(m1.localRoundsPlanned, 64);
  assert.equal(m1.remainingLocalRounds, 192);

  // 2nd run: fails mid-run, still counts 64 planned rounds (total 128)
  const m2 = await invoke('local_referee', { id: prep.id, sourceA: '{}', sourceB: '{fire:true}', maps: 32 });
  assert.equal(m2.status, 'error');
  assert.equal(m2.budgetConsumed, true);
  assert.equal(m2.localRoundsPlanned, 128);
  assert.equal(m2.remainingLocalRounds, 128);

  // 3rd + 4th runs with explicit seeds / maps reach 256
  const m3 = await invoke('local_referee', { id: prep.id, sourceA: '{}', sourceB: '{fire:true}', maps: 32 });
  assert.equal(m3.localRoundsPlanned, 192);
  const m4 = await invoke('local_referee', { id: prep.id, sourceA: '{}', sourceB: '{fire:true}', maps: 32 });
  assert.equal(m4.localRoundsPlanned, 256);
  assert.equal(m4.remainingLocalRounds, 0);

  // 5th run: exceeds 256 cap -> rejected before execution
  const m5 = await invoke('local_referee', { id: prep.id, sourceA: '{}', sourceB: '{fire:true}', seeds: '101' });
  assert.equal(m5.status, 'error');
  assert.match(m5.message, /本地裁判预算不足/);
  assert.equal(calls, 4);
  assert.equal(localEvents.length, 4);
});

test('/api/tank-plugin/demo serves bundled bot references and blocks POST during active evaluations', async () => {
  const routes = new Map();
  const registered = new Map();
  apply({
    tools: { register: t => registered.set(t.name, t) },
    inject: (_ns, fn) => fn({ webServer: { register: r => routes.set(r.path, r) } })
  });
  const callDemo = async (method, payload = null) => {
    let status = 0, body = '';
    const listeners = {};
    const req = {
      method,
      url: '/api/tank-plugin/demo',
      on(ev, fn) { listeners[ev] = fn; }
    };
    const res = {
      writeHead(s) { status = s; },
      end(b) { body = b ?? ''; }
    };
    const pending = routes.get('/api/tank-plugin/demo').handler(req, res);
    if (method === 'POST') {
      listeners.data?.(Buffer.from(JSON.stringify(payload ?? {})));
      listeners.end?.();
    }
    await pending;
    return { status, body: body ? JSON.parse(body) : null };
  };

  const getRes = await callDemo('GET');
  assert.equal(getRes.status, 200);
  assert.match(getRes.body.demoBot, /func /);
  assert.equal(getRes.body.sampleCel.trim(), '{}');
  assert.match(getRes.body.builtinReference, /arena\.route/);

  // Start prepared evaluation -> demo POST must return 409
  await registered.get('tank_agent_prepare').execute({});
  const blockedPost = await callDemo('POST', { action: 'preview', source: '{}' });
  assert.equal(blockedPost.status, 409);
  assert.match(blockedPost.body.message, /真实模型评测正在进行/);
});
