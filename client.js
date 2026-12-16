window.__ModuleLoader__.load({id:'dsh-tank',factory:require=>{
  const React=require('react');
  const e=React.createElement, kind='boji-tank';
  const card={border:'1px solid #30415c',borderRadius:12,padding:12,margin:'12px 0',background:'#172436'};
  const btn={padding:'5px 9px',border:'1px solid #4d6a89',borderRadius:6,background:'#273d55',color:'#f4f8ff',cursor:'pointer'};
  const colors={easy:'简单',normal:'普通',hard:'困难'};
  const counts=v=>Array.isArray(v)?v.join('／'):[v?.win,v?.loss,v?.draw].join('／');
  function pose(v,color,key) {
    if(!v||!Number.isFinite(v.x)||!Number.isFinite(v.y))return null;
    const a=Number(v.angle??0);
    return e('g',{key,transform:'translate('+v.x+' '+v.y+') rotate('+a*180/Math.PI+')'},e('rect',{x:-10,y:-7,width:19,height:14,rx:3,fill:color}),e('path',{d:'M 0 0 H 15',stroke:'#eaf3ff',strokeWidth:3,strokeLinecap:'round'}));
  }
  function Board({scene}) {
    if(!scene)return e('p',null,'在此 DSH 服务中运行预演后，这里会展示 BOJI 返回的真实局面。');
    const c=scene.self&&Number(scene.self.y)/((scene.id==='returning_shot')?2.5:1.5);
    if(!Number.isFinite(c)||c<=0)return e('p',null,'该局面未返回可绘制坐标。');
    const W=5*c,H=3*c;
    return e(React.Fragment,null,e('svg',{role:'img','aria-label':scene.summary,viewBox:'-3 -3 '+(W+6)+' '+(H+6),style:{width:'100%',background:'#0d1928',borderRadius:7}},
      e('rect',{width:W,height:H,fill:'none',stroke:'#7f9ac2',strokeWidth:3}),
      e('path',{d:'M '+(2*c)+' '+c+' V '+(2*c)+' H '+W,stroke:'#7f9ac2',strokeWidth:3,fill:'none'}),
      pose(scene.self,'#4ae3b1','self'),...(scene.opponents??[]).map((v,i)=>pose(v,'#ff8d78','e'+i)),
      ...(scene.bullets??[]).filter(b=>Number.isFinite(b.x)&&Number.isFinite(b.y)).map((b,i)=>e('circle',{key:'b'+i,cx:b.x,cy:b.y,r:3,fill:'#ffde78'}))),
      e('p',null,scene.summary),
      e('p',null,scene.error?'脚本错误：'+scene.error:'本步动作：'+(['forward','reverse','left','right','fire'].filter(k=>scene.controls?.[k]).join('、')||'无')));
  }
  function Replay({sample=false}){
    const [data,S]=React.useState(null),[err,E]=React.useState(''),[frame,F]=React.useState(0),[playing,P]=React.useState(false);
    React.useEffect(()=>{if(!playing||!data)return;const t=setInterval(()=>F(k=>Math.min(k+1,data.frames.length-1)),100);return()=>clearInterval(t)},[playing,data]);
    const load=async()=>{try{const r=await fetch('/api/boji-plugin/replay'+(sample?'?sample=1':''),{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);S(await r.json());E('');F(0);P(true)}catch(x){E(x.message)}};
    const state=data?.frames[frame],w=data?.world;
    return e(React.Fragment,null,e('button',{style:btn,onClick:data?()=>{if(frame===data.frames.length-1){F(0);P(true);}else P(!playing)}:load},data?(playing&&frame<data.frames.length-1?'暂停':'播放'):(sample?'加载 6.3 Astra 示例回放':'加载回放')),
      err&&e('p',{role:'alert'},err),data&&e('p',null,'留出地图 '+data.seed+' · 简单 Bot · 出生位 A · '+({win:'胜',loss:'负',draw:'平',error:'错误'}[data.outcome]??data.outcome)),
      state&&w&&e('svg',{role:'img','aria-label':'BOJI 本局回放',viewBox:'0 0 '+w.width+' '+w.height,style:{width:'100%',background:'#0d1928'}},
        ...w.walls.map((wall,i)=>e('rect',{key:'w'+i,x:wall.x,y:wall.y,width:wall.w,height:wall.h,fill:'#7f9ac2'})),
        ...state.tanks.map((t,i)=>t.alive?pose(t,i===0?'#4ae3b1':'#ff8d78','t'+i):null),
        ...(state.bullets??[]).map((b,i)=>e('circle',{key:'b'+i,cx:b.x,cy:b.y,r:3,fill:'#ffde78'}))),
      data&&e('input',{type:'range','aria-label':'回放位置',min:0,max:data.frames.length-1,value:frame,onChange:x=>{F(Number(x.target.value));P(false)},style:{width:'100%'}}));
  }
  function SameModelReference({run,catalog}){
    if(run?.status!=='complete'||!run.modelId)return null;
    const ref=catalog?.find(r=>r.modelId===run.modelId&&r.protocol===run.protocol&&r.heldOutSeed===run.heldOutSeed);
    if(!ref)return null;
    const lines=run.rows.map(row=>{
      const prior=ref.counts[row.opponent], current=row.counts;
      if(!prior||!current||current.error)return null;
      const n=prior.reduce((a,b)=>a+b,0), m=current.win+current.loss+current.draw;
      if(!n||!m)return null;
      const delta=(100*(current.win/m-prior[0]/n)).toFixed(1).replace(/\.0$/,'');
      return e('p',{key:row.opponent},colors[row.opponent]+'：本次 '+counts(current)+'，参考 '+counts(prior)+'（胜率 '+(Number(delta)>0?'+':'')+delta+' 个百分点）');
    });
    return e(React.Fragment,null,e('h4',null,'同模型参考差距'),...lines,e('small',null,'地图与协议一致；模型服务、推理设置或抽样波动仍可能影响结果。'));
  }
  function Panel(){
    const [data,S]=React.useState(null),[err,E]=React.useState(''),[scene,I]=React.useState(0),[refresh,R]=React.useState(0);
    React.useEffect(()=>{
      const ctrl=new AbortController();let timer;
      async function read(){
        try{const res=await fetch('/api/boji-plugin/dashboard',{cache:'no-store',signal:ctrl.signal});if(!res.ok)throw Error('HTTP '+res.status);S(await res.json());E('');}
        catch(x){if(!ctrl.signal.aborted)E('无法连接插件数据：'+x.message);}
        if(!ctrl.signal.aborted)timer=setTimeout(read,2600);
      }
      read();return()=>{ctrl.abort();clearTimeout(timer)};
    },[refresh]);
    return e('main',{style:{height:'100%',overflowY:'auto',padding:14,boxSizing:'border-box',background:'#101b29',color:'#e7effa',font:'14px system-ui'}},
      e('h2',{style:{marginTop:0}},'BOJI 坦克评测'),
      e('div',null,'DSH 内置面板 · BOJI 原生裁判'),
      err&&e('p',{role:'alert'},err),
      e('section',{style:card},e('h3',null,'战场预演'),e('p',null,'绿：当前策略　橙：对手　黄：炮弹。这里是单步预演，不是回放。'),
        e('div',{style:{display:'flex',gap:6,margin:'8px 0'}},...(data?.preview??[]).map((z,j)=>e('button',{key:z.id,onClick:()=>I(j),'aria-pressed':scene===j,style:btn},'局面 '+(j+1)))),
        e(Board,{scene:data?.preview?.[scene]}),
        data?.bojiOrigin&&e('a',{href:data.bojiOrigin+'/',target:'_blank',rel:'noopener noreferrer',style:{color:'#80c5ff'}},'打开 BOJI 原生游戏／观战')),
      e('section',{style:card},e('h3',null,'实际对局回放'),data?.replayAvailable?e(Replay):data?.demoAvailable?e(Replay,{sample:true}):e('p',null,'使用回放版 BOJI 并完成冻结评测后，这里可播放第一局。')),
      e('section',{style:card},e('h3',null,'官方准备 · 训练记录'),...(data?.training??[]).map((t,i)=>e('div',{key:i},'地图 '+t.seed+' · '+colors[t.opponent]+' · '+counts(t.counts))),
        !(data?.training?.length)&&e('p',null,'暂无训练记录。先用 tank_agent_prepare。')),
      e('section',{style:card},e('h3',null,'冻结策略 · 留出地图结果'),data?.result?e(React.Fragment,null,e('p',null,(data.result.modelId??'本次模型')+' · '+data.result.status),...data.result.rows.map(r=>e('p',{key:r.opponent},colors[r.opponent]+'：'+counts(r.counts))),e(SameModelReference,{run:data.result,catalog:data.prepared})):e('p',null,'最近一次准备尚未完成留出评测。')),
      e('section',{style:card},e('h3',null,'官方准备参考（留出地图，胜／负／平）'),data?.prepared?.length?e(React.Fragment,null,...data.prepared.map(r=>e('p',{key:r.modelId},r.modelId+' · '+r.samples+' 个策略样本 · '+Object.keys(colors).map(k=>colors[k]+' '+counts(r.counts[k])).join('　'))),e('small',null,'只比较同协议、同设置的结果；单样本不代表模型整体能力。')):e('p',null,'暂无已验证参考。')),
      e('section',{style:card},e('h3',null,'零迭代参考（胜／负／平）'),...(data?.references??[]).map(r=>e('p',{key:r.modelId},r.modelId+' · '+Object.keys(colors).map(k=>colors[k]+' '+counts(r.counts[k])).join('　')))),
      e('button',{style:btn,onClick:()=>R(refresh+1)},'刷新面板'));
  }
  return {inject:['slots','sidebarRightTabs'],apply(ctx){
    ctx.effect(()=>ctx.sidebarRightTabs.register({id:kind,kind,title:()=> 'BOJI 坦克评测',guide:[{id:kind,order:60,title:()=> 'BOJI 坦克评测',description:()=> '战场预演、训练、留出评测和参考成绩'}]}),'boji.tab');
    ctx.effect(()=>ctx.slots.inject('sidebar.right.pane.tab',()=>ctx.slots.register({name:'sidebar.right.pane.tab',key:kind},Panel)),'boji.body');
  }};
}});
