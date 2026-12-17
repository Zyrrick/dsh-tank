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
  assert.deepEqual(routes.map(r=>[r.path,r.auth]),[['/api/tank-plugin/dashboard','required'],['/api/tank-plugin/replay','required']]);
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
