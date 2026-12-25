import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { makePrepTools } from './prep.js';
import { makeBenchmarkTools } from './benchmark.js';
import { baseURL, createTrainingClient, makeTools, probeService } from './training.js';

export const name = 'dsh-tank';
export const inject = ['tools'];

const ALLOWED_OPPONENTS = new Set(['easy', 'normal', 'hard']);
const ALLOWED_MODES = new Set(['prepared', 'first_draft']);
const MAX_REPLAY_BYTES = 3_500_000;

const UNSCORED_PREPARED_NOTES = Object.freeze([
  { modelId: 'gpt-6.2-sol', measuredOn: '2026-12-16', status: 'service_overload', note: '4 次原生 DSH 会话遇到模型服务过载，无有效冻结策略（不计为输局）。' },
  { modelId: 'DeepSeek-V4-Pro-0813', measuredOn: '2026-12-16', status: 'output_truncated', note: '完成准备及规则读取，但输出达到 8192 上限被截断，未交付完整策略（不计为输局）。' },
  { modelId: 'DeepSeek-V4.1-Flash', measuredOn: '2026-12-16', status: 'output_truncated', note: '完成准备及规则读取，但输出达到 8192 上限被截断，未交付完整策略（不计为输局）。' }
]);

function readSafeReplayFile(path) {
  try {
    if (statSync(path).size > MAX_REPLAY_BYTES) return null;
    const body = JSON.parse(readFileSync(path, 'utf8'));
    if (!body || !Array.isArray(body.frames) || !body.frames.length || !body.world) return null;
    return body;
  } catch {
    return null;
  }
}

function emptyChecklist() {
  return {
    preview: false,
    '1729:normal': false,
    '1729:hard': false,
    '8191:normal': false,
    '8191:hard': false,
    ready: false,
    missing: ['preview', '1729:normal', '1729:hard', '8191:normal', '8191:hard']
  };
}

function createEmptyFirstDraft() {
  return {
    status: 'idle',
    stage: 'idle',
    modelId: null,
    sourceSha256: null,
    currentOpponent: null,
    rows: [],
    blockedAt: null,
    reason: null,
    skipped: [],
    reference: null,
    updatedAt: null
  };
}

function createEmptyPreparedRun() {
  return {
    id: null,
    status: 'idle',
    stage: 'idle',
    modelId: null,
    previewCalls: 0,
    previewLimit: 4,
    trainingCalls: 0,
    trainingLimit: 8,
    latestSourceSha256: null,
    latestRev: null,
    freezeChecklist: emptyChecklist(),
    preview: [],
    previewError: null,
    training: [],
    incidents: [],
    freezeRejected: null,
    currentHoldoutOpponent: null,
    holdoutRows: [],
    result: null,
    updatedAt: null
  };
}

export function apply(ctx) {
  const client = createTrainingClient();
  const referencesRaw = JSON.parse(readFileSync(new URL('./protocol/references.json', import.meta.url), 'utf8'));
  const optional = filename => {
    try { return JSON.parse(readFileSync(new URL(filename, import.meta.url), 'utf8')); }
    catch { return null; }
  };
  const prepData = optional('./protocol/prepared-reference.json');
  const demoReplay = optional('./demo-replay.json');
  const preparedRefs = Array.isArray(prepData) ? prepData : prepData ? [prepData] : [];
  const firstDraftRefs = referencesRaw.map(r => ({
    modelId: r.modelId,
    measuredOn: r.measuredOn,
    attempts: r.attempts,
    totalAttempts: r.totalAttempts ?? r.attempts,
    sessionFinal: r.settings?.sessionFinal ?? null,
    counts: r.counts
  }));

  const state = {
    activeMode: 'idle',
    stage: 'idle',
    references: firstDraftRefs,
    prepared: preparedRefs,
    unscoredPrepared: UNSCORED_PREPARED_NOTES,
    preview: [],
    training: [],
    result: null,
    firstDraft: createEmptyFirstDraft(),
    preparedRun: createEmptyPreparedRun(),
    service: { origin: null, reachable: null, checkedAt: null, error: null }
  };

  let activePrepId = null;

  const prepHooks = {
    onBegin(id) {
      activePrepId = id;
      state.activeMode = 'prepared';
      state.stage = 'prepared';
      state.preview = [];
      state.training = [];
      state.result = null;
      state.preparedRun = {
        ...createEmptyPreparedRun(),
        id,
        status: 'running',
        stage: 'prepared',
        updatedAt: Date.now()
      };
    },
    onPreview(poses, id, meta = {}) {
      if (id !== activePrepId) return;
      state.activeMode = 'prepared';
      state.stage = 'previewing';
      state.preview = poses;
      state.preparedRun.stage = 'previewing';
      state.preparedRun.preview = poses;
      state.preparedRun.previewError = meta.error ?? null;
      if (Number.isInteger(meta.previewCalls)) state.preparedRun.previewCalls = meta.previewCalls;
      if (meta.sourceSha256) state.preparedRun.latestSourceSha256 = meta.sourceSha256;
      if (meta.rev) state.preparedRun.latestRev = meta.rev;
      if (meta.freezeChecklist) state.preparedRun.freezeChecklist = meta.freezeChecklist;
      state.preparedRun.freezeRejected = null;
      state.preparedRun.updatedAt = Date.now();
    },
    onTraining(value, id) {
      if (id !== activePrepId) return;
      state.activeMode = 'prepared';
      state.stage = 'training';
      const entry = { index: state.preparedRun.training.length + 1, ...value };
      state.training = [...state.training.slice(-7), value];
      state.preparedRun.stage = 'training';
      state.preparedRun.training = [...state.preparedRun.training.slice(-15), entry];
      if (Number.isInteger(value.trainingCalls)) state.preparedRun.trainingCalls = value.trainingCalls;
      if (value.sourceSha256) state.preparedRun.latestSourceSha256 = value.sourceSha256;
      if (value.rev) state.preparedRun.latestRev = value.rev;
      if (value.freezeChecklist) state.preparedRun.freezeChecklist = value.freezeChecklist;
      state.preparedRun.freezeRejected = null;
      state.preparedRun.updatedAt = Date.now();
    },
    onFreezeRejected(info) {
      if (info.id !== activePrepId) return;
      state.preparedRun.freezeRejected = {
        sourceSha256: info.sourceSha256,
        rev: info.rev,
        missing: info.missing,
        at: Date.now()
      };
      if (info.freezeChecklist) state.preparedRun.freezeChecklist = info.freezeChecklist;
      state.preparedRun.updatedAt = Date.now();
    },
    onFreezeProgress(info) {
      if (info.id !== activePrepId) return;
      state.activeMode = 'prepared';
      state.stage = 'freezing';
      state.preparedRun.stage = 'freezing';
      state.preparedRun.modelId = info.modelId ?? state.preparedRun.modelId;
      state.preparedRun.latestSourceSha256 = info.sourceSha256 ?? state.preparedRun.latestSourceSha256;
      state.preparedRun.latestRev = info.rev ?? state.preparedRun.latestRev;
      state.preparedRun.currentHoldoutOpponent = info.currentOpponent;
      state.preparedRun.holdoutRows = info.completedRows ?? [];
      state.preparedRun.freezeRejected = null;
      state.preparedRun.updatedAt = Date.now();
    },
    onIncident(incident, id) {
      if (id !== activePrepId) return;
      state.preparedRun.incidents = [...state.preparedRun.incidents.slice(-9), { ...incident, at: Date.now() }];
      state.preparedRun.updatedAt = Date.now();
    },
    onResult(report, id) {
      if (id !== activePrepId) return;
      state.activeMode = 'prepared';
      state.stage = report.status;
      state.result = report;
      state.preparedRun.status = report.status;
      state.preparedRun.stage = report.status;
      state.preparedRun.modelId = report.modelId ?? state.preparedRun.modelId;
      state.preparedRun.previewCalls = report.previewCalls ?? state.preparedRun.previewCalls;
      state.preparedRun.trainingCalls = report.trainingCalls ?? state.preparedRun.trainingCalls;
      state.preparedRun.currentHoldoutOpponent = null;
      state.preparedRun.holdoutRows = report.rows ?? [];
      state.preparedRun.result = report;
      state.preparedRun.updatedAt = Date.now();
    }
  };

  const benchmarkHooks = {
    onSpec() {
      state.activeMode = 'first_draft';
      state.stage = 'spec_loaded';
      state.firstDraft = {
        ...createEmptyFirstDraft(),
        status: 'spec_loaded',
        stage: 'spec_loaded',
        updatedAt: Date.now()
      };
    },
    onBegin({ modelId, sourceSha256 }) {
      state.activeMode = 'first_draft';
      state.stage = 'running';
      state.firstDraft = {
        ...createEmptyFirstDraft(),
        status: 'running',
        stage: 'running',
        modelId,
        sourceSha256,
        updatedAt: Date.now()
      };
    },
    onTierStart({ opponent }) {
      state.activeMode = 'first_draft';
      state.stage = 'running';
      state.firstDraft.currentOpponent = opponent;
      state.firstDraft.updatedAt = Date.now();
    },
    onTierDone({ rows }) {
      state.firstDraft.rows = rows;
      state.firstDraft.currentOpponent = null;
      state.firstDraft.updatedAt = Date.now();
    },
    onResult(report) {
      state.activeMode = 'first_draft';
      state.stage = report.status;
      state.firstDraft = {
        status: report.status,
        stage: report.status,
        modelId: report.modelId ?? null,
        sourceSha256: report.sourceSha256 ?? null,
        currentOpponent: null,
        rows: report.rows ?? [],
        blockedAt: report.blockedAt ?? null,
        reason: report.reason ?? null,
        skipped: report.skipped ?? [],
        reference: report.reference ?? null,
        updatedAt: Date.now()
      };
    }
  };

  const blockTrialReason = () => {
    if (state.preparedRun.status === 'running') {
      return '当前处于准备评测批次中，请使用受预算约束的 tank_agent_train，不可调用 tank_trial 绕过 8 次训练预算。';
    }
    if (state.firstDraft.status === 'spec_loaded' || state.firstDraft.status === 'running') {
      return '当前处于首稿直测阶段，禁止试跑或修订；请直接调用 tank_benchmark 提交唯一首稿。';
    }
    return null;
  };

  for (const tool of [
    ...makeTools(client, { blockTrialReason }),
    ...makeBenchmarkTools(client, benchmarkHooks),
    ...makePrepTools(client, prepHooks)
  ]) ctx.tools.register(tool);

  function verifiedRoundReplay(mode, run, opponent, seed, start) {
    const dir = process.env.DSH_TANK_REPLAY_DIR;
    if (!dir || !run?.sourceSha256 || !Array.isArray(run?.rows)) return null;
    const row = run.rows.find(r => r.opponent === opponent);
    const round = row?.rounds?.find(r => r.seed === seed && r.start === start);
    if (!round) return null;
    const shortSha = run.sourceSha256.slice(0, 12);
    const candidates = [join(dir, 'rounds', `${shortSha}-${seed}-${opponent}-${start}.json`)];
    if (mode === 'prepared' && seed === 31013 && opponent === 'easy' && start === 1) {
      candidates.push(join(dir, 'latest.json'));
    }
    for (const filePath of candidates) {
      const body = readSafeReplayFile(filePath);
      if (!body) continue;
      if (body.sourceSha256 === run.sourceSha256 &&
          body.seed === round.seed &&
          body.start === round.start &&
          body.opponent === opponent &&
          body.outcome === round.result) {
        return { ...body, replayKind: 'live_run', mode, modelId: run.modelId ?? null };
      }
    }
    return null;
  }

  function listLiveReplaySlots() {
    const dir = process.env.DSH_TANK_REPLAY_DIR;
    if (!dir) return [];
    const slots = [];
    const sources = [
      { mode: 'prepared', run: state.preparedRun.result },
      { mode: 'first_draft', run: state.firstDraft.rows.length ? state.firstDraft : null }
    ];
    for (const { mode, run } of sources) {
      if (!run?.sourceSha256 || !Array.isArray(run.rows)) continue;
      for (const row of run.rows) {
        for (const round of row.rounds ?? []) {
          if (verifiedRoundReplay(mode, run, row.opponent, round.seed, round.start)) {
            slots.push({
              mode,
              opponent: row.opponent,
              seed: round.seed,
              start: round.start,
              outcome: round.result,
              seconds: round.seconds
            });
          }
        }
      }
    }
    return slots;
  }

  function resolveLiveReplay(url) {
    const modeParam = url.searchParams.get('mode');
    const oppParam = url.searchParams.get('opponent');
    const seedParam = url.searchParams.get('seed');
    const startParam = url.searchParams.get('start');
    if (modeParam && oppParam && seedParam && startParam) {
      if (!ALLOWED_MODES.has(modeParam) || !ALLOWED_OPPONENTS.has(oppParam)) return null;
      const seed = Number(seedParam);
      const start = Number(startParam);
      if (!Number.isSafeInteger(seed) || (start !== 1 && start !== 2)) return null;
      const run = modeParam === 'prepared' ? state.preparedRun.result : state.firstDraft;
      return verifiedRoundReplay(modeParam, run, oppParam, seed, start);
    }
    const slots = listLiveReplaySlots();
    if (!slots.length) return null;
    const preferred = slots.find(s => s.mode === state.activeMode) ?? slots[0];
    const run = preferred.mode === 'prepared' ? state.preparedRun.result : state.firstDraft;
    return verifiedRoundReplay(preferred.mode, run, preferred.opponent, preferred.seed, preferred.start);
  }

  ctx.inject?.(['webServer'], scope => {
    scope.webServer.register({
      kind: 'exact',
      path: '/api/tank-plugin/dashboard',
      auth: 'required',
      async handler(req, res) {
        if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET' }); res.end(); return; }
        const parsed = new URL(req.url ?? '/api/tank-plugin/dashboard', 'http://127.0.0.1');
        let gameOrigin = 'http://127.0.0.1:8080';
        try { gameOrigin = baseURL(process.env.DSH_TANK_URL).origin; } catch { gameOrigin = String(process.env.DSH_TANK_URL ?? ''); }
        if (parsed.searchParams.get('check') === '1' || state.service.checkedAt === null || Date.now() - state.service.checkedAt > 15_000) {
          state.service = await probeService();
        }
        const liveSlots = listLiveReplaySlots();
        const payload = {
          ...state,
          gameOrigin,
          replayDirConfigured: Boolean(process.env.DSH_TANK_REPLAY_DIR),
          replayAvailable: liveSlots.length > 0,
          demoAvailable: Boolean(demoReplay),
          replays: {
            liveAvailable: liveSlots.length > 0,
            liveSlots,
            demoAvailable: Boolean(demoReplay),
            demoMeta: demoReplay ? {
              modelId: 'gpt-6.3-astra',
              measuredOn: '2026-12-14',
              protocol: 'boji-agent-preparation-v1',
              seed: demoReplay.seed,
              start: demoReplay.start,
              opponent: demoReplay.opponent,
              outcome: demoReplay.outcome
            } : null
          }
        };
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        });
        res.end(JSON.stringify(payload));
      }
    });

    scope.webServer.register({
      kind: 'exact',
      path: '/api/tank-plugin/replay',
      auth: 'required',
      handler(req, res) {
        if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET' }); res.end(); return; }
        const parsed = new URL(req.url ?? '/api/tank-plugin/replay', 'http://127.0.0.1');
        const isSample = parsed.searchParams.get('sample') === '1';
        const body = isSample
          ? (demoReplay ? {
              ...demoReplay,
              replayKind: 'historical_demo',
              modelId: 'gpt-6.3-astra',
              measuredOn: '2026-12-14'
            } : null)
          : resolveLiveReplay(parsed);
        res.writeHead(body ? 200 : 404, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        });
        res.end(JSON.stringify(body ?? { status: 'replay_unavailable' }));
      }
    });
  });
}
