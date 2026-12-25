import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { baseURL, bodyJSON } from './training.js';

import v1 from './protocol/v1.json' with { type: 'json' };

const official = readFileSync(new URL('./third_party/AGENT_PREPARATION.md', import.meta.url), 'utf8');
const guide = readFileSync(new URL('./third_party/BOT_SCRIPTS.md', import.meta.url), 'utf8');
export const preparationProtocol = v1.preparationProtocol;
const sha = s => createHash('sha256').update(s).digest('hex');
const seeds = [1729, 8191];
const opponents = ['normal', 'hard'];
const checks = seeds.flatMap(s => opponents.map(o => s + ':' + o));
const requiredKeys = ['preview', ...checks];
const heldOut = 31013;
const heldOutOpponents = ['easy', 'normal', 'hard'];
const field = { type: 'string' };
const output = { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] };
const sourceField = { ...field, minLength: 1, maxLength: 32768 };

const SERVICE_ERROR_CODES = new Set(['throttled', 'service_error', 'service_unreachable', 'aborted']);

function source(s) {
  if (typeof s !== 'string' || !s.trim() || Buffer.byteLength(s) > 32768) throw Error('CEL 必须为 1–32768 字节。');
  return s;
}

function modelIdField(value) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !value.trim() || value.length > 128) throw Error('modelId 须为明确的模型 ID（不超过 128 个字符）。');
  return value.trim();
}

function ensureRev(run, hash) {
  if (!run.revisions.has(hash)) run.revisions.set(hash, run.revisions.size + 1);
  return run.revisions.get(hash);
}

function buildChecklist(run, hash) {
  const passed = run.passes.get(hash) ?? new Set();
  const items = Object.fromEntries(requiredKeys.map(k => [k, passed.has(k)]));
  const missing = requiredKeys.filter(k => !passed.has(k));
  return { ...items, ready: missing.length === 0, missing };
}

export function makePrepTools(client, {
  environment = process.env,
  send = fetch,
  onResult = () => {},
  onPreview = () => {},
  onTraining = () => {},
  onBegin = () => {},
  onFreezeProgress = () => {},
  onFreezeRejected = () => {},
  onIncident = () => {},
  cooldownMs = 5100
} = {}) {
  const runs = new Map();
  let tail = Promise.resolve();
  let nextTraining = 0;

  const get = id => {
    const r = runs.get(id);
    if (!r || r.finalizing) throw Error('此准备批次不存在或已冻结。');
    return r;
  };

  function job(fn, signal) {
    const result = tail.then(async () => {
      await wait(Math.max(0, nextTraining - Date.now()), undefined, { signal });
      try { return await fn(); } finally { nextTraining = Date.now() + cooldownMs; }
    });
    tail = result.catch(() => {});
    return result;
  }

  function tool(name, description, properties, required, execute, timeoutMs = 25_000) {
    return {
      name,
      description,
      parameters: { type: 'object', properties, required, additionalProperties: false },
      output,
      timeoutMs,
      async execute(args, exec) {
        try {
          return JSON.stringify(await execute(args, exec?.signal));
        } catch (e) {
          return JSON.stringify({ status: 'error', message: String(e?.message ?? e).slice(0, 280) });
        }
      }
    };
  }

  return [
    tool(
      'tank_agent_prepare',
      '开始完整模型能力评测（支持一句话触发评测）：读取上游固定准备指令、CEL 脚本指南与 DSH 本机工具映射。流程为 tank_agent_prepare → tank_agent_preview（最多4次）→ tank_agent_train（最多8次）→ tank_agent_freeze（留出地图 31013/31014 打 12 局）。每个样本仅调用一次。',
      {},
      [],
      () => {
        if (runs.size >= 100) {
          for (const [id, r] of runs) if (r.finalizing || Date.now() - r.created > 3600000) runs.delete(id);
          if (runs.size >= 100) throw Error('准备批次数量已达上限。');
        }
        const id = randomUUID();
        runs.set(id, { created: Date.now(), preview: 0, train: 0, passes: new Map(), revisions: new Map(), finalizing: false });
        onBegin(id);
        const origin = baseURL(environment.DSH_TANK_URL).origin;
        return {
          id,
          protocol: preparationProtocol,
          prompt: official.replaceAll(v1.originPlaceholder, origin),
          guide,
          budgets: { previewMax: 4, trainingMax: 8, requiredCombos: checks, heldOutSeeds: [heldOut, heldOut + 1] },
          dshAdapter: '当前通过插件调用等价本机工具，不再连接另一套 MCP。预演用 tank_agent_preview，训练用 tank_agent_train。没有房间邀请和本地裁判权限；按原指令允许的无本地裁判分支继续，不入房。保留至少一次预演和四次训练给同一份最终源码（覆盖 1729/8191 × normal/hard 四组），完成后调用 tank_agent_freeze。冻结后自动在未见地图 31013/31014 打三档固定陪练共 12 局，属于插件留出评测，不是官网模型间联赛。'
        };
      }
    ),

    tool(
      'tank_agent_preview',
      '预演 CEL 在三个固定局面中的单步动作，检查执行反馈。每个准备批次最多调用 4 次（语法或运行错误计入预算；服务故障或限流单独记录，不扣预算）。',
      { id: field, source: sourceField },
      ['id', 'source'],
      async (a, sig) => {
        const r = get(a.id);
        const s = source(a.source);
        if (r.preview >= 4) throw Error('预演预算已用完。');
        const sourceSha256 = sha(s);
        const rev = ensureRev(r, sourceSha256);
        const deadline = AbortSignal.timeout(12000);
        const signal = sig ? AbortSignal.any([deadline, sig]) : deadline;
        let res;
        try {
          res = await send(new URL('/mcp', baseURL(environment.DSH_TANK_URL)), {
            method: 'POST',
            redirect: 'error',
            signal,
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json, text/event-stream',
              'MCP-Protocol-Version': '2025-03-26'
            },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              method: 'tools/call',
              params: { name: 'preview_elimination_strategy', arguments: { source: s } }
            })
          });
        } catch (error) {
          const message = signal.aborted ? '预演超时或已取消，未消耗预演预算。' : '无法连接本地游戏服务，未消耗预演预算。';
          onIncident({ stage: 'preview', code: signal.aborted ? 'aborted' : 'service_unreachable', message, sourceSha256, rev }, a.id);
          return { status: 'service_error', budgetConsumed: false, previewCalls: r.preview, remainingPreview: 4 - r.preview, sourceSha256, rev, message };
        }
        if (res.status === 429 || res.status >= 500) {
          await res.body?.cancel();
          const code = res.status === 429 ? 'throttled' : 'service_error';
          const message = '预演服务返回 HTTP ' + res.status + '，未消耗预演预算。';
          onIncident({ stage: 'preview', code, message, sourceSha256, rev }, a.id);
          return { status: 'service_error', code, budgetConsumed: false, previewCalls: r.preview, remainingPreview: 4 - r.preview, sourceSha256, rev, message };
        }
        if (!res.ok) throw Error('预演 HTTP ' + res.status);
        const body = await bodyJSON(res);
        const out = body.result?.structuredContent;
        r.preview++;
        if (body.error || body.result?.isError || !Array.isArray(out?.scenarios)) {
          const message = body.result?.content?.[0]?.text ?? body.error?.message ?? '预演没有返回三个局面。';
          const freezeChecklist = buildChecklist(r, sourceSha256);
          onPreview([], a.id, { sourceSha256, rev, previewCalls: r.preview, passed: false, error: message, freezeChecklist });
          return { status: 'script_error', budgetConsumed: true, previewCalls: r.preview, remainingPreview: 4 - r.preview, sourceSha256, rev, freezeChecklist, message };
        }
        const passed = out.status === 'complete' || (out.scenarios.length === 3 && out.scenarios.every(z => !z.error && !z.failure));
        if (passed) {
          const p = r.passes.get(sourceSha256) ?? new Set();
          p.add('preview');
          r.passes.set(sourceSha256, p);
        }
        const freezeChecklist = buildChecklist(r, sourceSha256);
        onPreview(out.scenarios, a.id, { sourceSha256, rev, previewCalls: r.preview, passed, error: null, freezeChecklist });
        return { previewCalls: r.preview, remainingPreview: 4 - r.preview, sourceSha256, rev, passed, freezeChecklist, result: out };
      }
    ),

    tool(
      'tank_agent_train',
      '用固定陪练验证模型生成的 CEL，每次 8 张地图、16 回合。仅用 1729/8191 和 normal/hard，每批最多 8 次（脚本错误计入预算；服务故障或限流单独记录，不扣预算）。',
      { id: field, source: sourceField, seed: { enum: seeds }, opponent: { enum: opponents } },
      ['id', 'source', 'seed', 'opponent'],
      async (a, sig) => {
        const r = get(a.id);
        if (!seeds.includes(a.seed) || !opponents.includes(a.opponent)) throw Error('不是允许的训练组合。');
        const s = source(a.source);
        if (r.train >= 8) throw Error('训练预算已用完。');
        const sourceSha256 = sha(s);
        const rev = ensureRev(r, sourceSha256);
        let result;
        try {
          result = await job(() => client.trial({ source: s, seed: a.seed, opponent: a.opponent, maps: 8 }, sig, { maxMaps: 8 }), sig);
        } catch (error) {
          if (error?.code === 'invalid_script') {
            r.train++;
            const freezeChecklist = buildChecklist(r, sourceSha256);
            onTraining({
              seed: a.seed,
              opponent: a.opponent,
              status: 'script_error',
              counts: { win: 0, loss: 0, draw: 0, error: 16 },
              rounds: [],
              error: error.message,
              sourceSha256,
              rev,
              trainingCalls: r.train,
              freezeChecklist
            }, a.id);
            return {
              status: 'script_error',
              budgetConsumed: true,
              trainingCalls: r.train,
              remainingTrain: 8 - r.train,
              seed: a.seed,
              opponent: a.opponent,
              sourceSha256,
              rev,
              freezeChecklist,
              message: error.message
            };
          }
          if (SERVICE_ERROR_CODES.has(error?.code)) {
            onIncident({ stage: 'train', seed: a.seed, opponent: a.opponent, code: error.code, message: error.message, sourceSha256, rev }, a.id);
            return {
              status: 'service_error',
              code: error.code,
              budgetConsumed: false,
              trainingCalls: r.train,
              remainingTrain: 8 - r.train,
              seed: a.seed,
              opponent: a.opponent,
              sourceSha256,
              rev,
              message: error.message
            };
          }
          throw error;
        }
        r.train++;
        if (result.status === 'complete') {
          const p = r.passes.get(sourceSha256) ?? new Set();
          p.add(a.seed + ':' + a.opponent);
          r.passes.set(sourceSha256, p);
        }
        const freezeChecklist = buildChecklist(r, sourceSha256);
        const runtimeError = result.status !== 'complete'
          ? (result.rounds?.find(round => round.result === 'error')?.failures?.[0]?.message || '部分回合脚本执行出错。')
          : null;
        onTraining({
          seed: a.seed,
          opponent: a.opponent,
          status: result.status,
          counts: result.counts,
          rounds: result.rounds,
          error: runtimeError,
          sourceSha256,
          rev,
          trainingCalls: r.train,
          freezeChecklist
        }, a.id);
        return {
          trainingCalls: r.train,
          remainingTrain: 8 - r.train,
          sourceSha256,
          rev,
          freezeChecklist,
          ...result
        };
      },
      125_000
    ),

    tool(
      'tank_agent_freeze',
      '校验同一份最终 CEL 源码已完成有效预演和四个训练组合（1729/8191 × normal/hard）后冻结，在未见地图 31013/31014 上评测三档固定陪练共 12 局。只在已知准确模型 ID 时填写 modelId。',
      { id: field, source: sourceField, modelId: field },
      ['id', 'source'],
      async (a, sig) => {
        const r = get(a.id);
        const s = source(a.source);
        const cleanModelId = modelIdField(a.modelId);
        const sourceSha256 = sha(s);
        const rev = ensureRev(r, sourceSha256);
        const freezeChecklist = buildChecklist(r, sourceSha256);
        if (!freezeChecklist.ready) {
          onFreezeRejected({ id: a.id, sourceSha256, rev, missing: freezeChecklist.missing, freezeChecklist });
          throw Error('必须先对同一份最终源码完成一次有效预演和四个训练组合。当前缺失：' + freezeChecklist.missing.join('、'));
        }
        r.finalizing = true;
        const rows = [];
        for (const opponent of heldOutOpponents) {
          onFreezeProgress({ id: a.id, modelId: cleanModelId, sourceSha256, rev, currentOpponent: opponent, completedRows: [...rows] });
          try {
            const row = await job(() => client.trial({ source: s, seed: heldOut, opponent, maps: 2 }, sig), sig);
            rows.push(row);
            onFreezeProgress({ id: a.id, modelId: cleanModelId, sourceSha256, rev, currentOpponent: null, completedRows: [...rows] });
          } catch (error) {
            const status = sig?.aborted || error?.code === 'aborted'
              ? 'cancelled'
              : error?.code === 'invalid_script' ? 'script_error' : 'incomplete';
            const report = {
              protocol: preparationProtocol,
              status,
              modelId: cleanModelId,
              sourceSha256,
              rev,
              previewCalls: r.preview,
              trainingCalls: r.train,
              heldOutSeed: heldOut,
              rows,
              blockedAt: opponent,
              reason: error instanceof Error ? error.message : '留出评测未完成',
              skipped: heldOutOpponents.slice(rows.length)
            };
            onResult(report, a.id);
            return report;
          }
        }
        const report = {
          protocol: preparationProtocol,
          status: rows.every(x => x.status === 'complete') ? 'complete' : 'invalid',
          modelId: cleanModelId,
          sourceSha256,
          rev,
          previewCalls: r.preview,
          trainingCalls: r.train,
          heldOutSeed: heldOut,
          rows
        };
        onResult(report, a.id);
        return report;
      },
      125_000
    )
  ];
}
