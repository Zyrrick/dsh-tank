import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { baseURL, bodyJSON } from './training.js';

const official = readFileSync(new URL('./BOJI_AGENT_PREPARATION.md', import.meta.url), 'utf8');
const guide = readFileSync(new URL('./BOJI_BOT_SCRIPTS.md', import.meta.url), 'utf8');
export const preparationProtocol = 'boji-agent-preparation-v1';
const sha = s => createHash('sha256').update(s).digest('hex');
const seeds = [1729, 8191], opponents = ['normal', 'hard'];
const checks = seeds.flatMap(s => opponents.map(o => s + ':' + o));
const heldOut = 31013;
const field = { type: 'string' };
const output = { schema: {type:'string'}, render: (_args,value) => [{type:'text',text:value}] };
const sourceField = { ...field, minLength: 1, maxLength: 32768 };
function source(s) {
 if (typeof s !== 'string' || !s.trim() || Buffer.byteLength(s) > 32768) throw Error('CEL 必须为 1–32768 字节。');
 return s;
}
export function makePrepTools(client, { environment = process.env, send = fetch, onResult = () => {}, onPreview = () => {}, onTraining = () => {}, onBegin = () => {}, cooldownMs = 5100 } = {}) {
 const runs = new Map();
 let tail = Promise.resolve(), nextTraining = 0;
 const get = id => { const r = runs.get(id); if (!r || r.finalizing) throw Error('此准备批次不存在或已冻结。'); return r; };
 function job(fn, signal) {
  const result = tail.then(async () => {
   await wait(Math.max(0,nextTraining-Date.now()), undefined, {signal});
   try { return await fn(); } finally { nextTraining = Date.now()+cooldownMs; }
  });
  tail = result.catch(()=>{});
  return result;
 }
 function tool(name, description, properties, required, execute, timeoutMs = 25_000) {
  return { name, description, parameters: {type:'object',properties,required,additionalProperties:false}, output, timeoutMs,
   async execute(args, exec) { try { return JSON.stringify(await execute(args,exec?.signal)); } catch(e) { return JSON.stringify({status:'error',message:String(e.message).slice(0,250)}); } } };
 }
 return [
  tool('tank_agent_prepare','开始 BOJI 官方 Agent 准备流程，返回完整原版指令、官方指南和 DSH 工具映射。每个样本仅调用一次。',{},[],()=>{
   if (runs.size >= 100) {
    for (const [id,r] of runs) if (r.finalizing || Date.now()-r.created>3600000) runs.delete(id);
    if (runs.size>=100) throw Error('准备批次数量已达上限。');
   }
   const id=randomUUID();
   runs.set(id,{created:Date.now(),preview:0,train:0,passes:new Map(),finalizing:false});
   onBegin(id);
   const origin=baseURL(environment.DSH_BOJI_TANK_URL).origin;
   return {id,protocol:preparationProtocol,prompt:official.replaceAll('{{BOJI_ORIGIN}}',origin),guide,
    dshAdapter:'当前通过插件调用等价本机工具，不再连接另一套 MCP。预演用 tank_agent_preview，训练用 tank_agent_train。没有房间邀请和本地裁判权限；按原指令允许的无本地裁判分支继续，不入房。保留一次预演和四次训练给同一份最终源码，完成后调用 tank_agent_freeze。冻结后自动在未见地图打三档固定陪练，属于插件留出评测，不是官网模型间联赛。'};
  }),
  tool('tank_agent_preview','官方 preview_elimination_strategy：三固定局面。每个准备批次最多调用四次。',{id:field,source:sourceField},['id','source'],async(a,sig)=>{
   const r=get(a.id); if(r.preview>=4) throw Error('预演预算已用完。'); r.preview++;
   const s=source(a.source), deadline=AbortSignal.timeout(12000), signal=sig?AbortSignal.any([deadline,sig]):deadline;
   const res=await send(new URL('/mcp',baseURL(environment.DSH_BOJI_TANK_URL)),{method:'POST',redirect:'error',signal,
    headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-03-26'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'preview_elimination_strategy',arguments:{source:s}}})});
   if(!res.ok) throw Error('预演 HTTP '+res.status);
   const body=await bodyJSON(res), out=body.result?.structuredContent;
   if(body.error || body.result?.isError || !Array.isArray(out?.scenarios)) throw Error(body.result?.content?.[0]?.text ?? '预演没有返回三个局面。');
   if(out.status==='complete' || (out.scenarios.length===3 && out.scenarios.every(z=>!z.error && !z.failure))) {
    const h=sha(s), p=r.passes.get(h)??new Set(); p.add('preview'); r.passes.set(h,p);
   }
   onPreview(out.scenarios,a.id);
   return {previewCalls:r.preview,result:out};
  }),
  tool('tank_agent_train','官方 train_elimination_strategy：固定 8 张地图、16 回合；仅用两个种子 1729/8191 和 normal/hard；每批最多八次。',{id:field,source:sourceField,seed:{enum:seeds},opponent:{enum:opponents}},['id','source','seed','opponent'],async(a,sig)=>{
   const r=get(a.id); if(r.train>=8) throw Error('训练预算已用完。'); r.train++;
   if (!seeds.includes(a.seed) || !opponents.includes(a.opponent)) throw Error('不是允许的训练组合。');
   const s=source(a.source), result=await job(()=>client.trial({source:s,seed:a.seed,opponent:a.opponent,maps:8},sig,{maxMaps:8}),sig);
   if(result.status==='complete') {const h=sha(s), p=r.passes.get(h)??new Set(); p.add(a.seed+':'+a.opponent); r.passes.set(h,p);}
   onTraining({seed:a.seed,opponent:a.opponent,counts:result.counts},a.id);
   return {trainingCalls:r.train,...result};
  },125_000),
  tool('tank_agent_freeze','冻结已用同一份源码完成预演与四个官网训练组合的最终策略；跑留出地图，生成新的单样本基准。',{id:field,source:sourceField,modelId:field},['id','source'],async(a,sig)=>{
   const r=get(a.id), s=source(a.source), sourceSha256=sha(s), p=r.passes.get(sourceSha256);
   if(!['preview',...checks].every(k=>p?.has(k))) throw Error('必须先对同一份最终源码完成一次有效预演和四个训练组合。');
   r.finalizing=true;
   const rows=[];
   for(const opponent of ['easy','normal','hard']) rows.push(await job(()=>client.trial({source:s,seed:heldOut,opponent,maps:2},sig),sig));
   const report={protocol:preparationProtocol,status:rows.every(x=>x.status==='complete')?'complete':'invalid',modelId:a.modelId||null,sourceSha256,previewCalls:r.preview,trainingCalls:r.train,heldOutSeed:heldOut,rows};
   onResult(report,a.id);
   return report;
  },125_000)
 ];
}
