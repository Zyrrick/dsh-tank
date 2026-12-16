import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

export const protocol = Object.freeze({
  id: 'boji-cel-v1', engineCommit: '734d98d52493a143482bd3aeefb918cd7a8d2ddc',
  opponents: Object.freeze(['easy', 'normal', 'hard']), seed: 1729, maps: 2,
  generation: 'one strategy per attempt; no trial feedback or revisions; identical strategy guide'
});
export const task = 'Write one complete CEL strategy for the BOJI virtual tank game. Use the supplied BOJI guide at the benchmark revision. Optimize for all difficulty tiers without requesting feedback or submitting trial runs. Return only the CEL source.';
const taskSha256 = createHash('sha256').update(task).digest('hex');
export const referenceProtocol = 'dsh-headless-boji-v1';
const guide = readFileSync(new URL('./BOJI_BOT_SCRIPTS.md', import.meta.url), 'utf8');
const reference = JSON.parse(readFileSync(new URL('./references.json', import.meta.url), 'utf8'));
const fmt = ([win, loss, draw]) => ({win, loss, draw});

function eligibleReferences(refs) {
  return refs.filter(r => r.protocol === protocol.id &&
    r.settings?.protocol === referenceProtocol && r.settings.entrypoint === 'dsh headless' &&
    r.engineCommit === protocol.engineCommit && r.taskSha256 === taskSha256 &&
    Number.isInteger(r.attempts) && r.attempts >= 1 && r.measuredOn && r.settings &&
    protocol.opponents.every(o => Array.isArray(r.counts?.[o]) && r.counts[o].length === 3 &&
      r.counts[o].every(n => Number.isInteger(n) && n >= 0) &&
      r.counts[o].reduce((a, b) => a + b, 0) === 2 * protocol.maps * r.attempts));
}
function catalog(refs, modelId) {
  return eligibleReferences(refs).map(r => ({
    modelId: r.modelId, sameModel: r.modelId === modelId, measuredOn: r.measuredOn,
    completedAttempts: r.attempts, totalAttempts: r.totalAttempts ?? r.attempts,
    benchmarkProtocol: r.settings.protocol, harness: r.settings.entrypoint,
    counts: Object.fromEntries(protocol.opponents.map(o => [o, fmt(r.counts[o])]))
  }));
}
function referenceRows(modelId, refs, rows) {
  if (!modelId) return { status: 'model_not_specified', rows: [] };
  const matches = eligibleReferences(refs).filter(r => r.modelId === modelId);
  return { status: matches.length ? 'settings_unverified' : 'no_reference', rows: matches.map(r => ({
    measuredOn: r.measuredOn, attempts: r.attempts, settings: r.settings,
    opponents: Object.fromEntries(rows.map(g => {
      const historical = fmt(r.counts[g.opponent]);
      return [g.opponent, { historical, current: fmt([g.counts.win, g.counts.loss, g.counts.draw]) }];
    }))
  })) };
}

export async function runBenchmark(client, { source, modelId } = {}, signal, {
  wait = setTimeout, references = reference
} = {}) {
  if (typeof source !== 'string' || !source.trim() || Buffer.byteLength(source) > 32768)
    throw new Error('请提供非空 CEL 源码（最多 32768 个 UTF-8 字节）。');
  if (modelId !== undefined && (typeof modelId !== 'string' || modelId.length > 128 || !modelId.trim()))
    throw new Error('modelId 须为明确的模型 ID（不超过 128 个字符）。');
  const rows = [];
  const protocolInfo = { ...protocol, taskSha256 };
  const sourceSha256 = createHash('sha256').update(source).digest('hex');
  const base = { protocol: protocolInfo, modelId: modelId ?? null, sourceSha256, rows, referenceCatalog: catalog(references, modelId),
    engineVersionNote: '请使用协议列出的 BOJI commit；训练端点本身不提供版本证明。' };
  for (const opponent of protocol.opponents) {
    try {
      if (rows.length) await wait(5200, undefined, { signal });
      signal?.throwIfAborted();
      const row = await client.trial({ source, opponent, seed: protocol.seed, maps: protocol.maps }, signal);
      rows.push(row);
      if (row.status !== 'complete') return { ...base, status: 'script_error',
        skipped: protocol.opponents.slice(rows.length), reference: { status: 'not_comparable', rows: [] } };
    } catch (e) {
      return { ...base, status: signal?.aborted ? 'cancelled' : e?.code === 'invalid_script' ? 'script_error' : 'incomplete',
        blockedAt: opponent, reason: e instanceof Error ? e.message : '训练未完成',
        skipped: protocol.opponents.slice(rows.length), reference: { status: 'not_comparable', rows: [] } };
    }
  }
  return { ...base, status: 'complete', reference: referenceRows(modelId, references, rows),
    interpretation: '参考行来自真实 DSH 会话。本次生成设置未经核对，仅并排展示，不计算确认分差，也不判定模型整体退化。' };
}

const output = { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] };
export function makeBenchmarkTools(client) {
  return [{
    name: 'tank_benchmark_spec',
    description: 'Read before benchmarking the current DSH model in the BOJI virtual game. Follow the fixed task, pinned strategy guide and no-revision rule.',
    parameters: { type: 'object', properties: {}, additionalProperties: false }, output,
    async execute() { return JSON.stringify({ protocol, task, taskSha256, guide, referenceCatalog: catalog(reference), strategyGuide:
      'https://github.com/BojiAI/tank/blob/' + protocol.engineCommit + '/docs/BOT_SCRIPTS.md' }, null, 2); }
  }, {
    name: 'tank_benchmark',
    description: 'Evaluate one CEL strategy against three fixed built-in BOJI virtual game bots. Call only once per attempt, after tank_benchmark_spec. Submit your exact DSH model ID if known, never infer it from a nickname. No publishing or ranking.',
    parameters: { type: 'object', properties: { source: { type:'string' }, modelId: { type:'string' } },
      required: ['source'], additionalProperties: false },
    output, timeoutMs: 82_000,
    async execute(args, exec) { return JSON.stringify(await runBenchmark(client, args, exec?.signal), null, 2); }
  }];
}
