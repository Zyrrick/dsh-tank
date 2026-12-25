window.__ModuleLoader__.load({
  id: 'dsh-tank',
  factory: require => {
    const React = require('react');
    const e = React.createElement;
    const KIND = 'dsh-tank';

    const TIER_LABELS = { easy: '简单', normal: '普通', hard: '困难' };
    const OUTCOME_LABELS = { win: '胜', loss: '负', draw: '平', error: '错误' };
    const STAGE_LABELS = {
      idle: '待开始',
      spec_loaded: '首稿 · 已读规范',
      running: '首稿 · 评测中',
      prepared: '准备 · 已读规则',
      previewing: '准备 · 单步预演',
      training: '准备 · 训练迭代',
      freezing: '准备 · 留出评测中',
      complete: '评测完成',
      script_error: '脚本错误',
      invalid: '存在执行错误',
      incomplete: '未完成',
      cancelled: '已取消',
      error: '异常中断'
    };
    const CONTROL_LABELS = [
      ['forward', '前进'],
      ['reverse', '后退'],
      ['left', '左转'],
      ['right', '右转'],
      ['fire', '开火']
    ];
    const CHECKLIST_ITEMS = [
      ['preview', '预演通过'],
      ['1729:normal', '1729 · 普通'],
      ['1729:hard', '1729 · 困难'],
      ['8191:normal', '8191 · 普通'],
      ['8191:hard', '8191 · 困难']
    ];

    const FULL_EVAL_PROMPT = '先调用 tank_agent_prepare 读取任务和 CEL 指南。请在预算内编写脚本，用 tank_agent_preview 和 tank_agent_train 检查表现，根据执行反馈修订（不要调用 tank_trial）。用同一份最终源码完成有效预演和四组训练后调用 tank_agent_freeze。仅在能确认准确模型 ID 时填写 modelId，不确定则留空，不必执行终端命令查配置。逐档报告胜负平、错误和未完成情况，并说明一次具体修改的依据。';
    const FIRST_DRAFT_PROMPT = '请调用 tank_benchmark_spec，按固定题目和随包 CEL 指南独立生成一份完整源码，不试跑、不修改。调用 tank_benchmark 一次。仅在知道确切模型 ID 时填写 modelId，不确定则留空，不必执行终端命令查配置。按难度报告胜负平、错误和已有的同条件参考。';

    const styles = {
      root: {
        height: '100%',
        overflowY: 'auto',
        padding: '14px 14px 24px',
        boxSizing: 'border-box',
        background: 'var(--dsw-alias-bg-layer-1, #0f1724)',
        color: 'var(--dsw-alias-label-primary, #e8f0fb)',
        font: '13px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
      },
      header: {
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        paddingBottom: 12,
        borderBottom: '1px solid var(--dsw-alias-border-l2, #26364d)',
        marginBottom: 12
      },
      titleRow: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        flexWrap: 'wrap'
      },
      title: { margin: 0, fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' },
      subtitle: { margin: 0, fontSize: 12, color: 'var(--dsw-alias-label-secondary, #9db2ce)' },
      row: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
      between: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
      card: {
        border: '1px solid var(--dsw-alias-border-l2, #26364d)',
        borderRadius: 10,
        padding: 12,
        marginBottom: 10,
        background: 'var(--dsw-alias-bg-layer-2, #152133)'
      },
      cardTitle: { margin: '0 0 8px', fontSize: 13, fontWeight: 600 },
      muted: { fontSize: 12, color: 'var(--dsw-alias-label-secondary, #9db2ce)', margin: '4px 0' },
      caption: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary, #7990ae)', margin: '4px 0', display: 'block' },
      btn: {
        padding: '5px 10px',
        border: '1px solid var(--dsw-alias-border-l2, #38506e)',
        borderRadius: 6,
        background: 'var(--dsw-alias-bg-layer-3, #1e2f46)',
        color: 'var(--dsw-alias-label-primary, #eef4ff)',
        fontSize: 12,
        cursor: 'pointer',
        lineHeight: 1.3
      },
      btnPrimary: {
        padding: '5px 10px',
        border: '1px solid #3b82f6',
        borderRadius: 6,
        background: 'rgba(59, 130, 246, 0.2)',
        color: 'var(--dsw-alias-label-primary, #eef4ff)',
        fontSize: 12,
        fontWeight: 500,
        cursor: 'pointer',
        lineHeight: 1.3
      },
      tabBar: {
        display: 'grid',
        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
        gap: 4,
        padding: 3,
        borderRadius: 8,
        background: 'var(--dsw-alias-bg-layer-2, #152133)',
        border: '1px solid var(--dsw-alias-border-l2, #26364d)',
        marginBottom: 12
      },
      tabBtn: active => ({
        padding: '6px 4px',
        borderRadius: 6,
        border: 'none',
        cursor: 'pointer',
        fontSize: 12,
        fontWeight: active ? 600 : 400,
        background: active ? 'var(--dsw-alias-state-business-primary, #3b82f6)' : 'transparent',
        color: active ? '#ffffff' : 'var(--dsw-alias-label-secondary, #9db2ce)',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis'
      }),
      badge: tone => {
        const palette = {
          neutral: ['rgba(100,116,139,0.14)', 'rgba(100,116,139,0.34)'],
          info: ['rgba(37,99,235,0.14)', 'rgba(37,99,235,0.42)'],
          ok: ['rgba(22,163,74,0.14)', 'rgba(22,163,74,0.42)'],
          warn: ['rgba(217,119,6,0.15)', 'rgba(217,119,6,0.45)'],
          danger: ['rgba(220,38,38,0.15)', 'rgba(220,38,38,0.45)']
        }[tone] ?? ['rgba(100,116,139,0.14)', 'rgba(100,116,139,0.34)'];
        return {
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          padding: '2px 7px',
          borderRadius: 999,
          fontSize: 11,
          fontWeight: 500,
          background: palette[0],
          color: 'var(--dsw-alias-label-primary, #e8f0fb)',
          border: '1px solid ' + palette[1]
        };
      },
      alert: tone => {
        const palette = {
          warn: ['rgba(217,119,6,0.11)', 'rgba(217,119,6,0.38)', '#d97706'],
          danger: ['rgba(220,38,38,0.11)', 'rgba(220,38,38,0.38)', '#dc2626'],
          info: ['rgba(37,99,235,0.10)', 'rgba(37,99,235,0.36)', '#2563eb']
        }[tone] ?? ['rgba(37,99,235,0.10)', 'rgba(37,99,235,0.36)', '#2563eb'];
        return {
          padding: '8px 10px',
          borderRadius: 8,
          border: '1px solid ' + palette[1],
          borderLeft: '3px solid ' + palette[2],
          background: palette[0],
          color: 'var(--dsw-alias-label-primary, #e8f0fb)',
          fontSize: 12,
          margin: '8px 0'
        };
      },
      table: {
        width: '100%',
        borderCollapse: 'collapse',
        fontSize: 12,
        marginTop: 6
      },
      th: {
        textAlign: 'left',
        padding: '6px 6px',
        fontWeight: 500,
        fontSize: 11,
        color: 'var(--dsw-alias-label-tertiary, #7990ae)',
        borderBottom: '1px solid var(--dsw-alias-border-l2, #26364d)'
      },
      td: {
        padding: '6px 6px',
        borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,0.12))',
        verticalAlign: 'top'
      },
      mono: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: 11,
        whiteSpace: 'nowrap'
      }
    };

    function formatCounts(value) {
      if (!value) return '—';
      if (Array.isArray(value)) return value.join('／');
      const base = [value.win ?? 0, value.loss ?? 0, value.draw ?? 0].join('／');
      return value.error ? base + ' · 错误 ' + value.error : base;
    }

    function sumCounts(rows) {
      return (rows ?? []).reduce((acc, row) => {
        const c = row.counts ?? {};
        acc.win += c.win ?? 0;
        acc.loss += c.loss ?? 0;
        acc.draw += c.draw ?? 0;
        acc.error += c.error ?? 0;
        return acc;
      }, { win: 0, loss: 0, draw: 0, error: 0 });
    }

    function sumArrayCounts(countsObj) {
      const tiers = ['easy', 'normal', 'hard'];
      return tiers.reduce((acc, tier) => {
        const arr = countsObj?.[tier];
        if (Array.isArray(arr)) {
          acc[0] += arr[0] ?? 0;
          acc[1] += arr[1] ?? 0;
          acc[2] += arr[2] ?? 0;
        }
        return acc;
      }, [0, 0, 0]);
    }

    function formatDate(value) {
      if (!value) return '—';
      if (typeof value === 'string') return value;
      if (typeof value === 'number') {
        try { return new Date(value).toISOString().slice(0, 10); } catch { return String(value); }
      }
      return String(value);
    }

    function stageTone(stage) {
      if (stage === 'complete') return 'ok';
      if (stage === 'script_error' || stage === 'invalid' || stage === 'error') return 'danger';
      if (stage === 'incomplete' || stage === 'cancelled') return 'warn';
      if (stage && stage !== 'idle') return 'info';
      return 'neutral';
    }

    function TankPose({ pose, color, keyPrefix }) {
      if (!pose || !Number.isFinite(pose.x) || !Number.isFinite(pose.y)) return null;
      const deg = Number(pose.angle ?? 0) * 180 / Math.PI;
      return e('g', { key: keyPrefix, transform: 'translate(' + pose.x + ' ' + pose.y + ') rotate(' + deg + ')' },
        e('rect', { x: -11, y: -8, width: 21, height: 16, rx: 3, fill: color, stroke: '#08101c', strokeWidth: 1.5 }),
        e('circle', { cx: -1, cy: 0, r: 4.2, fill: '#0b1626', opacity: 0.45 }),
        e('path', { d: 'M 0 0 H 16', stroke: '#f0f7ff', strokeWidth: 3.2, strokeLinecap: 'round' })
      );
    }

    function PreviewBoard({ scene, error }) {
      if (error) {
        return e('div', { style: styles.alert('danger'), role: 'alert' }, '预演失败：', error);
      }
      if (!scene) {
        return e('p', { style: styles.muted }, '调用 tank_agent_preview 后可在此查看三个固定局面的单步动作与坐标反馈。');
      }
      const cell = scene.self && Number(scene.self.y) / (scene.id === 'returning_shot' ? 2.5 : 1.5);
      if (!Number.isFinite(cell) || cell <= 0) {
        return e('p', { style: styles.muted }, '该局面未返回可绘制坐标。');
      }
      const W = 5 * cell;
      const H = 3 * cell;
      return e(React.Fragment, null,
        e('svg', {
          role: 'img',
          'aria-label': scene.summary || '单步预演局面',
          viewBox: '-4 -4 ' + (W + 8) + ' ' + (H + 8),
          style: { width: '100%', background: '#0b1523', borderRadius: 8, border: '1px solid #26364d', display: 'block' }
        },
          e('rect', { width: W, height: H, fill: 'none', stroke: '#7f9ac2', strokeWidth: 3 }),
          e('path', { d: 'M ' + (2 * cell) + ' ' + cell + ' V ' + (2 * cell) + ' H ' + W, stroke: '#7f9ac2', strokeWidth: 3, fill: 'none' }),
          TankPose({ pose: scene.self, color: '#34d399', keyPrefix: 'self' }),
          ...(scene.opponents ?? []).map((opp, idx) => TankPose({ pose: opp, color: '#fb7185', keyPrefix: 'opp-' + idx })),
          ...(scene.bullets ?? []).filter(b => Number.isFinite(b.x) && Number.isFinite(b.y)).map((b, idx) =>
            e('circle', { key: 'bullet-' + idx, cx: b.x, cy: b.y, r: 3.4, fill: '#facc15', stroke: '#1e293b', strokeWidth: 0.8 }))
        ),
        e('p', { style: { ...styles.muted, marginTop: 8 } }, scene.summary || scene.id),
        scene.error
          ? e('div', { style: styles.alert('danger'), role: 'alert' }, '脚本错误：', scene.error)
          : e('div', { style: { ...styles.row, marginTop: 4 } },
              e('span', { style: styles.caption }, '本步动作：'),
              ...CONTROL_LABELS.map(([key, label]) => {
                const active = Boolean(scene.controls?.[key]);
                return e('span', { key, style: styles.badge(active ? 'ok' : 'neutral') }, label);
              })
            )
      );
    }

    function SameModelReference({ run, catalog }) {
      if (run?.status !== 'complete' || !run.modelId) return null;
      const ref = catalog?.find(r => r.modelId === run.modelId && r.protocol === run.protocol && r.heldOutSeed === run.heldOutSeed);
      if (!ref) return null;
      const lines = (run.rows ?? []).map(row => {
        const prior = ref.counts?.[row.opponent];
        const current = row.counts;
        if (!prior || !current || current.error) return null;
        const n = prior.reduce((a, b) => a + b, 0);
        const m = (current.win ?? 0) + (current.loss ?? 0) + (current.draw ?? 0);
        if (!n || !m) return null;
        const delta = (100 * (current.win / m - prior[0] / n)).toFixed(1).replace(/\.0$/, '');
        const signed = (Number(delta) > 0 ? '+' : '') + delta;
        return e('div', { key: row.opponent, style: { fontSize: 12, margin: '3px 0' } },
          TIER_LABELS[row.opponent] + '：本次 ' + formatCounts(current) + '，参考 ' + formatCounts(prior) + '（胜率 ' + signed + ' 个百分点）'
        );
      }).filter(Boolean);
      if (!lines.length) return null;
      return e('div', { style: styles.alert('info') },
        e('div', { style: { fontWeight: 600, marginBottom: 4 } }, '同模型同条件留出参考对照（' + ref.modelId + '）'),
        ...lines,
        e('small', { style: { display: 'block', marginTop: 4, opacity: 0.85 } }, '仅在模型 ID、协议与留出地图一致且完成时展示；单样本存在抽样波动，不能直接判定模型降智。')
      );
    }

    function TierResultsTable({ rows, expandedTier, onToggleTier }) {
      if (!rows || !rows.length) return null;
      const total = sumCounts(rows);
      return e('table', { style: styles.table },
        e('thead', null,
          e('tr', null,
            e('th', { style: styles.th }, '陪练'),
            e('th', { style: styles.th }, '胜／负／平'),
            e('th', { style: styles.th }, '错误'),
            e('th', { style: styles.th }, '详情')
          )
        ),
        e('tbody', null,
          ...rows.flatMap(row => {
            const isOpen = expandedTier === row.opponent;
            const c = row.counts ?? {};
            const mainRow = e('tr', { key: row.opponent },
              e('td', { style: styles.td }, TIER_LABELS[row.opponent] ?? row.opponent),
              e('td', { style: { ...styles.td, ...styles.mono } }, [c.win ?? 0, c.loss ?? 0, c.draw ?? 0].join('／')),
              e('td', { style: styles.td },
                c.error
                  ? e('span', { style: styles.badge('danger') }, c.error + ' 局')
                  : e('span', { style: styles.badge('ok') }, '0')
              ),
              e('td', { style: styles.td },
                row.rounds?.length
                  ? e('button', {
                      style: { ...styles.btn, padding: '2px 7px', fontSize: 11 },
                      onClick: () => onToggleTier(isOpen ? '' : row.opponent)
                    }, isOpen ? '收起' : '逐局 (' + row.rounds.length + ')')
                  : '—'
              )
            );
            if (!isOpen || !row.rounds?.length) return [mainRow];
            const detailRow = e('tr', { key: row.opponent + '-detail' },
              e('td', { colSpan: 4, style: { ...styles.td, background: 'rgba(15, 23, 42, 0.45)', padding: '6px 8px' } },
                ...row.rounds.map((rd, idx) =>
                  e('div', { key: idx, style: { fontSize: 11, padding: '3px 0', borderBottom: idx < row.rounds.length - 1 ? '1px dashed rgba(148,163,184,0.16)' : 'none' } },
                    e('span', { style: styles.mono }, '地图 ' + rd.seed + ' · 出生位 ' + (rd.start === 1 ? 'A' : 'B') + ' · '),
                    e('span', { style: styles.badge(rd.result === 'win' ? 'ok' : rd.result === 'error' ? 'danger' : rd.result === 'draw' ? 'warn' : 'neutral') },
                      OUTCOME_LABELS[rd.result] ?? rd.result
                    ),
                    e('span', { style: { marginLeft: 6, color: 'var(--dsw-alias-label-secondary, #9db2ce)' } },
                      (rd.seconds ?? 0) + 's · ' + (rd.reason || '—')
                    ),
                    rd.failures?.length
                      ? e('div', { style: { color: '#dc2626', marginTop: 2 } },
                          rd.failures.map(f => (f.side === 'pilot' ? '脚本错误：' : '陪练：') + f.message).join('；')
                        )
                      : null
                  )
                )
              )
            );
            return [mainRow, detailRow];
          }),
          e('tr', { key: 'total', style: { fontWeight: 600 } },
            e('td', { style: styles.td }, '合计'),
            e('td', { style: { ...styles.td, ...styles.mono } }, total.win + ' 胜 ' + total.loss + ' 负 ' + total.draw + ' 平'),
            e('td', { style: styles.td }, total.error ? total.error + ' 错' : '0'),
            e('td', { style: styles.td }, (total.win + total.loss + total.draw + total.error) + ' 局')
          )
        )
      );
    }

    function RevisionComparison({ training }) {
      if (!Array.isArray(training) || training.length < 2) return null;
      const byCombo = new Map();
      for (const item of training) {
        const key = item.seed + ':' + item.opponent;
        if (!byCombo.has(key)) byCombo.set(key, []);
        byCombo.get(key).push(item);
      }
      const diffs = [];
      for (const [key, list] of byCombo) {
        if (list.length < 2) continue;
        const first = list[0];
        const last = list[list.length - 1];
        if (first.sourceSha256 && last.sourceSha256 && first.sourceSha256 === last.sourceSha256) continue;
        const deltaWin = (last.counts?.win ?? 0) - (first.counts?.win ?? 0);
        diffs.push({ key, seed: first.seed, opponent: first.opponent, first, last, deltaWin });
      }
      if (!diffs.length) return null;
      return e('div', { style: styles.alert('info') },
        e('div', { style: { fontWeight: 600, marginBottom: 4 } }, '同条件修订前后对比'),
        ...diffs.map(d =>
          e('div', { key: d.key, style: { fontSize: 12, margin: '2px 0' } },
            '地图 ' + d.seed + ' · ' + (TIER_LABELS[d.opponent] ?? d.opponent) + '：',
            (d.first.rev ? 'v' + d.first.rev : '初版') + ' ' + formatCounts(d.first.counts),
            ' → ',
            (d.last.rev ? 'v' + d.last.rev : '新版') + ' ' + formatCounts(d.last.counts),
            '（胜场 ' + (d.deltaWin > 0 ? '+' : '') + d.deltaWin + '）'
          )
        )
      );
    }

    function ReplayPlayer({ endpoint, badgeText, badgeTone, headerNote, autoLoad }) {
      const [replay, setReplay] = React.useState(null);
      const [loading, setLoading] = React.useState(false);
      const [error, setError] = React.useState('');
      const [frameIdx, setFrameIdx] = React.useState(0);
      const [playing, setPlaying] = React.useState(false);
      const [speed, setSpeed] = React.useState(1);

      React.useEffect(() => {
        setReplay(null);
        setError('');
        setFrameIdx(0);
        setPlaying(false);
      }, [endpoint]);

      React.useEffect(() => {
        if (!playing || !replay?.frames?.length) return;
        const intervalMs = Math.max(25, Math.round(100 / speed));
        const timer = setInterval(() => {
          setFrameIdx(prev => {
            if (prev >= replay.frames.length - 1) {
              setPlaying(false);
              return prev;
            }
            return prev + 1;
          });
        }, intervalMs);
        return () => clearInterval(timer);
      }, [playing, replay, speed]);

      async function loadReplay() {
        setLoading(true);
        setError('');
        try {
          const res = await fetch(endpoint, { cache: 'no-store' });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const json = await res.json();
          if (!json?.frames?.length || !json?.world) throw new Error('回放数据不完整');
          setReplay(json);
          setFrameIdx(0);
          setPlaying(true);
        } catch (err) {
          setError('加载回放失败：' + (err?.message ?? err));
        } finally {
          setLoading(false);
        }
      }

      React.useEffect(() => {
        if (autoLoad) loadReplay();
      }, [endpoint, autoLoad]);

      const frames = replay?.frames ?? [];
      const currentFrame = frames[frameIdx] ?? null;
      const world = replay?.world ?? null;
      const seconds = currentFrame ? (currentFrame.tick / 60).toFixed(1) : '0.0';

      return e('div', null,
        e('div', { style: { ...styles.between, marginBottom: 8 } },
          e('span', { style: styles.badge(badgeTone) }, badgeText),
          replay
            ? e('span', { style: styles.mono }, '地图 ' + replay.seed + ' · ' + (TIER_LABELS[replay.opponent] ?? replay.opponent) + ' · 出生位 ' + (replay.start === 1 ? 'A' : 'B') + ' · ' + (OUTCOME_LABELS[replay.outcome] ?? replay.outcome))
            : null
        ),
        headerNote ? e('div', { style: styles.alert(badgeTone === 'warn' ? 'warn' : 'info') }, headerNote) : null,
        error ? e('div', { style: styles.alert('danger'), role: 'alert' }, error) : null,
        !replay
          ? e('button', { style: styles.btnPrimary, disabled: loading, onClick: loadReplay },
              loading ? '正在加载回放…' : (badgeTone === 'warn' ? '加载 6.3 Astra 示例回放' : '加载本次对局回放')
            )
          : e(React.Fragment, null,
              e('div', { style: { ...styles.between, marginBottom: 6 } },
                e('div', { style: styles.row },
                  e('span', { style: styles.badge(currentFrame?.tanks?.[0]?.alive ? 'ok' : 'danger') },
                    '己方（绿）：' + (currentFrame?.tanks?.[0]?.alive ? '存活' : '阵亡')
                  ),
                  e('span', { style: styles.badge(currentFrame?.tanks?.[1]?.alive ? 'warn' : 'neutral') },
                    '陪练（橙）：' + (currentFrame?.tanks?.[1]?.alive ? '存活' : '阵亡')
                  )
                ),
                e('span', { style: styles.mono }, 't = ' + seconds + 's · 帧 ' + (frameIdx + 1) + '/' + frames.length)
              ),
              currentFrame && world
                ? e('svg', {
                    role: 'img',
                    'aria-label': '评测对局回放',
                    viewBox: '0 0 ' + world.width + ' ' + world.height,
                    style: { width: '100%', background: '#0b1523', borderRadius: 8, border: '1px solid #26364d', display: 'block' }
                  },
                    ...(world.walls ?? []).map((wall, idx) =>
                      e('rect', { key: 'w-' + idx, x: wall.x, y: wall.y, width: wall.w, height: wall.h, fill: '#6c87ae', rx: 1 })),
                    ...(currentFrame.tanks ?? []).map((tank, idx) =>
                      tank?.alive ? TankPose({ pose: tank, color: idx === 0 ? '#34d399' : '#fb7185', keyPrefix: 't-' + idx }) : null),
                    ...(currentFrame.bullets ?? []).map((b, idx) =>
                      e('circle', { key: 'b-' + idx, cx: b.x, cy: b.y, r: 3.4, fill: '#facc15', stroke: '#1e293b', strokeWidth: 0.7 }))
                  )
                : null,
              e('input', {
                type: 'range',
                'aria-label': '回放位置',
                min: 0,
                max: Math.max(0, frames.length - 1),
                value: frameIdx,
                onChange: ev => { setFrameIdx(Number(ev.target.value)); setPlaying(false); },
                style: { width: '100%', margin: '8px 0 6px' }
              }),
              e('div', { style: styles.between },
                e('div', { style: styles.row },
                  e('button', {
                    style: styles.btnPrimary,
                    onClick: () => {
                      if (frameIdx >= frames.length - 1) { setFrameIdx(0); setPlaying(true); }
                      else setPlaying(!playing);
                    }
                  }, playing && frameIdx < frames.length - 1 ? '暂停' : '播放'),
                  e('button', { style: styles.btn, onClick: () => { setPlaying(false); setFrameIdx(Math.max(0, frameIdx - 1)); } }, '上一帧'),
                  e('button', { style: styles.btn, onClick: () => { setPlaying(false); setFrameIdx(Math.min(frames.length - 1, frameIdx + 1)); } }, '下一帧'),
                  e('button', { style: styles.btn, onClick: () => { setFrameIdx(0); setPlaying(true); } }, '重播')
                ),
                e('div', { style: styles.row },
                  ...[0.5, 1, 2].map(rate =>
                    e('button', {
                      key: rate,
                      style: speed === rate ? styles.btnPrimary : styles.btn,
                      onClick: () => setSpeed(rate)
                    }, rate + 'x')
                  )
                )
              )
            )
      );
    }

    function Panel() {
      const [data, setData] = React.useState(null);
      const [err, setErr] = React.useState('');
      const [activeTab, setActiveTab] = React.useState('prepared');
      const [sceneIdx, setSceneIdx] = React.useState(0);
      const [refreshTick, setRefreshTick] = React.useState(0);
      const [checkingService, setCheckingService] = React.useState(false);
      const [expandedPrepTier, setExpandedPrepTier] = React.useState('');
      const [expandedFirstTier, setExpandedFirstTier] = React.useState('');
      const [replaySource, setReplaySource] = React.useState('auto');
      const [demoAutoLoad, setDemoAutoLoad] = React.useState(false);
      const [selectedSlotIdx, setSelectedSlotIdx] = React.useState(0);
      const [copiedKey, setCopiedKey] = React.useState('');
      const [showPrompts, setShowPrompts] = React.useState(false);

      React.useEffect(() => {
        const ctrl = new AbortController();
        let timer;
        async function read(forceCheck) {
          try {
            const url = '/api/tank-plugin/dashboard' + (forceCheck ? '?check=1' : '');
            const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            setData(await res.json());
            setErr('');
          } catch (error) {
            if (!ctrl.signal.aborted) setErr('无法连接插件数据：' + error.message);
          } finally {
            if (forceCheck) setCheckingService(false);
          }
          if (!ctrl.signal.aborted) timer = setTimeout(() => read(false), 2600);
        }
        read(checkingService);
        return () => { ctrl.abort(); clearTimeout(timer); };
      }, [refreshTick]);

      function copyPrompt(key, text) {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(text).then(() => {
            setCopiedKey(key);
            setTimeout(() => setCopiedKey(''), 1800);
          }).catch(() => {});
        }
      }

      const prep = data?.preparedRun ?? null;
      const firstDraft = data?.firstDraft ?? null;
      const previewList = prep?.preview ?? data?.preview ?? [];
      const trainingList = prep?.training ?? data?.training ?? [];
      const preparedResult = prep?.result ?? data?.result ?? null;
      const activeMode = data?.activeMode ?? (preparedResult ? 'prepared' : 'idle');
      const activeStage = data?.stage ?? preparedResult?.status ?? 'idle';
      const activeModel = (activeMode === 'first_draft' ? firstDraft?.modelId : (preparedResult?.modelId ?? prep?.modelId)) ?? null;
      const service = data?.service ?? null;
      const liveSlots = data?.replays?.liveSlots ?? [];
      const hasLiveReplay = Boolean(data?.replays?.liveAvailable ?? data?.replayAvailable);
      const hasDemoReplay = Boolean(data?.replays?.demoAvailable ?? data?.demoAvailable);
      const effectiveReplaySource = replaySource === 'auto' ? (hasLiveReplay ? 'live' : 'demo') : replaySource;
      const activeLiveSlot = liveSlots[selectedSlotIdx] ?? liveSlots[0] ?? null;
      const liveReplayUrl = activeLiveSlot
        ? '/api/tank-plugin/replay?mode=' + encodeURIComponent(activeLiveSlot.mode) +
          '&opponent=' + encodeURIComponent(activeLiveSlot.opponent) +
          '&seed=' + encodeURIComponent(activeLiveSlot.seed) +
          '&start=' + encodeURIComponent(activeLiveSlot.start)
        : '/api/tank-plugin/replay';

      const checklist = prep?.freezeChecklist ?? null;
      const previewCalls = prep?.previewCalls ?? preparedResult?.previewCalls ?? 0;
      const trainingCalls = prep?.trainingCalls ?? preparedResult?.trainingCalls ?? trainingList.length;
      const holdoutRows = preparedResult?.rows ?? prep?.holdoutRows ?? [];

      return e('main', { style: styles.root },
        // Header
        e('header', { style: styles.header },
          e('div', { style: styles.titleRow },
            e('h2', { style: styles.title }, '模型能力评测'),
            e('span', { style: styles.badge(stageTone(activeStage)) }, STAGE_LABELS[activeStage] ?? activeStage)
          ),
          e('p', { style: styles.subtitle }, '用虚拟坦克 CEL 编程任务检验代码生成、工具使用、反馈迭代与未见地图泛化。'),
          e('div', { style: styles.between },
            e('div', { style: styles.row },
              e('span', { style: styles.badge(activeModel ? 'info' : 'neutral') }, '模型：' + (activeModel || '待识别')),
              service?.reachable === true
                ? e('span', { style: styles.badge('ok') }, '本地服务在线')
                : service?.reachable === false
                  ? e('span', { style: styles.badge('warn') }, '本地服务未启动')
                  : e('span', { style: styles.badge('neutral') }, '服务未检测')
            ),
            e('div', { style: styles.row },
              e('button', {
                style: styles.btn,
                onClick: () => { setCheckingService(true); setRefreshTick(t => t + 1); }
              }, checkingService ? '检测中…' : '检测服务'),
              e('button', { style: styles.btn, onClick: () => setShowPrompts(!showPrompts) }, showPrompts ? '收起指令' : '触发指令'),
              e('button', { style: styles.btn, onClick: () => setRefreshTick(t => t + 1) }, '刷新')
            )
          ),
          showPrompts
            ? e('div', { style: { ...styles.card, marginTop: 4, marginBottom: 0 } },
                e('div', { style: styles.between },
                  e('span', { style: { fontSize: 12, fontWeight: 600 } }, '一句话触发评测（复制到对话发送）'),
                  data?.gameOrigin
                    ? e('a', { href: data.gameOrigin + '/', target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--dsw-alias-state-business-primary, #3b82f6)', fontSize: 11 } }, data.gameOrigin)
                    : null
                ),
                e('div', { style: { ...styles.row, marginTop: 8 } },
                  e('button', { style: styles.btnPrimary, onClick: () => copyPrompt('full', FULL_EVAL_PROMPT) },
                    copiedKey === 'full' ? '已复制完整评测指令' : '复制完整评测指令（推荐）'
                  ),
                  e('button', { style: styles.btn, onClick: () => copyPrompt('first', FIRST_DRAFT_PROMPT) },
                    copiedKey === 'first' ? '已复制首稿直测指令' : '复制首稿直测指令'
                  )
                ),
                e('span', { style: styles.caption }, '提示：仅播放内置示例回放无需启动游戏服务；现场评测需先在本地启动固定版本游戏服务。')
              )
            : null
        ),

        err ? e('div', { style: styles.alert('danger'), role: 'alert' }, err) : null,

        // Mode Tabs (strict separation)
        e('nav', { style: styles.tabBar, 'aria-label': '评测视图切换' },
          e('button', { style: styles.tabBtn(activeTab === 'prepared'), onClick: () => setActiveTab('prepared') }, '准备后评测'),
          e('button', { style: styles.tabBtn(activeTab === 'first_draft'), onClick: () => setActiveTab('first_draft') }, '首稿直测'),
          e('button', { style: styles.tabBtn(activeTab === 'replay'), onClick: () => setActiveTab('replay') }, '对局回放'),
          e('button', { style: styles.tabBtn(activeTab === 'references'), onClick: () => setActiveTab('references') }, '参考成绩')
        ),

        // TAB 1: PREPARED EVALUATION (Maps 31013 / 31014)
        activeTab === 'prepared'
          ? e(React.Fragment, null,
              // Progress & Budget Card
              e('section', { style: styles.card },
                e('div', { style: styles.between },
                  e('h3', { style: { ...styles.cardTitle, margin: 0 } }, '流程进度与预算'),
                  prep?.latestSourceSha256
                    ? e('span', { style: { ...styles.badge('neutral'), ...styles.mono } },
                        (prep.latestRev ? 'v' + prep.latestRev + ' · ' : '') + '#' + prep.latestSourceSha256.slice(0, 8)
                      )
                    : null
                ),
                e('div', { style: { ...styles.row, marginTop: 8 } },
                  e('span', { style: styles.badge(prep?.id ? 'ok' : 'neutral') }, '1. 准备'),
                  e('span', { style: styles.badge(previewCalls > 0 ? 'info' : 'neutral') }, '2. 预演 ' + previewCalls + '/4'),
                  e('span', { style: styles.badge(trainingCalls > 0 ? 'info' : 'neutral') }, '3. 训练 ' + trainingCalls + '/8'),
                  e('span', { style: styles.badge(preparedResult?.status === 'complete' ? 'ok' : prep?.currentHoldoutOpponent ? 'info' : 'neutral') },
                    '4. 留出 ' + holdoutRows.length + '/3 档' + (prep?.currentHoldoutOpponent ? '（正在测 ' + TIER_LABELS[prep.currentHoldoutOpponent] + '）' : '')
                  )
                ),
                checklist
                  ? e('div', { style: { marginTop: 8 } },
                      e('span', { style: styles.caption }, '当前版本冻结校验（须同一源码全部通过）：'),
                      e('div', { style: { ...styles.row, marginTop: 4 } },
                        ...CHECKLIST_ITEMS.map(([key, label]) =>
                          e('span', { key, style: styles.badge(checklist[key] ? 'ok' : 'neutral') },
                            (checklist[key] ? '✓ ' : '○ ') + label
                          )
                        )
                      )
                    )
                  : null,
                prep?.freezeRejected
                  ? e('div', { style: styles.alert('warn'), role: 'alert' },
                      '冻结被拒（当前版本尚未通过全部校验），缺少：' + (prep.freezeRejected.missing ?? []).join('、')
                    )
                  : null,
                prep?.incidents?.length
                  ? e('div', { style: styles.alert('warn') },
                      e('div', { style: { fontWeight: 600, marginBottom: 2 } }, '服务/限流异常记录（不扣预算，不计为负局）'),
                      ...prep.incidents.slice(-3).map((inc, idx) =>
                        e('div', { key: idx, style: { fontSize: 11 } }, '[' + inc.stage + '] ' + inc.message)
                      )
                    )
                  : null
              ),

              // Held-out Result Card
              e('section', { style: styles.card },
                e('div', { style: styles.between },
                  e('h3', { style: { ...styles.cardTitle, margin: 0 } }, '冻结后 · 留出成绩（地图 31013 / 31014）'),
                  preparedResult
                    ? e('span', { style: styles.badge(stageTone(preparedResult.status)) }, STAGE_LABELS[preparedResult.status] ?? preparedResult.status)
                    : null
                ),
                preparedResult
                  ? e(React.Fragment, null,
                      e('p', { style: styles.muted },
                        '模型：' + (preparedResult.modelId || '未指定') +
                        (preparedResult.sourceSha256 ? ' · 源码 #' + preparedResult.sourceSha256.slice(0, 8) : '') +
                        ' · 预演 ' + (preparedResult.previewCalls ?? previewCalls) + ' 次 · 训练 ' + (preparedResult.trainingCalls ?? trainingCalls) + ' 次'
                      ),
                      preparedResult.reason
                        ? e('div', { style: styles.alert(preparedResult.status === 'script_error' ? 'danger' : 'warn'), role: 'alert' },
                            (preparedResult.blockedAt ? '在「' + (TIER_LABELS[preparedResult.blockedAt] ?? preparedResult.blockedAt) + '」档中断：' : '') + preparedResult.reason
                          )
                        : null,
                      e(TierResultsTable, {
                        rows: preparedResult.rows,
                        expandedTier: expandedPrepTier,
                        onToggleTier: setExpandedPrepTier
                      }),
                      e(SameModelReference, { run: preparedResult, catalog: data?.prepared }),
                      e('div', { style: { ...styles.row, marginTop: 8 } },
                        hasLiveReplay
                          ? e('button', { style: styles.btnPrimary, onClick: () => { setReplaySource('live'); setActiveTab('replay'); } }, '查看本次实时回放')
                          : null,
                        hasDemoReplay
                          ? e('button', { style: styles.btn, onClick: () => { setDemoAutoLoad(true); setReplaySource('demo'); setActiveTab('replay'); } }, '播放内置 6.3 Astra 示例回放')
                          : null
                      )
                    )
                  : e(React.Fragment, null,
                      e('p', { style: styles.muted }, '尚未完成冻结留出评测。可先点击下方按钮播放内置历史示例，或在会话中触发完整评测。'),
                      hasDemoReplay
                        ? e('button', { style: styles.btnPrimary, onClick: () => { setDemoAutoLoad(true); setReplaySource('demo'); setActiveTab('replay'); } }, '加载 6.3 Astra 示例回放')
                        : null
                    )
              ),

              // Single-step Preview Card
              e('section', { style: styles.card },
                e('div', { style: styles.between },
                  e('h3', { style: { ...styles.cardTitle, margin: 0 } }, '单步预演（非对局回放）'),
                  e('span', { style: styles.caption }, '绿：己方 · 橙：对手 · 黄：炮弹')
                ),
                previewList.length
                  ? e('div', { style: { ...styles.row, margin: '8px 0' } },
                      ...previewList.map((z, idx) =>
                        e('button', {
                          key: z.id ?? idx,
                          onClick: () => setSceneIdx(idx),
                          'aria-pressed': sceneIdx === idx,
                          style: sceneIdx === idx ? styles.btnPrimary : styles.btn
                        }, '局面 ' + (idx + 1))
                      )
                    )
                  : null,
                e(PreviewBoard, { scene: previewList[sceneIdx], error: prep?.previewError })
              ),

              // Training History Card
              e('section', { style: styles.card },
                e('h3', { style: styles.cardTitle }, '准备阶段 · 训练记录（每组 8 图 16 局）'),
                trainingList.length
                  ? e(React.Fragment, null,
                      e(RevisionComparison, { training: trainingList }),
                      e('table', { style: styles.table },
                        e('thead', null,
                          e('tr', null,
                            e('th', { style: styles.th }, '#'),
                            e('th', { style: styles.th }, '版本'),
                            e('th', { style: styles.th }, '种子 / 陪练'),
                            e('th', { style: styles.th }, '胜／负／平'),
                            e('th', { style: styles.th }, '状态')
                          )
                        ),
                        e('tbody', null,
                          ...trainingList.map((t, idx) =>
                            e('tr', { key: idx },
                              e('td', { style: styles.td }, t.index ?? (idx + 1)),
                              e('td', { style: { ...styles.td, ...styles.mono } }, t.rev ? 'v' + t.rev : '—'),
                              e('td', { style: styles.td }, t.seed + ' · ' + (TIER_LABELS[t.opponent] ?? t.opponent)),
                              e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(t.counts)),
                              e('td', { style: styles.td },
                                t.status === 'script_error' || t.status === 'invalid' || t.error
                                  ? e('span', { style: styles.badge('danger'), title: t.error || '' }, '脚本错误')
                                  : e('span', { style: styles.badge('ok') }, '通过')
                              )
                            )
                          )
                        )
                      )
                    )
                  : e('p', { style: styles.muted }, '暂无训练记录。现场评测需先配置模型并启动本地游戏服务，再从 tank_agent_prepare 开始。')
              )
            )
          : null,

        // TAB 2: FIRST-DRAFT BENCHMARK (Maps 1729 / 1730 — strictly separated!)
        activeTab === 'first_draft'
          ? e(React.Fragment, null,
              e('section', { style: styles.card },
                e('div', { style: styles.between },
                  e('h3', { style: { ...styles.cardTitle, margin: 0 } }, '首稿直测（地图 1729 / 1730）'),
                  e('span', { style: styles.badge(stageTone(firstDraft?.stage ?? 'idle')) }, STAGE_LABELS[firstDraft?.stage ?? 'idle'] ?? '待开始')
                ),
                e('p', { style: styles.muted }, '零反馈、单次生成脚本直打三档固定陪练共 12 局。与准备后留出评测（地图 31013/31014）独立展示，不可直接相减。'),
                e('div', { style: { ...styles.row, margin: '8px 0' } },
                  e('span', { style: styles.badge(firstDraft?.stage && firstDraft.stage !== 'idle' ? 'ok' : 'neutral') }, '1. 读取规范'),
                  ...['easy', 'normal', 'hard'].map(tier => {
                    const done = firstDraft?.rows?.some(r => r.opponent === tier);
                    const running = firstDraft?.currentOpponent === tier;
                    return e('span', { key: tier, style: styles.badge(done ? 'ok' : running ? 'info' : 'neutral') },
                      TIER_LABELS[tier] + (running ? '（评测中）' : done ? ' ✓' : '')
                    );
                  })
                ),
                firstDraft?.modelId || firstDraft?.sourceSha256
                  ? e('p', { style: styles.muted },
                      '模型：' + (firstDraft.modelId || '未指定') +
                      (firstDraft.sourceSha256 ? ' · 源码 #' + firstDraft.sourceSha256.slice(0, 8) : '')
                    )
                  : null,
                firstDraft?.reason
                  ? e('div', { style: styles.alert(firstDraft.status === 'script_error' ? 'danger' : 'warn'), role: 'alert' },
                      (firstDraft.blockedAt ? '在「' + (TIER_LABELS[firstDraft.blockedAt] ?? firstDraft.blockedAt) + '」档中断：' : '') + firstDraft.reason
                    )
                  : null,
                firstDraft?.rows?.length
                  ? e(TierResultsTable, {
                      rows: firstDraft.rows,
                      expandedTier: expandedFirstTier,
                      onToggleTier: setExpandedFirstTier
                    })
                  : e('p', { style: styles.muted }, '本次会话尚未运行首稿直测。可在上方点击「触发指令」复制首稿直测指令后发送到会话。'),
                firstDraft?.reference?.rows?.length
                  ? e('div', { style: styles.alert('info') },
                      e('div', { style: { fontWeight: 600, marginBottom: 4 } }, '同模型首稿参考（并排展示，未校验推理设置）'),
                      ...firstDraft.reference.rows.map((refRow, idx) =>
                        e('div', { key: idx, style: { fontSize: 12 } },
                          ['easy', 'normal', 'hard'].map(tier => {
                            const pair = refRow.opponents?.[tier];
                            if (!pair) return null;
                            return TIER_LABELS[tier] + '：本次 ' + formatCounts(pair.current) + ' / 参考 ' + formatCounts(pair.historical);
                          }).filter(Boolean).join('　')
                        )
                      )
                    )
                  : null
              )
            )
          : null,

        // TAB 3: REPLAY VIEWER (Live vs Historical Demo strictly distinguished!)
        activeTab === 'replay'
          ? e(React.Fragment, null,
              e('section', { style: styles.card },
                e('div', { style: styles.between },
                  e('h3', { style: { ...styles.cardTitle, margin: 0 } }, '回放来源切换'),
                  e('div', { style: styles.row },
                    e('button', {
                      style: effectiveReplaySource === 'live' ? styles.btnPrimary : styles.btn,
                      onClick: () => setReplaySource('live')
                    }, '本次实测回放' + (liveSlots.length ? ' (' + liveSlots.length + ')' : '')),
                    e('button', {
                      style: effectiveReplaySource === 'demo' ? styles.btnPrimary : styles.btn,
                      onClick: () => setReplaySource('demo')
                    }, '内置历史示例')
                  )
                ),
                e('span', { style: styles.caption }, '本次实时回放与内置历史示例严格分离，不会自动互相替代。')
              ),

              effectiveReplaySource === 'live'
                ? e('section', { style: styles.card },
                    hasLiveReplay
                      ? e(React.Fragment, null,
                          liveSlots.length > 1
                            ? e('div', { style: { ...styles.row, marginBottom: 10 } },
                                ...liveSlots.map((slot, idx) =>
                                  e('button', {
                                    key: slot.mode + '-' + slot.seed + '-' + slot.opponent + '-' + slot.start,
                                    style: idx === selectedSlotIdx ? styles.btnPrimary : styles.btn,
                                    onClick: () => setSelectedSlotIdx(idx)
                                  },
                                    (slot.mode === 'first_draft' ? '首稿 ' : '留出 ') +
                                    slot.seed + ' · ' + (TIER_LABELS[slot.opponent] ?? slot.opponent) +
                                    ' · ' + (slot.start === 1 ? 'A' : 'B') +
                                    ' (' + (OUTCOME_LABELS[slot.outcome] ?? slot.outcome) + ')'
                                  )
                                )
                              )
                            : null,
                          e(ReplayPlayer, {
                            endpoint: liveReplayUrl,
                            badgeText: '实时结果 · 当前实测策略',
                            badgeTone: 'ok',
                            headerNote: '已核对策略 SHA-256、地图种子、出生位与裁判结果一致。',
                            autoLoad: true
                          })
                        )
                      : e('div', null,
                          e('span', { style: styles.badge('neutral') }, '暂无本次实时回放'),
                          e('p', { style: { ...styles.muted, marginTop: 8 } },
                            data?.replayDirConfigured
                              ? '已配置回放目录，但在完成首稿直测或冻结留出评测并由观测版游戏服务写出匹配帧文件后，回放才会出现在这里。'
                              : '当前未配置 DSH_TANK_REPLAY_DIR，或运行的是标准版游戏服务。如需采集本次评测的实际对局回放，请按 README 使用 build-replay.sh 构建观测版服务并设置 DSH_TANK_REPLAY_DIR。'
                          ),
                          hasDemoReplay
                            ? e('button', { style: styles.btn, onClick: () => setReplaySource('demo') }, '切换到「内置历史示例」离线播放')
                            : null
                        )
                  )
                : e('section', { style: styles.card },
                    hasDemoReplay
                      ? e(ReplayPlayer, {
                          endpoint: '/api/tank-plugin/replay?sample=1',
                          badgeText: '内置历史示例 · 离线可播',
                          badgeTone: 'warn',
                          headerNote: '这是 GPT 6.3 Astra 在 2026-12-14 实测冻结策略的历史示例（留出地图 31013 · 简单 · 出生位 A），仅用于演示与离线预览，不是本次模型的结果。',
                          autoLoad: demoAutoLoad
                        })
                      : e('p', { style: styles.muted }, '未找到随包示例回放文件。')
                  )
            )
          : null,

        // TAB 4: REFERENCE CATALOGS (First-draft vs Prepared strictly separated)
        activeTab === 'references'
          ? e(React.Fragment, null,
              e('div', { style: styles.alert('info') },
                '首稿直测（地图 1729/1730）与准备后留出（地图 31013/31014）测试条件不同，分开列示且不可直接相减。单样本参考仅辅助判断异常，不能作为模型降智或通用排名结论。'
              ),

              e('section', { style: styles.card },
                e('h3', { style: styles.cardTitle }, '准备后留出参考（地图 31013 / 31014 · boji-agent-preparation-v1）'),
                e('table', { style: styles.table },
                  e('thead', null,
                    e('tr', null,
                      e('th', { style: styles.th }, '模型'),
                      e('th', { style: styles.th }, '简单'),
                      e('th', { style: styles.th }, '普通'),
                      e('th', { style: styles.th }, '困难'),
                      e('th', { style: styles.th }, '合计 / 备注')
                    )
                  ),
                  e('tbody', null,
                    ...(data?.prepared ?? []).map(ref => {
                      const sum = sumArrayCounts(ref.counts);
                      return e('tr', { key: ref.modelId },
                        e('td', { style: { ...styles.td, fontWeight: 500 } }, ref.modelId, e('span', { style: styles.caption }, (ref.samples ?? 1) + ' 样本 · ' + formatDate(ref.measuredOn))),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.easy)),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.normal)),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.hard)),
                        e('td', { style: styles.td }, sum[0] + '胜 ' + sum[1] + '负 ' + sum[2] + '平')
                      );
                    }),
                    ...(data?.unscoredPrepared ?? []).map(item =>
                      e('tr', { key: item.modelId },
                        e('td', { style: { ...styles.td, fontWeight: 500 } }, item.modelId, e('span', { style: styles.caption }, item.measuredOn)),
                        e('td', { colSpan: 3, style: styles.td }, e('span', { style: styles.badge('warn') }, '暂无有效分数')),
                        e('td', { style: { ...styles.td, fontSize: 11, color: 'var(--dsw-alias-label-secondary, #9db2ce)' } }, item.note)
                      )
                    )
                  )
                )
              ),

              e('section', { style: styles.card },
                e('h3', { style: styles.cardTitle }, '首稿直测参考（地图 1729 / 1730 · boji-cel-v1）'),
                e('table', { style: styles.table },
                  e('thead', null,
                    e('tr', null,
                      e('th', { style: styles.th }, '模型'),
                      e('th', { style: styles.th }, '简单'),
                      e('th', { style: styles.th }, '普通'),
                      e('th', { style: styles.th }, '困难'),
                      e('th', { style: styles.th }, '合计 / 备注')
                    )
                  ),
                  e('tbody', null,
                    ...(data?.references ?? []).map(ref => {
                      const sum = sumArrayCounts(ref.counts);
                      return e('tr', { key: ref.modelId },
                        e('td', { style: { ...styles.td, fontWeight: 500 } }, ref.modelId, e('span', { style: styles.caption }, (ref.attempts ?? 1) + ' 样本 · ' + formatDate(ref.measuredOn))),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.easy)),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.normal)),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.hard)),
                        e('td', { style: styles.td },
                          sum[0] + '胜 ' + sum[1] + '负 ' + sum[2] + '平',
                          ref.sessionFinal === 'error' ? e('span', { style: styles.caption }, '对局完成，赛后总结遇到过载') : null
                        )
                      );
                    })
                  )
                )
              )
            )
          : null
      );
    }

    return {
      inject: ['slots', 'sidebarRightTabs'],
      apply(ctx) {
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: KIND,
          kind: KIND,
          title: () => '模型能力评测',
          guide: [{
            id: KIND,
            order: 60,
            title: () => '模型能力评测',
            description: () => '查看模型的首稿直测、准备预演、训练迭代、留出成绩、参考基线与实测回放'
          }]
        }), 'tank.tab');
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () =>
          ctx.slots.register({ name: 'sidebar.right.pane.tab', key: KIND }, Panel)
        ), 'tank.body');
      }
    };
  }
});
