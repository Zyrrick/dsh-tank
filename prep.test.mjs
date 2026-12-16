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
  assert.deepEqual(names,['BOJI 坦克评测','sidebar.right.pane.tab:boji-tank']);
  apply({tools:{register(){}},inject:(ns,fn)=>{
    assert.deepEqual(ns,['webServer']);fn({webServer:{register:r=>routes.push(r)}})
  }});
  assert.deepEqual(routes.map(r=>[r.path,r.auth]),[['/api/boji-plugin/dashboard','required'],['/api/boji-plugin/replay','required']]);
});
