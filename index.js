import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { makePrepTools } from './prep.js';
import { makeBenchmarkTools } from './benchmark.js';
import { baseURL, createTrainingClient, makeTools } from './training.js';

export const name = 'dsh-tank';
export const inject = ['tools'];

export function apply(ctx) {
  const client = createTrainingClient();
  const references = JSON.parse(readFileSync(new URL('./protocol/references.json', import.meta.url),'utf8'));
  const optional = filename => {try{return JSON.parse(readFileSync(new URL(filename,import.meta.url),'utf8'));}catch{return null;}};
  const prepData=optional('./protocol/prepared-reference.json'), demoReplay=optional('./demo-replay.json');
  const prepared=Array.isArray(prepData)?prepData:prepData?[prepData]:[];
  const state = { references: references.map(({modelId,counts})=>({modelId,counts})), preview:[], training:[], result:null };
  let active;
  const begin = id => { active=id; state.preview=[]; state.training=[]; state.result=null; };
  const preview = (poses,id)=>{ if(id===active) state.preview=poses; };
  const training = (value,id)=>{ if(id===active) state.training=[...state.training.slice(-7),value]; };
  const result = (report,id)=>{ if(id===active) state.result=report; };
  for (const tool of [...makeTools(client), ...makeBenchmarkTools(client), ...makePrepTools(client,{onBegin:begin,onPreview:preview,onTraining:training,onResult:result})]) ctx.tools.register(tool);
  const replayJSON = () => {
    const dir = process.env.DSH_TANK_REPLAY_DIR;
    if (!dir || !state.result) return null;
    try {
      const path = join(dir,'latest.json');
      if (statSync(path).size > 3_500_000) return null;
      const body = JSON.parse(readFileSync(path,'utf8'));
      const round = state.result.rows[0]?.rounds[0];
      if (body.sourceSha256 !== state.result.sourceSha256 || body.seed !== round?.seed ||
          body.start !== round.start || body.outcome !== round.result || body.opponent !== 'easy' ||
          !body.frames?.length) return null;
      return body;
    } catch { return null; }
  };
  ctx.inject?.(['webServer'], scope => {
    scope.webServer.register({
      kind:'exact',path:'/api/tank-plugin/dashboard',auth:'required',
      handler(req,res) {
        if(req.method!=='GET') {res.writeHead(405,{Allow:'GET'});res.end();return;}
        const gameOrigin=baseURL(process.env.DSH_TANK_URL).origin;
        res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
        res.end(JSON.stringify({...state,gameOrigin,replayAvailable:!!replayJSON(),demoAvailable:!!demoReplay,prepared}));
      }
    });
    scope.webServer.register({
      kind:'exact',path:'/api/tank-plugin/replay',auth:'required',
      handler(req,res) {
        if(req.method!=='GET') {res.writeHead(405,{Allow:'GET'});res.end();return;}
        const body=req.url?.endsWith('?sample=1') ? demoReplay : replayJSON();
        res.writeHead(body?200:404,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
        res.end(JSON.stringify(body??{status:'replay_unavailable'}));
      }
    });

  });
}
