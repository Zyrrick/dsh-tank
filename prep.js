import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { accessSync, constants as fsConstants, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { baseURL, callPreview } from './training.js';

import v1 from './protocol/v1.json' with { type: 'json' };

const execFileAsync = promisify(execFile);

const official = readFileSync(new URL('./third_party/AGENT_PREPARATION.md', import.meta.url), 'utf8');
const guide = readFileSync(new URL('./third_party/BOT_SCRIPTS.md', import.meta.url), 'utf8');
export const preparationProtocol = v1.preparationProtocol;
export const LOCAL_REFEREE_ROUND_LIMIT = 256;
const sha = s => createHash('sha256').update(s).digest('hex');
const seeds = [1729, 8191];
const opponents = ['normal', 'hard'];
const checks = seeds.flatMap(s => opponents.map(o => s + ':' + o));
const requiredKeys = ['preview', ...checks];
const heldOut = 31013;
const heldOutOpponents = ['easy', 'normal', 'hard'];
const seedMax = 2147483646;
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

export function resolveRefereeBinary(environment = process.env) {
  const raw = environment.DSH_TANK_REFEREE_BIN;
  if (typeof raw !== 'string' || !raw.trim() || !isAbsolute(raw)) return null;
  try {
    accessSync(raw, fsConstants.X_OK);
    return raw;
  } catch {
    return null;
  }
}

function parseSeedsList(raw) {
  if (typeof raw !== 'string' || !raw.trim()) throw Error('seeds 须为非空整数列表，例如 "1001,1002,1003"。');
  const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
  if (parts.length < 1 || parts.length > 32) throw Error('单次本地裁判支持 1 至 32 张地图。');
  const seen = new Set();
  for (const part of parts) {
    if (!/^[0-9]+$/.test(part)) throw Error('seeds 中只能包含正整数。');
    const n = Number(part);
    if (!Number.isSafeInteger(n) || n < 1 || n > seedMax) throw Error('地图编号须在 1 至 2147483646 之间。');
    if (seen.has(n)) throw Error('seeds 中不可包含重复地图编号。');
    seen.add(n);
  }
  return [...seen];
}

export async function runLocalRefereeBinary({ binPath, sourceA, sourceB, maps, seedsList, jobs = 4, signal }) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-tank-ref-'));
  try {
    const fileA = join(dir, 'a.cel');
    const fileB = join(dir, 'b.cel');
    writeFileSync(fileA, sourceA, { mode: 0o600 });
    writeFileSync(fileB, sourceB, { mode: 0o600 });
    const args = ['-jobs', String(jobs)];
    if (seedsList?.length) args.push('-seeds', seedsList.join(','));
    else args.push('-maps', String(maps));
    args.push(fileA, fileB);
    try {
      const { stdout } = await execFileAsync(binPath, args, {
        timeout: 60_000,
        maxBuffer: 4 * 1024 * 1024,
        signal
      });
      return { status: 'complete', report: JSON.parse(stdout) };
    } catch (error) {
      if (typeof error?.stdout === 'string' && error.stdout.trim().startsWith('{')) {
        try {
          return { status: 'invalid', report: JSON.parse(error.stdout), message: String(error.stderr || error.message).slice(0, 260) };
        } catch {}
      }
      throw Error(String(error?.stderr || error?.message || '本地裁判执行失败。').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 260));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function makePrepTools(client, {
  environment = process.env,
  send = fetch,
  runReferee = null,
  onResult = () => {},
  onPreview = () => {},
  onTraining = () => {},
  onLocalReferee = () => {},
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
      '开始完整模型能力评测（支持一句话触发评测）：读取上游固定准备指令、CEL 脚本指南与 DSH 工具映射。严格遵循 BojiAI/tank 流程：tank_agent_prepare → tank_agent_preview（最多4次）→ tank_agent_local_referee（本地裁判自博弈，最多计划256回合）→ tank_agent_train（最多8次）→ tank_agent_freeze（留出地图31013/31014打12局）。每个样本仅调用一次。',
      {},
      [],
      () => {
        if (runs.size >= 100) {
          for (const [id, r] of runs) if (r.finalizing || Date.now() - r.created > 3600000) runs.delete(id);
          if (runs.size >= 100) throw Error('准备批次数量已达上限。');
        }
        const id = randomUUID();
        const localRefereeAvailable = Boolean(runReferee || resolveRefereeBinary(environment));
        runs.set(id, {
          created: Date.now(),
          preview: 0,
          train: 0,
          localRoundsPlanned: 0,
          passes: new Map(),
          revisions: new Map(),
          finalizing: false
        });
        onBegin(id, { localRefereeAvailable });
        const origin = baseURL(environment.DSH_TANK_URL).origin;
        return {
          id,
          protocol: preparationProtocol,
          prompt: official.replaceAll(v1.originPlaceholder, origin),
          guide,
          budgets: {
            previewMax: 4,
            trainingMax: 8,
            localRefereeRoundsMax: LOCAL_REFEREE_ROUND_LIMIT,
            localRefereeAvailable,
            requiredCombos: checks,
            heldOutSeeds: [heldOut, heldOut + 1]
          },
          dshAdapter: localRefereeAvailable
            ? '当前通过插件调用与上游完全等价的本机工具，不再连接另一套 MCP：预演用 tank_agent_preview（最多4次），本地两版脚本互打用 tank_agent_local_referee（对应上游 get_local_referee + boji-referee，赛前最多计划 256 个本地模拟回合，不含内置 Bot，用于先保存上一版再同图互打筛选改动，并留出本地未调参地图复测），在线陪练用 tank_agent_train（最多8次，只用 1729/8191 × normal/hard，每次 8 图 16 回合）。保留至少 1 次预演和 4 次训练给同一份最终源码，完成后调用 tank_agent_freeze 在未见地图 31013/31014 评测 12 局，不入房。'
            : '当前通过插件调用等价本机工具，不再连接另一套 MCP。预演用 tank_agent_preview，训练用 tank_agent_train。本机未配置 DSH_TANK_REFEREE_BIN 本地裁判，按原指令允许的无本地裁判分支记录原因并继续使用在线预算，不入房。保留至少 1 次预演和 4 次训练给同一份最终源码，完成后调用 tank_agent_freeze 在未见地图 31013/31014 评测 12 局。'
        };
      }
    ),

    tool(
      'tank_agent_preview',
      '预演 CEL 在三个固定局面中的单步动作，检查实际控制（stick/aim/按键）、CEL 开销（上限 8000）、查询点（上限 192）与运行错误。每个准备批次最多调用 4 次（语法或运行错误计入预算；服务故障或限流单独记录，不扣预算）。',
      { id: field, source: sourceField },
      ['id', 'source'],
      async (a, sig) => {
        const r = get(a.id);
        const s = source(a.source);
        if (r.preview >= 4) throw Error('预演预算已用完。');
        const sourceSha256 = sha(s);
        const rev = ensureRev(r, sourceSha256);
        let out;
        try {
          out = await callPreview({ source: s, environment, send, signal: sig });
        } catch (error) {
          if (SERVICE_ERROR_CODES.has(error?.code)) {
            onIncident({ stage: 'preview', code: error.code, message: error.message + '未消耗预演预算。', sourceSha256, rev }, a.id);
            return { status: 'service_error', code: error.code, budgetConsumed: false, previewCalls: r.preview, remainingPreview: 4 - r.preview, sourceSha256, rev, message: error.message };
          }
          r.preview++;
          const freezeChecklist = buildChecklist(r, sourceSha256);
          onPreview([], a.id, { sourceSha256, rev, previewCalls: r.preview, passed: false, error: error.message, freezeChecklist });
          return { status: 'script_error', budgetConsumed: true, previewCalls: r.preview, remainingPreview: 4 - r.preview, sourceSha256, rev, freezeChecklist, message: error.message };
        }
        r.preview++;
        const passed = out.status === 'complete' || (out.scenarios.length === 3 && out.scenarios.every(z => !z.error && !z.failure));
        if (passed) {
          const p = r.passes.get(sourceSha256) ?? new Set();
          p.add('preview');
          r.passes.set(sourceSha256, p);
        }
        const freezeChecklist = buildChecklist(r, sourceSha256);
        onPreview(out.scenarios, a.id, {
          sourceSha256,
          rev,
          previewCalls: r.preview,
          passed,
          error: null,
          celCostLimit: out.celCostLimit ?? 8000,
          queryUnitLimit: out.queryUnitLimit ?? 192,
          freezeChecklist
        });
        return { previewCalls: r.preview, remainingPreview: 4 - r.preview, sourceSha256, rev, passed, freezeChecklist, result: out };
      }
    ),

    tool(
      'tank_agent_local_referee',
      '对应上游 get_local_referee + boji-referee：用官方本地裁判让两份自备 CEL 脚本（旧版 sourceA vs 新版 sourceB）在同一批地图上交换出生位互打，对比胜负、击杀、自毁与运行错误。不含任何内置 Bot。赛前最多计划 256 个本地模拟回合（每张地图算 2 回合；重复、失败或中止均按计划回合计入）。',
      {
        id: field,
        sourceA: sourceField,
        sourceB: sourceField,
        labelA: field,
        labelB: field,
        maps: { type: 'integer', minimum: 1, maximum: 32 },
        seeds: field
      },
      ['id', 'sourceA', 'sourceB'],
      async (a, sig) => {
        const r = get(a.id);
        const sA = source(a.sourceA);
        const sB = source(a.sourceB);
        if (a.maps !== undefined && a.seeds !== undefined) throw Error('maps 与 seeds 不能同时指定。');
        const seedsList = a.seeds !== undefined ? parseSeedsList(a.seeds) : null;
        const mapCount = seedsList ? seedsList.length : (a.maps ?? 8);
        if (!Number.isSafeInteger(mapCount) || mapCount < 1 || mapCount > 32) throw Error('单次本地裁判支持 1 至 32 张地图。');
        const plannedRounds = mapCount * 2;
        if (r.localRoundsPlanned + plannedRounds > LOCAL_REFEREE_ROUND_LIMIT) {
          throw Error(`本地裁判预算不足：已计划 ${r.localRoundsPlanned}/${LOCAL_REFEREE_ROUND_LIMIT} 回合，本次需 ${plannedRounds} 回合。`);
        }
        const binPath = resolveRefereeBinary(environment);
        if (!runReferee && !binPath) {
          return {
            status: 'unavailable',
            budgetConsumed: false,
            localRoundsPlanned: r.localRoundsPlanned,
            remainingLocalRounds: LOCAL_REFEREE_ROUND_LIMIT - r.localRoundsPlanned,
            message: '未配置本机裁判路径 DSH_TANK_REFEREE_BIN；请按上游准备指令记录原因并继续使用在线预演/训练预算。'
          };
        }
        const shaA = sha(sA), shaB = sha(sB);
        const revA = ensureRev(r, shaA), revB = ensureRev(r, shaB);
        // Count planned rounds upfront per upstream rule: repeated, failed, or aborted runs count by planned rounds.
        r.localRoundsPlanned += plannedRounds;
        const executor = runReferee ?? runLocalRefereeBinary;
        let outcome;
        try {
          outcome = await executor({ binPath, sourceA: sA, sourceB: sB, maps: mapCount, seedsList, jobs: 4, signal: sig });
        } catch (error) {
          const entry = {
            status: 'error',
            labelA: a.labelA || ('v' + revA),
            labelB: a.labelB || ('v' + revB),
            revA, revB, shaA, shaB,
            maps: mapCount,
            plannedRounds,
            localRoundsPlanned: r.localRoundsPlanned,
            seeds: seedsList ?? [],
            summary: null,
            error: error.message
          };
          onLocalReferee(entry, a.id);
          return {
            status: 'error',
            budgetConsumed: true,
            plannedRounds,
            localRoundsPlanned: r.localRoundsPlanned,
            remainingLocalRounds: LOCAL_REFEREE_ROUND_LIMIT - r.localRoundsPlanned,
            message: error.message
          };
        }
        const rep = outcome.report;
        const actualSeeds = Array.isArray(rep?.pairs) ? rep.pairs.map(p => p.seed) : (seedsList ?? []);
        const entry = {
          status: outcome.status,
          labelA: a.labelA || ('v' + revA),
          labelB: a.labelB || ('v' + revB),
          revA, revB, shaA, shaB,
          maps: mapCount,
          plannedRounds,
          localRoundsPlanned: r.localRoundsPlanned,
          seeds: actualSeeds,
          summary: rep?.summary ?? null,
          error: outcome.message ?? null
        };
        onLocalReferee(entry, a.id);
        return {
          status: outcome.status,
          plannedRounds,
          localRoundsPlanned: r.localRoundsPlanned,
          remainingLocalRounds: LOCAL_REFEREE_ROUND_LIMIT - r.localRoundsPlanned,
          revA, revB,
          shaA, shaB,
          seeds: actualSeeds,
          summary: rep?.summary ?? null,
          message: outcome.message ?? undefined
        };
      },
      65_000
    ),

    tool(
      'tank_agent_train',
      '用固定陪练验证模型生成的 CEL，每次 8 张地图、16 回合，返回胜负平、击杀、阵亡、自毁与逐回合明细。仅用 1729/8191 和 normal/hard，每批最多 8 次（脚本错误计入预算；服务故障或限流单独记录，不扣预算）。',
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
              totals: { wins: 0, losses: 0, draws: 0, eliminations: 0, deaths: 0, selfDestructs: 0 },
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
          totals: result.totals,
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
              localRoundsPlanned: r.localRoundsPlanned,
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
          localRoundsPlanned: r.localRoundsPlanned,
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
