window.__ModuleLoader__.load({
  id: 'dsh-tank',
  factory: require => {
    const React = require('react');
    const e = React.createElement;
    const KIND = 'dsh-tank';

    // Exact BOJI paper-and-ink palette from BojiAI/tank (theme.css, boji.css, theme.js)
    const BOJI = {
      paper: '#f6f5ef',
      surface: '#fffefa',
      sunken: '#efeee7',
      headerBg: '#252821',
      headerText: '#f9f8ee',
      headerCopy: '#d9dccc',
      slash: '#ff7750',
      ink: '#20221e',
      copy: '#5d6057',
      muted: '#606659',
      rule: '#ccccc2',
      ruleStrong: '#979b8e',
      tableHead: '#e8e9de',
      tableLeader: '#eceee2',
      accent: '#e9512c',
      primaryFill: '#ba391e',
      primaryEdge: '#752a1a',
      secondaryFill: '#fffdf4',
      secondaryEdge: '#292d25',
      arenaSurround: '#e4e3dc',
      floor: '#f3f2eb',
      tileA: '#f3f2eb',
      tileB: '#efeee7',
      dots: '#1c241f2a',
      cross: '#20271d14',
      wallShadow: '#b9b9af',
      wall: '#30332e',
      wallEdge: '#4c5047',
      rim: '#383c34',
      outline: '#23251f',
      pilotColor: '#1475c9',      // 海蓝 (colors[0] in theme.js)
      opponentColor: '#d64135',   // 朱红 (colors[1] in theme.js)
      okInk: '#1d6647',
      okBg: '#e1f2e8',
      okBorder: '#84b99d',
      warnInk: '#7d5207',
      warnBg: '#f3e9ce',
      warnBorder: '#c9a65a',
      dangerInk: '#9c261f',
      dangerBg: '#f9e2d5',
      dangerBorder: '#d67e66',
      infoInk: '#1b5075',
      infoBg: '#e3eef7',
      infoBorder: '#8ab1ce'
    };

    const TIER_LABELS = { dumb: '轻松', easy: '简单', normal: '普通', hard: '凶猛' };
    const OUTCOME_LABELS = { win: '胜', loss: '负', draw: '平', error: '错误' };
    const REASON_LABELS = { elimination: '击毁', timeout: '超时平局', mutual_elimination: '同时出局', script_error: '脚本出错' };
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
      ['1729:hard', '1729 · 凶猛'],
      ['8191:normal', '8191 · 普通'],
      ['8191:hard', '8191 · 凶猛']
    ];

    const FULL_EVAL_PROMPT = '先调用 tank_agent_prepare 读取上游固定准备指令与 CEL 指南。在预算内独立编写策略：用 tank_agent_preview（最多4次）检查单步控制与开销；若本机裁判可用，用 tank_agent_local_referee（最多计划256回合）让新版与旧版同图互打，参考胜负、自毁和运行错误筛选改动；用 tank_agent_train（最多8次，仅1729/8191×normal/hard，不要调用 tank_trial）验证对内置陪练表现。用同一份最终源码完成有效预演和四组训练后调用 tank_agent_freeze。仅在能确认准确模型 ID 时填写 modelId，不确定则留空，不必执行终端命令查配置。逐档报告胜负平、自毁、错误与本地互打对比，并说明一次具体修改依据。';
    const FIRST_DRAFT_PROMPT = '请调用 tank_benchmark_spec，按固定题目和随包 CEL 指南独立生成一份完整源码，不试跑、不修改。调用 tank_benchmark 一次。仅在知道确切模型 ID 时填写 modelId，不确定则留空，不必执行终端命令查配置。按难度报告胜负平、错误和已有的同条件参考。';

    const styles = {
      root: {
        height: '100%',
        overflowY: 'auto',
        padding: '12px 12px 24px',
        boxSizing: 'border-box',
        background: BOJI.paper,
        color: BOJI.ink,
        font: '13px/1.55 Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
        fontVariantNumeric: 'tabular-nums'
      },
      boardHeading: {
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 6,
        padding: '13px 14px 12px',
        marginBottom: 10,
        background: 'repeating-linear-gradient(125deg, transparent 0 14px, rgba(245,237,210,0.035) 14px 15px), ' + BOJI.headerBg,
        color: BOJI.headerText,
        border: '1px solid #35392f'
      },
      titleGroup: { display: 'flex', alignItems: 'center', gap: 9 },
      slashBar: { width: 5, height: 20, background: BOJI.slash, transform: 'skew(-11deg)', flexShrink: 0 },
      title: { margin: 0, fontSize: 17, fontWeight: 850, letterSpacing: '-0.01em', color: BOJI.headerText, lineHeight: 1.2 },
      subtitle: { margin: '6px 0 0', fontSize: 12, color: BOJI.headerCopy, lineHeight: 1.5 },
      row: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
      between: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
      card: {
        border: '1px solid ' + BOJI.rule,
        borderRadius: 6,
        padding: 12,
        marginBottom: 10,
        background: BOJI.surface
      },
      sectionHeading: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        flexWrap: 'wrap',
        paddingBottom: 7,
        marginBottom: 8,
        borderBottom: '2px solid ' + BOJI.ink
      },
      cardTitle: { margin: 0, fontSize: 13.5, fontWeight: 800, color: BOJI.ink },
      muted: { fontSize: 12, color: BOJI.copy, margin: '4px 0' },
      caption: { fontSize: 11, color: BOJI.muted, margin: '3px 0', display: 'block' },
      btn: {
        padding: '4px 10px',
        border: '1px solid ' + BOJI.secondaryEdge,
        borderRadius: 5,
        background: BOJI.secondaryFill,
        color: BOJI.ink,
        fontSize: 12,
        fontWeight: 650,
        cursor: 'pointer',
        lineHeight: 1.35,
        boxShadow: '0 2px ' + BOJI.secondaryEdge
      },
      btnPrimary: {
        padding: '4px 11px',
        border: '1px solid ' + BOJI.primaryEdge,
        borderRadius: 5,
        background: BOJI.primaryFill,
        color: '#ffffff',
        fontSize: 12,
        fontWeight: 700,
        cursor: 'pointer',
        lineHeight: 1.35,
        boxShadow: '0 2px ' + BOJI.primaryEdge
      },
      btnFlat: {
        padding: '3px 8px',
        border: '1px solid ' + BOJI.ruleStrong,
        borderRadius: 4,
        background: BOJI.secondaryFill,
        color: BOJI.ink,
        fontSize: 11,
        fontWeight: 650,
        cursor: 'pointer',
        lineHeight: 1.3
      },
      btnDark: {
        padding: '4px 9px',
        border: '1px solid #595e50',
        borderRadius: 5,
        background: '#31352c',
        color: BOJI.headerText,
        fontSize: 11.5,
        fontWeight: 600,
        cursor: 'pointer',
        lineHeight: 1.3
      },
      tabBar: {
        display: 'grid',
        gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
        gap: 2,
        borderBottom: '2px solid ' + BOJI.ink,
        marginBottom: 11,
        background: BOJI.paper
      },
      tabBtn: active => ({
        padding: '7px 2px 6px',
        border: 'none',
        borderBottom: '3px solid ' + (active ? BOJI.accent : 'transparent'),
        marginBottom: -2,
        cursor: 'pointer',
        fontSize: 12,
        fontWeight: active ? 800 : 600,
        background: active ? BOJI.surface : 'transparent',
        color: active ? BOJI.ink : BOJI.copy,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis'
      }),
      badge: (tone, onDark = false) => {
        if (onDark) {
          const darkPalette = {
            neutral: ['#363a30', '#e5e7db', '#575c4e'],
            info: ['#1e3b4e', '#cfe8fb', '#3d7296'],
            ok: ['#1f4332', '#c8f1dc', '#3c8563'],
            warn: ['#4c3a16', '#f8e0a6', '#9b7627'],
            danger: ['#53221d', '#ffd4cc', '#b4483a']
          }[tone] ?? ['#363a30', '#e5e7db', '#575c4e'];
          return {
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '2px 7px',
            borderRadius: 4,
            fontSize: 11,
            fontWeight: 650,
            background: darkPalette[0],
            color: darkPalette[1],
            border: '1px solid ' + darkPalette[2]
          };
        }
        const palette = {
          neutral: [BOJI.sunken, BOJI.ink, BOJI.rule],
          info: [BOJI.infoBg, BOJI.infoInk, BOJI.infoBorder],
          ok: [BOJI.okBg, BOJI.okInk, BOJI.okBorder],
          warn: [BOJI.warnBg, BOJI.warnInk, BOJI.warnBorder],
          danger: [BOJI.dangerBg, BOJI.dangerInk, BOJI.dangerBorder]
        }[tone] ?? [BOJI.sunken, BOJI.ink, BOJI.rule];
        return {
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          padding: '2px 7px',
          borderRadius: 4,
          fontSize: 11,
          fontWeight: 650,
          background: palette[0],
          color: palette[1],
          border: '1px solid ' + palette[2]
        };
      },
      alert: tone => {
        const palette = {
          warn: [BOJI.warnBg, BOJI.warnBorder, '#a06a0b', BOJI.ink],
          danger: [BOJI.dangerBg, BOJI.dangerBorder, BOJI.accent, BOJI.dangerInk],
          info: [BOJI.infoBg, BOJI.infoBorder, BOJI.pilotColor, BOJI.ink]
        }[tone] ?? [BOJI.infoBg, BOJI.infoBorder, BOJI.pilotColor, BOJI.ink];
        return {
          padding: '8px 10px',
          borderRadius: 5,
          border: '1px solid ' + palette[1],
          borderLeft: '3.5px solid ' + palette[2],
          background: palette[0],
          color: palette[3],
          fontSize: 12,
          margin: '8px 0',
          lineHeight: 1.5
        };
      },
      table: {
        width: '100%',
        borderCollapse: 'collapse',
        fontSize: 12,
        marginTop: 6,
        color: BOJI.ink
      },
      th: {
        textAlign: 'left',
        padding: '6px 5px',
        fontWeight: 750,
        fontSize: 11,
        color: BOJI.ink,
        background: BOJI.tableHead,
        borderTop: '2px solid ' + BOJI.ink,
        borderBottom: '1px solid #a4a795',
        whiteSpace: 'nowrap'
      },
      td: {
        padding: '6px 5px',
        borderBottom: '1px solid ' + BOJI.rule,
        verticalAlign: 'middle'
      },
      mono: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: 11,
        whiteSpace: 'nowrap'
      },
      arenaFrame: {
        padding: 6,
        borderRadius: 6,
        background: BOJI.arenaSurround,
        border: '1px solid ' + BOJI.ruleStrong
      },
      swatch: color => ({
        display: 'inline-block',
        width: 9,
        height: 9,
        borderRadius: 2,
        background: color,
        border: '1px solid ' + BOJI.outline,
        flexShrink: 0
      }),
      input: {
        padding: '5px 8px',
        border: '1px solid ' + BOJI.ruleStrong,
        borderRadius: 4,
        background: '#fffdf6',
        color: BOJI.ink,
        fontSize: 12,
        fontFamily: 'inherit'
      },
      textarea: {
        width: '100%',
        minHeight: 130,
        boxSizing: 'border-box',
        padding: '8px 9px',
        border: '1px solid ' + BOJI.ruleStrong,
        borderRadius: 5,
        background: '#fffdf6',
        color: BOJI.ink,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: 11.5,
        lineHeight: 1.45,
        resize: 'vertical'
      },
      codePre: {
        margin: '6px 0 0',
        padding: '8px 9px',
        borderRadius: 5,
        background: BOJI.sunken,
        border: '1px solid ' + BOJI.rule,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: 11,
        lineHeight: 1.45,
        overflowX: 'auto',
        whiteSpace: 'pre'
      }
    };

    function formatCounts(value) {
      if (!value) return '—';
      if (Array.isArray(value)) return value.join('／');
      const base = [value.win ?? 0, value.loss ?? 0, value.draw ?? 0].join('／');
      return value.error ? base + ' · 错 ' + value.error : base;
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
      return ['easy', 'normal', 'hard'].reduce((acc, tier) => {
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

    function formatVec(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return '—';
      if (Math.hypot(x, y) < 0.05) return '中立';
      return '(' + x.toFixed(2) + ', ' + y.toFixed(2) + ')';
    }

    function stageTone(stage) {
      if (stage === 'complete') return 'ok';
      if (stage === 'script_error' || stage === 'invalid' || stage === 'error') return 'danger';
      if (stage === 'incomplete' || stage === 'cancelled') return 'warn';
      if (stage && stage !== 'idle') return 'info';
      return 'neutral';
    }

    // Exact BOJI tank rendering ported from BojiAI/tank game.js
    function BojiTank({ pose, color, label, alive = true, keyPrefix, trackPhase = 0, showDeathRing = false }) {
      if (!pose || !Number.isFinite(pose.x) || !Number.isFinite(pose.y)) return null;
      const deg = Number(pose.angle ?? 0) * 180 / Math.PI;
      if (!alive) {
        return e('g', { key: keyPrefix },
          showDeathRing
            ? e('circle', {
                cx: pose.x,
                cy: pose.y,
                r: 25,
                fill: 'rgba(233, 81, 44, 0.16)',
                stroke: BOJI.accent,
                strokeWidth: 2,
                strokeDasharray: '4 3'
              })
            : null,
          e('g', { transform: 'translate(' + pose.x + ' ' + pose.y + ') rotate(' + deg + ')', opacity: 0.68 },
            e('rect', { x: -18, y: -16, width: 36, height: 32, rx: 5, fill: '#091116' }),
            e('path', { d: 'M -8 -8 L 8 8 M 8 -8 L -8 8', stroke: '#7a8a90', strokeWidth: 2.2, strokeLinecap: 'round' })
          )
        );
      }

      const treadOffset = Math.floor(trackPhase) % 4;
      const treadMarks = [];
      for (const side of [-1, 1]) {
        const y1 = side < 0 ? -16 : 10;
        const y2 = side < 0 ? -10 : 16;
        for (let n = 0; n < 7; n++) {
          const tx = -16 + n * 5 + treadOffset;
          treadMarks.push(e('line', {
            key: 'tr-' + side + '-' + n,
            x1: tx, y1, x2: tx, y2,
            stroke: '#849392',
            strokeOpacity: 0.65,
            strokeWidth: 1
          }));
        }
      }

      return e('g', { key: keyPrefix },
        e('g', { transform: 'translate(' + pose.x + ' ' + pose.y + ') rotate(' + deg + ')' },
          e('rect', { x: -20, y: -11, width: 40, height: 31, rx: 6, fill: '#02080b', fillOpacity: 0.32 }),
          e('rect', { x: -19, y: -17, width: 37, height: 9, rx: 3, fill: '#0b1116' }),
          e('rect', { x: -19, y: 9, width: 37, height: 9, rx: 3, fill: '#0b1116' }),
          ...treadMarks,
          e('rect', { x: -17, y: -12, width: 34, height: 24, rx: 3, fill: color, stroke: BOJI.outline, strokeWidth: 1.7 }),
          e('rect', { x: -15, y: -10, width: 7, height: 20, rx: 2, fill: '#000000', fillOpacity: 0.19 }),
          e('line', { x1: -12, y1: -10, x2: 12, y2: -10, stroke: '#ffffff', strokeOpacity: 0.35, strokeWidth: 1 }),
          e('rect', { x: -12, y: -6, width: 3, height: 12, fill: '#0c1518', fillOpacity: 0.4 }),
          e('rect', { x: 4, y: -4.5, width: 26, height: 9, rx: 2, fill: '#0a121a' }),
          e('rect', { x: 5, y: -3, width: 23, height: 6, fill: color }),
          e('rect', { x: 26, y: -3.5, width: 3, height: 7, fill: '#e4f0d9', fillOpacity: 0.55 }),
          e('circle', { cx: 0, cy: 2, r: 9.5, fill: '#000000', fillOpacity: 0.26 }),
          e('circle', { cx: 0, cy: 0, r: 9, fill: color, stroke: BOJI.outline, strokeWidth: 2 }),
          e('circle', { cx: -1, cy: 0, r: 3.2, fill: '#172124' })
        ),
        label
          ? e('text', {
              x: pose.x,
              y: pose.y - 24,
              textAnchor: 'middle',
              fontSize: 12,
              fontWeight: 700,
              fill: '#182229',
              stroke: '#fffef7',
              strokeWidth: 3.2,
              paintOrder: 'stroke',
              style: { pointerEvents: 'none', userSelect: 'none' }
            }, label)
          : null
      );
    }

    function BojiFloor({ cols, rows, cellW, cellH, keyPrefix }) {
      const tiles = [];
      const dot1 = Math.round(cellW * (19 / 84));
      const dot2 = Math.round(cellW * (65 / 84));
      const dotY1 = Math.round(cellH * (19 / 84));
      const dotY2 = Math.round(cellH * (65 / 84));
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const X = x * cellW;
          const Y = y * cellH;
          tiles.push(e('rect', {
            key: keyPrefix + '-t-' + x + '-' + y,
            x: X, y: Y, width: cellW, height: cellH,
            fill: (x + y) % 2 ? BOJI.tileA : BOJI.tileB
          }));
          for (const dx of [dot1, dot2]) {
            for (const dy of [dotY1, dotY2]) {
              tiles.push(e('rect', {
                key: keyPrefix + '-d-' + x + '-' + y + '-' + dx + '-' + dy,
                x: X + dx, y: Y + dy, width: 1.6, height: 1.6, fill: BOJI.dots
              }));
            }
          }
          tiles.push(e('rect', {
            key: keyPrefix + '-cx-' + x + '-' + y,
            x: X + cellW / 2 - 2, y: Y + cellH / 2 - 0.5, width: 4, height: 1, fill: BOJI.cross
          }));
          tiles.push(e('rect', {
            key: keyPrefix + '-cy-' + x + '-' + y,
            x: X + cellW / 2 - 0.5, y: Y + cellH / 2 - 2, width: 1, height: 4, fill: BOJI.cross
          }));
        }
      }
      return e('g', null, ...tiles);
    }

    function BojiWalls({ walls }) {
      const shadows = [];
      const bodies = [];
      const edges = [];
      for (let i = 0; i < (walls ?? []).length; i++) {
        const w = walls[i];
        const isH = w.axis ? w.axis === 'h' : w.w >= w.h;
        shadows.push(e('rect', { key: 'ws-' + i, x: w.x + 1, y: w.y + 2, width: w.w, height: w.h, fill: BOJI.wallShadow }));
        bodies.push(e('rect', { key: 'wb-' + i, x: w.x, y: w.y, width: w.w, height: w.h, rx: 2, fill: BOJI.wall }));
        edges.push(isH
          ? e('rect', { key: 'we-' + i, x: w.x + 1, y: w.y + 0.8, width: Math.max(0, w.w - 2), height: 1.2, fill: BOJI.wallEdge })
          : e('rect', { key: 'we-' + i, x: w.x + 0.8, y: w.y + 1, width: 1.2, height: Math.max(0, w.h - 2), fill: BOJI.wallEdge }));
      }
      return e('g', null, ...shadows, ...bodies, ...edges);
    }

    function BojiBullets({ bullets, prevBullets }) {
      const list = (bullets ?? []).filter(b => Number.isFinite(b.x) && Number.isFinite(b.y));
      const prev = (prevBullets ?? []).filter(b => Number.isFinite(b.x) && Number.isFinite(b.y));
      return e('g', null,
        ...list.map((b, idx) => {
          let trailFrom = null;
          let bestDistSq = 95 * 95;
          for (let j = 0; j < prev.length; j++) {
            const dx = b.x - prev[j].x;
            const dy = b.y - prev[j].y;
            const d2 = dx * dx + dy * dy;
            if (d2 > 4 && d2 < bestDistSq) {
              bestDistSq = d2;
              trailFrom = prev[j];
            }
          }
          return e('g', { key: 'bl-' + idx },
            trailFrom
              ? e('line', {
                  x1: trailFrom.x, y1: trailFrom.y, x2: b.x, y2: b.y,
                  stroke: BOJI.accent, strokeOpacity: 0.34, strokeWidth: 3.2, strokeLinecap: 'round'
                })
              : null,
            e('circle', { cx: b.x, cy: b.y, r: 4.2, fill: '#252822' }),
            e('circle', { cx: b.x - 0.6, cy: b.y - 0.6, r: 2.1, fill: '#6c7063' })
          );
        })
      );
    }

    function PreviewVectors({ self, controls }) {
      if (!self || !controls) return null;
      const sx = Number(controls.stickX ?? 0);
      const sy = Number(controls.stickY ?? 0);
      const ax = Number(controls.aimX ?? 0);
      const ay = Number(controls.aimY ?? 0);
      const stickLen = Math.hypot(sx, sy);
      const aimLen = Math.hypot(ax, ay);
      return e('g', null,
        stickLen >= 0.1
          ? e('line', {
              x1: self.x, y1: self.y,
              x2: self.x + (sx / stickLen) * Math.min(46, 24 + stickLen * 22),
              y2: self.y + (sy / stickLen) * Math.min(46, 24 + stickLen * 22),
              stroke: BOJI.pilotColor, strokeWidth: 2.6, strokeDasharray: '5 3', strokeLinecap: 'round'
            })
          : null,
        aimLen >= 0.1
          ? e('line', {
              x1: self.x, y1: self.y,
              x2: self.x + (ax / aimLen) * 52,
              y2: self.y + (ay / aimLen) * 52,
              stroke: BOJI.accent, strokeWidth: 2, strokeLinecap: 'round', opacity: 0.85
            })
          : null
      );
    }

    function PreviewBoard({ scene, error, meta }) {
      if (error) {
        return e('div', { style: styles.alert('danger'), role: 'alert' }, '预演失败：', error);
      }
      if (!scene) {
        return e('p', { style: styles.muted }, '调用 tank_agent_preview 或在「训练场演示」点击预演后，可在此查看三个固定局面的单步控制、开销与向量反馈。');
      }
      const cell = scene.self && Number(scene.self.y) / (scene.id === 'returning_shot' ? 2.5 : 1.5);
      if (!Number.isFinite(cell) || cell <= 0) {
        return e('p', { style: styles.muted }, '该局面未返回可绘制坐标。');
      }
      const W = 5 * cell;
      const H = 3 * cell;
      const wallThick = Math.max(6, Math.round(cell * (8 / 84)));
      const half = wallThick / 2;
      const previewWalls = [
        { x: -half, y: -half, w: W + wallThick, h: wallThick, axis: 'h' },
        { x: -half, y: H - half, w: W + wallThick, h: wallThick, axis: 'h' },
        { x: -half, y: -half, w: wallThick, h: H + wallThick, axis: 'v' },
        { x: W - half, y: -half, w: wallThick, h: H + wallThick, axis: 'v' },
        { x: 2 * cell - half, y: cell - half, w: wallThick, h: cell + wallThick, axis: 'v' },
        { x: 2 * cell - half, y: 2 * cell - half, w: 3 * cell + wallThick, h: wallThick, axis: 'h' }
      ];
      const costLimit = meta?.celCostLimit ?? 8000;
      const queryLimit = meta?.queryUnitLimit ?? 192;
      return e(React.Fragment, null,
        e('div', { style: styles.arenaFrame },
          e('svg', {
            role: 'img',
            'aria-label': scene.summary || '单步预演局面',
            viewBox: '-6 -6 ' + (W + 12) + ' ' + (H + 12),
            style: { width: '100%', background: BOJI.floor, borderRadius: 4, display: 'block' }
          },
            BojiFloor({ cols: 5, rows: 3, cellW: cell, cellH: cell, keyPrefix: 'pv' }),
            BojiWalls({ walls: previewWalls }),
            e('rect', { x: 1, y: 1, width: W - 2, height: H - 2, fill: 'none', stroke: BOJI.rim, strokeWidth: 2 }),
            PreviewVectors({ self: scene.self, controls: scene.controls }),
            BojiTank({ pose: scene.self, color: BOJI.pilotColor, label: '己方', alive: true, keyPrefix: 'self' }),
            ...(scene.opponents ?? []).map((opp, idx) =>
              BojiTank({ pose: opp, color: BOJI.opponentColor, label: '对手', alive: true, keyPrefix: 'opp-' + idx })),
            BojiBullets({ bullets: scene.bullets, prevBullets: [] })
          )
        ),
        e('p', { style: { ...styles.muted, marginTop: 8 } }, scene.summary || scene.id),
        // Upstream execution budget diagnostics (celCost / 8000, queryUnits / 192)
        e('div', { style: { ...styles.row, margin: '4px 0 6px' } },
          scene.celCost !== undefined
            ? e('span', { style: styles.badge(scene.celCost > costLimit * 0.85 ? 'warn' : 'info') }, 'CEL 开销 ' + scene.celCost + '/' + costLimit)
            : null,
          scene.queryUnits !== undefined
            ? e('span', { style: styles.badge(scene.queryUnits > queryLimit * 0.85 ? 'warn' : 'info') }, '查询点 ' + scene.queryUnits + '/' + queryLimit)
            : null,
          scene.controls
            ? e('span', { style: styles.badge('neutral') }, 'stick ' + formatVec(scene.controls.stickX, scene.controls.stickY))
            : null,
          scene.controls
            ? e('span', { style: styles.badge('neutral') }, 'aim ' + formatVec(scene.controls.aimX, scene.controls.aimY))
            : null,
          scene.controls?.aimOnly ? e('span', { style: styles.badge('warn') }, 'aimOnly') : null
        ),
        scene.error
          ? e('div', { style: styles.alert('danger'), role: 'alert' }, '脚本错误：', scene.error)
          : e('div', { style: { ...styles.row, marginTop: 2 } },
              e('span', { style: styles.caption }, '按键：'),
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
        e('div', { style: { fontWeight: 700, marginBottom: 4 } }, '同模型同条件留出参考对照（' + ref.modelId + '）'),
        ...lines,
        e('small', { style: { display: 'block', marginTop: 4, color: BOJI.copy } }, '仅在模型 ID、协议与留出地图一致且完成时展示；单样本存在抽样波动，不能直接判定模型降智。')
      );
    }

    // Exact 7-column BOJI round table from BojiAI/tank /training page
    function BojiRoundTable({ rounds, onWatchRound }) {
      if (!rounds || !rounds.length) return null;
      return e('table', { style: styles.table },
        e('thead', null,
          e('tr', null,
            e('th', { style: styles.th }, '地图'),
            e('th', { style: styles.th }, '出生点'),
            e('th', { style: styles.th }, '结果'),
            e('th', { style: styles.th }, '用时'),
            e('th', { style: styles.th }, '击杀'),
            e('th', { style: styles.th }, '阵亡'),
            e('th', { style: styles.th }, '自毁'),
            onWatchRound ? e('th', { style: styles.th }, '回放') : null
          )
        ),
        e('tbody', null,
          ...rounds.map((rd, idx) => {
            const label = rd.reason === 'timeout' ? '超时平局'
              : rd.reason === 'mutual_elimination' ? '同时出局'
              : (OUTCOME_LABELS[rd.result] ?? rd.result);
            return e('tr', { key: idx },
              e('td', { style: { ...styles.td, ...styles.mono } }, rd.seed),
              e('td', { style: styles.td }, rd.start === 1 ? 'A' : 'B'),
              e('td', { style: styles.td },
                e('span', { style: styles.badge(rd.result === 'win' ? 'ok' : rd.result === 'error' ? 'danger' : rd.result === 'draw' ? 'warn' : 'neutral') }, label)
              ),
              e('td', { style: { ...styles.td, ...styles.mono } }, (rd.seconds ?? 0) + 's'),
              e('td', { style: { ...styles.td, ...styles.mono } }, rd.eliminations ?? 0),
              e('td', { style: { ...styles.td, ...styles.mono } }, rd.deaths ?? 0),
              e('td', { style: { ...styles.td, ...styles.mono } },
                (rd.selfDestructs ?? 0) > 0
                  ? e('span', { style: styles.badge('danger') }, rd.selfDestructs)
                  : 0
              ),
              onWatchRound
                ? e('td', { style: styles.td },
                    e('button', { style: styles.btnFlat, onClick: () => onWatchRound(rd) }, '回放')
                  )
                : null
            );
          })
        )
      );
    }

    function TierResultsTable({ rows, expandedTier, onToggleTier }) {
      if (!rows || !rows.length) return null;
      const total = sumCounts(rows);
      const totalSelfDestructs = rows.reduce((sum, row) => {
        const sd = row.totals?.selfDestructs ?? (row.rounds ?? []).reduce((a, r) => a + (r.selfDestructs ?? 0), 0);
        return sum + sd;
      }, 0);
      return e('table', { style: styles.table },
        e('thead', null,
          e('tr', null,
            e('th', { style: styles.th }, '陪练'),
            e('th', { style: styles.th }, '胜／负／平'),
            e('th', { style: styles.th }, '自毁/错'),
            e('th', { style: styles.th }, '详情')
          )
        ),
        e('tbody', null,
          ...rows.flatMap(row => {
            const isOpen = expandedTier === row.opponent;
            const c = row.counts ?? {};
            const sd = row.totals?.selfDestructs ?? (row.rounds ?? []).reduce((a, r) => a + (r.selfDestructs ?? 0), 0);
            const mainRow = e('tr', { key: row.opponent },
              e('td', { style: { ...styles.td, fontWeight: 650 } }, TIER_LABELS[row.opponent] ?? row.opponent),
              e('td', { style: { ...styles.td, ...styles.mono, fontWeight: 700 } }, [c.win ?? 0, c.loss ?? 0, c.draw ?? 0].join('／')),
              e('td', { style: styles.td },
                c.error
                  ? e('span', { style: styles.badge('danger') }, '错 ' + c.error)
                  : sd > 0
                    ? e('span', { style: styles.badge('warn') }, '自毁 ' + sd)
                    : e('span', { style: styles.badge('ok') }, '0')
              ),
              e('td', { style: styles.td },
                row.rounds?.length
                  ? e('button', {
                      style: styles.btnFlat,
                      onClick: () => onToggleTier(isOpen ? '' : row.opponent)
                    }, isOpen ? '收起' : '逐局 (' + row.rounds.length + ')')
                  : '—'
              )
            );
            if (!isOpen || !row.rounds?.length) return [mainRow];
            const failures = row.rounds.flatMap(rd => (rd.failures ?? []).map(f => ({ seed: rd.seed, start: rd.start, ...f })));
            const detailRow = e('tr', { key: row.opponent + '-detail' },
              e('td', { colSpan: 4, style: { ...styles.td, background: BOJI.sunken, padding: '6px 6px' } },
                e(BojiRoundTable, { rounds: row.rounds }),
                failures.length
                  ? e('div', { style: { ...styles.alert('danger'), marginTop: 6, marginBottom: 0 } },
                      ...failures.map((f, i) =>
                        e('div', { key: i, style: { fontSize: 11 } },
                          '地图 ' + f.seed + ' 出生点 ' + (f.start === 1 ? 'A' : 'B') + (f.tick !== null ? ' 第 ' + f.tick + ' 步' : '') + ' · ' + f.message
                        )
                      )
                    )
                  : null
              )
            );
            return [mainRow, detailRow];
          }),
          e('tr', { key: 'total', style: { background: BOJI.tableLeader, fontWeight: 750 } },
            e('td', { style: styles.td }, '合计'),
            e('td', { style: { ...styles.td, ...styles.mono } }, total.win + ' 胜 ' + total.loss + ' 负 ' + total.draw + ' 平'),
            e('td', { style: styles.td },
              total.error && totalSelfDestructs
                ? '错 ' + total.error + ' / 自毁 ' + totalSelfDestructs
                : total.error
                  ? '错 ' + total.error
                  : totalSelfDestructs
                    ? '自毁 ' + totalSelfDestructs
                    : '0'
            ),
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
        e('div', { style: { fontWeight: 700, marginBottom: 4 } }, '同条件修订前后对比'),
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
      const prevFrame = frameIdx > 0 ? frames[frameIdx - 1] : null;
      const world = replay?.world ?? null;
      const seconds = currentFrame ? (currentFrame.tick / 60).toFixed(1) : '0.0';
      const cols = world?.cols || 9;
      const rows = world?.rows || 8;
      const cellW = world ? world.width / cols : 84;
      const cellH = world ? world.height / rows : 84;

      return e('div', null,
        e('div', { style: { ...styles.between, marginBottom: 8 } },
          e('span', { style: styles.badge(badgeTone) }, badgeText),
          replay
            ? e('span', { style: { ...styles.mono, fontWeight: 700 } },
                '地图 ' + replay.seed + ' · ' + (TIER_LABELS[replay.opponent] ?? replay.opponent) +
                ' · 出生位 ' + (replay.start === 1 ? 'A' : 'B') + ' · ' + (OUTCOME_LABELS[replay.outcome] ?? replay.outcome)
              )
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
                  e('span', { style: styles.badge(currentFrame?.tanks?.[0]?.alive ? 'info' : 'danger') },
                    e('span', { style: styles.swatch(BOJI.pilotColor) }),
                    '己方：' + (currentFrame?.tanks?.[0]?.alive ? '存活' : '已摧毁')
                  ),
                  e('span', { style: styles.badge(currentFrame?.tanks?.[1]?.alive ? 'warn' : 'neutral') },
                    e('span', { style: styles.swatch(BOJI.opponentColor) }),
                    '陪练：' + (currentFrame?.tanks?.[1]?.alive ? '存活' : '已摧毁')
                  )
                ),
                e('span', { style: { ...styles.mono, color: BOJI.copy } }, 't = ' + seconds + 's · 帧 ' + (frameIdx + 1) + '/' + frames.length)
              ),
              currentFrame && world
                ? e('div', { style: styles.arenaFrame },
                    e('svg', {
                      role: 'img',
                      'aria-label': '评测对局回放',
                      viewBox: '-6 -6 ' + (world.width + 12) + ' ' + (world.height + 12),
                      style: { width: '100%', background: BOJI.floor, borderRadius: 4, display: 'block' }
                    },
                      BojiFloor({ cols, rows, cellW, cellH, keyPrefix: 'rp' }),
                      BojiWalls({ walls: world.walls }),
                      e('rect', { x: 1, y: 1, width: world.width - 2, height: world.height - 2, fill: 'none', stroke: BOJI.rim, strokeWidth: 2 }),
                      ...(currentFrame.tanks ?? []).map((tank, idx) =>
                        BojiTank({
                          pose: tank,
                          color: idx === 0 ? BOJI.pilotColor : BOJI.opponentColor,
                          label: idx === 0 ? '己方' : (TIER_LABELS[replay.opponent] ?? '陪练'),
                          alive: Boolean(tank?.alive),
                          keyPrefix: 't-' + idx,
                          trackPhase: frameIdx,
                          showDeathRing: !tank?.alive && (frameIdx === frames.length - 1 || Boolean(prevFrame?.tanks?.[idx]?.alive))
                        })
                      ),
                      BojiBullets({ bullets: currentFrame.bullets, prevBullets: prevFrame?.bullets })
                    )
                  )
                : null,
              e('input', {
                type: 'range',
                'aria-label': '回放位置',
                min: 0,
                max: Math.max(0, frames.length - 1),
                value: frameIdx,
                onChange: ev => { setFrameIdx(Number(ev.target.value)); setPlaying(false); },
                style: { width: '100%', margin: '9px 0 7px', accentColor: BOJI.accent }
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
      const [demoSceneIdx, setDemoSceneIdx] = React.useState(0);
      const [refreshTick, setRefreshTick] = React.useState(0);
      const [checkingService, setCheckingService] = React.useState(false);
      const [expandedPrepTier, setExpandedPrepTier] = React.useState('');
      const [expandedFirstTier, setExpandedFirstTier] = React.useState('');
      const [replaySource, setReplaySource] = React.useState('auto');
      const [demoAutoLoad, setDemoAutoLoad] = React.useState(false);
      const [selectedSlotIdx, setSelectedSlotIdx] = React.useState(0);
      const [copiedKey, setCopiedKey] = React.useState('');
      const [showPrompts, setShowPrompts] = React.useState(false);

      // Demo training playground state (mirrors BojiAI/tank /training page)
      const [demoAssets, setDemoAssets] = React.useState(false);
      const [demoSource, setDemoSource] = React.useState('');
      const [demoOpponent, setDemoOpponent] = React.useState('easy');
      const [demoSeed, setDemoSeed] = React.useState('1729');
      const [demoMaps, setDemoMaps] = React.useState(2);
      const [demoBusy, setDemoBusy] = React.useState('');
      const [demoMsg, setDemoMsg] = React.useState('');
      const [showBuiltinRef, setShowBuiltinRef] = React.useState(false);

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

      React.useEffect(() => {
        if (activeTab !== 'playground' || demoAssets) return;
        fetch('/api/tank-plugin/demo', { cache: 'no-store' })
          .then(r => r.ok ? r.json() : null)
          .then(assets => {
            if (!assets) return;
            setDemoAssets(assets);
            if (!demoSource && assets.demoBot) setDemoSource(assets.demoBot);
          })
          .catch(() => {});
      }, [activeTab, demoAssets]);

      function copyPrompt(key, text) {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(text).then(() => {
            setCopiedKey(key);
            setTimeout(() => setCopiedKey(''), 1800);
          }).catch(() => {});
        }
      }

      async function runDemoAction(action) {
        setDemoBusy(action);
        setDemoMsg('');
        try {
          const payload = { action, source: demoSource || demoAssets?.demoBot || '{}' };
          if (action === 'train') {
            payload.opponent = demoOpponent;
            payload.maps = Number(demoMaps) || 2;
            const parsedSeed = Number(demoSeed);
            if (demoSeed.trim() && Number.isSafeInteger(parsedSeed) && parsedSeed >= 1) payload.seed = parsedSeed;
            payload.label = demoSource.trim() === (demoAssets?.sampleCel || '').trim() ? '静止基线' : 'BOJI 演示机器人';
          }
          if (action === 'local_referee') {
            payload.sourceA = demoAssets?.sampleCel || '{}';
            payload.sourceB = demoSource || demoAssets?.demoBot || '{}';
            payload.labelA = '静止基线 (sample.cel)';
            payload.labelB = '当前演示脚本';
            payload.maps = 2;
          }
          const res = await fetch('/api/tank-plugin/demo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const body = await res.json();
          if (!res.ok) throw new Error(body?.message || ('HTTP ' + res.status));
          if (action === 'train' && body.report?.seed) setDemoSeed(String(body.report.seed));
          setDemoMsg(action === 'preview' ? '预演完成（3 个固定局面）。' : action === 'local_referee' ? '本地裁判 A/B 互打完成。' : '演示训练完成（' + (body.report?.rounds?.length ?? 0) + ' 回合）。');
          setRefreshTick(t => t + 1);
        } catch (error) {
          setDemoMsg('失败：' + (error?.message ?? error));
        } finally {
          setDemoBusy('');
        }
      }

      const prep = data?.preparedRun ?? null;
      const firstDraft = data?.firstDraft ?? null;
      const demoPractice = data?.demoPractice ?? null;
      const previewList = prep?.preview ?? data?.preview ?? [];
      const trainingList = prep?.training ?? data?.training ?? [];
      const localMatches = prep?.localMatches ?? [];
      const preparedResult = prep?.result ?? data?.result ?? null;
      const activeMode = data?.activeMode ?? (preparedResult ? 'prepared' : 'idle');
      const activeStage = data?.stage ?? preparedResult?.status ?? 'idle';
      const activeModel = (activeMode === 'first_draft' ? firstDraft?.modelId : (preparedResult?.modelId ?? prep?.modelId)) ?? null;
      const service = data?.service ?? null;
      const liveSlots = data?.replays?.liveSlots ?? [];
      const evalLiveSlots = liveSlots.filter(s => s.mode !== 'demo');
      const demoLiveSlots = liveSlots.filter(s => s.mode === 'demo');
      const hasAnyLiveReplay = liveSlots.length > 0;
      const hasDemoReplay = Boolean(data?.replays?.demoAvailable ?? data?.demoAvailable);
      const effectiveReplaySource = replaySource === 'auto' ? (hasAnyLiveReplay ? 'live' : 'demo') : replaySource;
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
      const localRoundsPlanned = prep?.localRoundsPlanned ?? preparedResult?.localRoundsPlanned ?? 0;
      const localRefereeAvailable = Boolean(data?.localRefereeAvailable ?? prep?.localRefereeAvailable);
      const holdoutRows = preparedResult?.rows ?? prep?.holdoutRows ?? [];

      return e('main', { style: styles.root },
        // Iconic BOJI dark charcoal board heading
        e('header', { style: styles.boardHeading },
          e('div', { style: styles.between },
            e('div', { style: styles.titleGroup },
              e('span', { style: styles.slashBar, 'aria-hidden': 'true' }),
              e('h2', { style: styles.title }, 'BOJI 模型能力评测')
            ),
            e('span', { style: styles.badge(stageTone(activeStage), true) }, STAGE_LABELS[activeStage] ?? activeStage)
          ),
          e('p', { style: styles.subtitle }, '固定迷宫 1v1 CEL 策略评测 · 预演 / 本地裁判自博弈 / 陪练训练 / 留出裁决'),
          e('div', { style: { ...styles.between, marginTop: 10 } },
            e('div', { style: styles.row },
              e('span', { style: styles.badge(activeModel ? 'info' : 'neutral', true) }, '模型：' + (activeModel || '待识别')),
              service?.reachable === true
                ? e('span', { style: styles.badge('ok', true) }, '游戏服务在线')
                : service?.reachable === false
                  ? e('span', { style: styles.badge('warn', true) }, '游戏服务未启动')
                  : e('span', { style: styles.badge('neutral', true) }, '服务未检测'),
              localRefereeAvailable
                ? e('span', { style: styles.badge('ok', true) }, '本地裁判就绪')
                : e('span', { style: styles.badge('neutral', true) }, '无本地裁判')
            ),
            e('div', { style: styles.row },
              e('button', {
                style: styles.btnDark,
                onClick: () => { setCheckingService(true); setRefreshTick(t => t + 1); }
              }, checkingService ? '检测中…' : '检测服务'),
              e('button', { style: styles.btnDark, onClick: () => setShowPrompts(!showPrompts) }, showPrompts ? '收起指令' : '触发指令'),
              e('button', { style: styles.btnDark, onClick: () => setRefreshTick(t => t + 1) }, '刷新')
            )
          )
        ),

        showPrompts
          ? e('div', { style: styles.card },
              e('div', { style: styles.between },
                e('span', { style: { fontSize: 12.5, fontWeight: 750 } }, '一句话触发评测（复制到对话发送）'),
                data?.gameOrigin
                  ? e('a', { href: data.gameOrigin + '/', target: '_blank', rel: 'noopener noreferrer', style: { color: BOJI.primaryFill, fontSize: 11.5, fontWeight: 650 } }, data.gameOrigin)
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
              e('span', { style: styles.caption }, '提示：想直接用内置机器人代码体验流程与实况回放，可切换到「训练场演示」标签页一键试跑。')
            )
          : null,

        err ? e('div', { style: styles.alert('danger'), role: 'alert' }, err) : null,

        // BOJI 5-tab navigation bar
        e('nav', { style: styles.tabBar, 'aria-label': '评测视图切换' },
          e('button', { style: styles.tabBtn(activeTab === 'prepared'), onClick: () => setActiveTab('prepared') }, '准备后评测'),
          e('button', { style: styles.tabBtn(activeTab === 'first_draft'), onClick: () => setActiveTab('first_draft') }, '首稿直测'),
          e('button', { style: styles.tabBtn(activeTab === 'playground'), onClick: () => setActiveTab('playground') }, '训练场演示'),
          e('button', { style: styles.tabBtn(activeTab === 'replay'), onClick: () => setActiveTab('replay') }, '对局回放'),
          e('button', { style: styles.tabBtn(activeTab === 'references'), onClick: () => setActiveTab('references') }, '参考成绩')
        ),

        // TAB 1: PREPARED EVALUATION (Maps 31013 / 31014)
        activeTab === 'prepared'
          ? e(React.Fragment, null,
              e('section', { style: styles.card },
                e('div', { style: styles.sectionHeading },
                  e('h3', { style: styles.cardTitle }, '流程进度与预算'),
                  prep?.latestSourceSha256
                    ? e('span', { style: { ...styles.badge('neutral'), ...styles.mono } },
                        (prep.latestRev ? 'v' + prep.latestRev + ' · ' : '') + '#' + prep.latestSourceSha256.slice(0, 8)
                      )
                    : null
                ),
                e('div', { style: styles.row },
                  e('span', { style: styles.badge(prep?.id ? 'ok' : 'neutral') }, '1. 准备'),
                  e('span', { style: styles.badge(previewCalls > 0 ? 'info' : 'neutral') }, '2. 预演 ' + previewCalls + '/4'),
                  e('span', { style: styles.badge(localRoundsPlanned > 0 ? 'info' : 'neutral') }, '3. 本地自博弈 ' + localRoundsPlanned + '/256'),
                  e('span', { style: styles.badge(trainingCalls > 0 ? 'info' : 'neutral') }, '4. 在线训练 ' + trainingCalls + '/8'),
                  e('span', { style: styles.badge(preparedResult?.status === 'complete' ? 'ok' : prep?.currentHoldoutOpponent ? 'info' : 'neutral') },
                    '5. 留出 ' + holdoutRows.length + '/3 档' + (prep?.currentHoldoutOpponent ? '（正在测 ' + TIER_LABELS[prep.currentHoldoutOpponent] + '）' : '')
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
                      e('div', { style: { fontWeight: 700, marginBottom: 2 } }, '服务/限流异常记录（不扣预算，不计为负局）'),
                      ...prep.incidents.slice(-3).map((inc, idx) =>
                        e('div', { key: idx, style: { fontSize: 11.5 } }, '[' + inc.stage + '] ' + inc.message)
                      )
                    )
                  : null
              ),

              e('section', { style: styles.card },
                e('div', { style: styles.sectionHeading },
                  e('h3', { style: styles.cardTitle }, '冻结后 · 留出成绩（地图 31013 / 31014）'),
                  preparedResult
                    ? e('span', { style: styles.badge(stageTone(preparedResult.status)) }, STAGE_LABELS[preparedResult.status] ?? preparedResult.status)
                    : null
                ),
                preparedResult
                  ? e(React.Fragment, null,
                      e('p', { style: styles.muted },
                        '模型：' + (preparedResult.modelId || '未指定') +
                        (preparedResult.sourceSha256 ? ' · 源码 #' + preparedResult.sourceSha256.slice(0, 8) : '') +
                        ' · 预演 ' + (preparedResult.previewCalls ?? previewCalls) + ' 次 · 本地裁判 ' + (preparedResult.localRoundsPlanned ?? localRoundsPlanned) + ' 回合 · 在线训练 ' + (preparedResult.trainingCalls ?? trainingCalls) + ' 次'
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
                      e('div', { style: { ...styles.row, marginTop: 10 } },
                        evalLiveSlots.length > 0
                          ? e('button', { style: styles.btnPrimary, onClick: () => { setReplaySource('live'); setSelectedSlotIdx(0); setActiveTab('replay'); } }, '查看本次实时回放')
                          : null,
                        hasDemoReplay
                          ? e('button', { style: styles.btn, onClick: () => { setDemoAutoLoad(true); setReplaySource('demo'); setActiveTab('replay'); } }, '播放内置 6.3 Astra 示例回放')
                          : null
                      )
                    )
                  : e(React.Fragment, null,
                      e('p', { style: styles.muted }, '尚未完成冻结留出评测。可先点击下方按钮播放历史示例，或进入「训练场演示」直接用演示机器人现场跑一局。'),
                      e('div', { style: { ...styles.row, marginTop: 6 } },
                        hasDemoReplay
                          ? e('button', { style: styles.btnPrimary, onClick: () => { setDemoAutoLoad(true); setReplaySource('demo'); setActiveTab('replay'); } }, '加载 6.3 Astra 示例回放')
                          : null,
                        e('button', { style: styles.btn, onClick: () => setActiveTab('playground') }, '用演示机器人试跑')
                      )
                    )
              ),

              e('section', { style: styles.card },
                e('div', { style: styles.sectionHeading },
                  e('h3', { style: styles.cardTitle }, '单步预演（非对局回放）'),
                  e('div', { style: styles.row },
                    e('span', { style: { ...styles.row, fontSize: 11, color: BOJI.copy } }, e('span', { style: styles.swatch(BOJI.pilotColor) }), '己方'),
                    e('span', { style: { ...styles.row, fontSize: 11, color: BOJI.copy } }, e('span', { style: styles.swatch(BOJI.opponentColor) }), '对手')
                  )
                ),
                previewList.length
                  ? e('div', { style: { ...styles.row, marginBottom: 8 } },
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
                e(PreviewBoard, { scene: previewList[sceneIdx], error: prep?.previewError, meta: prep?.previewMeta })
              ),

              // Local Referee Self-Play History (boji-referee A vs B, 256 planned rounds max)
              e('section', { style: styles.card },
                e('div', { style: styles.sectionHeading },
                  e('h3', { style: styles.cardTitle }, '本地裁判自博弈（旧版 vs 新版 · 上限 256 回合）'),
                  e('span', { style: styles.badge(localRoundsPlanned > 0 ? 'info' : 'neutral') }, localRoundsPlanned + '/256 回合')
                ),
                localMatches.length
                  ? e('table', { style: styles.table },
                      e('thead', null,
                        e('tr', null,
                          e('th', { style: styles.th }, '#'),
                          e('th', { style: styles.th }, '对阵 (A vs B)'),
                          e('th', { style: styles.th }, '回合'),
                          e('th', { style: styles.th }, 'B 胜/负/平'),
                          e('th', { style: styles.th }, '自毁 A/B')
                        )
                      ),
                      e('tbody', null,
                        ...localMatches.map((m, idx) => {
                          const tA = m.summary?.totals?.[0];
                          const tB = m.summary?.totals?.[1];
                          return e('tr', { key: idx },
                            e('td', { style: styles.td }, m.index ?? (idx + 1)),
                            e('td', { style: { ...styles.td, ...styles.mono } }, m.labelA + ' vs ' + m.labelB),
                            e('td', { style: { ...styles.td, ...styles.mono } }, m.plannedRounds),
                            e('td', { style: { ...styles.td, ...styles.mono, fontWeight: 700 } },
                              tB ? [tB.wins, tB.losses, tB.draws].join('／') : (m.error ? '失败' : '—')
                            ),
                            e('td', { style: { ...styles.td, ...styles.mono } },
                              tA && tB ? (tA.selfDestructs + '/' + tB.selfDestructs) : '—'
                            )
                          );
                        })
                      )
                    )
                  : e('p', { style: styles.muted },
                      localRefereeAvailable
                        ? '本地裁判 boji-referee 已就绪。Agent 可在准备阶段调用 tank_agent_local_referee 让新旧版本同图互打（最多计划 256 回合），筛选后再消耗在线训练预算。'
                        : '未配置 DSH_TANK_REFEREE_BIN 本地裁判（可用 build-referee.sh 从固定提交编译 boji-referee 启用）。未配置时 Agent 按上游规则走无本地裁判分支。'
                    )
              ),

              e('section', { style: styles.card },
                e('div', { style: styles.sectionHeading },
                  e('h3', { style: styles.cardTitle }, '准备阶段 · 在线陪练记录（每组 8 图 16 局）')
                ),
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
                            e('th', { style: styles.th }, '自毁'),
                            e('th', { style: styles.th }, '状态')
                          )
                        ),
                        e('tbody', null,
                          ...trainingList.map((t, idx) =>
                            e('tr', { key: idx },
                              e('td', { style: styles.td }, t.index ?? (idx + 1)),
                              e('td', { style: { ...styles.td, ...styles.mono } }, t.rev ? 'v' + t.rev : '—'),
                              e('td', { style: styles.td }, t.seed + ' · ' + (TIER_LABELS[t.opponent] ?? t.opponent)),
                              e('td', { style: { ...styles.td, ...styles.mono, fontWeight: 700 } }, formatCounts(t.counts)),
                              e('td', { style: { ...styles.td, ...styles.mono } }, t.totals?.selfDestructs ?? 0),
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

        // TAB 2: FIRST-DRAFT BENCHMARK (Maps 1729 / 1730)
        activeTab === 'first_draft'
          ? e(React.Fragment, null,
              e('section', { style: styles.card },
                e('div', { style: styles.sectionHeading },
                  e('h3', { style: styles.cardTitle }, '首稿直测（地图 1729 / 1730）'),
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
                      e('div', { style: { fontWeight: 700, marginBottom: 4 } }, '同模型首稿参考（并排展示，未校验推理设置）'),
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

        // TAB 3: BOJI INTERACTIVE TRAINING PLAYGROUND & DEMO BOT (mirrors BojiAI/tank /training)
        activeTab === 'playground'
          ? e(React.Fragment, null,
              e('div', { style: styles.alert('warn') },
                '演示训练场（对应参考仓库 /training）：直接用随包演示机器人或自定义 CEL 现场试跑，体验单步预演、7 列战绩表、本地裁判互打与 BOJI 实况回放。演示结果完全隔离，不计入任何模型基准。'
              ),

              e('section', { style: styles.card },
                e('div', { style: styles.sectionHeading },
                  e('h3', { style: styles.cardTitle }, 'CEL 策略源码与演示机器人'),
                  e('div', { style: styles.row },
                    e('button', {
                      style: styles.btnFlat,
                      onClick: () => { if (demoAssets?.demoBot) setDemoSource(demoAssets.demoBot); }
                    }, '载入演示机器人'),
                    e('button', {
                      style: styles.btnFlat,
                      onClick: () => { if (demoAssets?.sampleCel) setDemoSource(demoAssets.sampleCel); }
                    }, '静止基线 {}'),
                    e('button', {
                      style: styles.btnFlat,
                      onClick: () => setShowBuiltinRef(!showBuiltinRef)
                    }, showBuiltinRef ? '收起官方 builtin.cel' : '对照官方 builtin.cel')
                  )
                ),
                showBuiltinRef && demoAssets?.builtinReference
                  ? e('div', { style: { marginBottom: 10 } },
                      e('div', { style: styles.alert('info') }, demoAssets.builtinNote),
                      e('pre', { style: styles.codePre }, demoAssets.builtinReference)
                    )
                  : null,
                e('textarea', {
                  'aria-label': 'CEL 策略源码',
                  value: demoSource,
                  onChange: ev => setDemoSource(ev.target.value),
                  spellCheck: false,
                  style: styles.textarea
                }),
                e('div', { style: { ...styles.row, marginTop: 8 } },
                  e('label', { style: { fontSize: 12, fontWeight: 650, display: 'flex', alignItems: 'center', gap: 5 } },
                    '陪练难度',
                    e('select', {
                      value: demoOpponent,
                      onChange: ev => setDemoOpponent(ev.target.value),
                      style: styles.input
                    },
                      e('option', { value: 'dumb' }, '轻松 (dumb)'),
                      e('option', { value: 'easy' }, '简单 (easy)'),
                      e('option', { value: 'normal' }, '普通 (normal)'),
                      e('option', { value: 'hard' }, '凶猛 (hard)')
                    )
                  ),
                  e('label', { style: { fontSize: 12, fontWeight: 650, display: 'flex', alignItems: 'center', gap: 5 } },
                    '地图数',
                    e('select', {
                      value: String(demoMaps),
                      onChange: ev => setDemoMaps(Number(ev.target.value)),
                      style: styles.input
                    },
                      e('option', { value: '1' }, '1 图 (2 局·采回放)'),
                      e('option', { value: '2' }, '2 图 (4 局·采回放)'),
                      e('option', { value: '8' }, '8 图 (16 局·标准训练)')
                    )
                  ),
                  e('label', { style: { fontSize: 12, fontWeight: 650, display: 'flex', alignItems: 'center', gap: 5 } },
                    '种子',
                    e('input', {
                      type: 'text',
                      value: demoSeed,
                      placeholder: '留空随机',
                      onChange: ev => setDemoSeed(ev.target.value),
                      style: { ...styles.input, width: 78 }
                    })
                  )
                ),
                e('div', { style: { ...styles.row, marginTop: 10 } },
                  e('button', {
                    style: styles.btnPrimary,
                    disabled: Boolean(demoBusy),
                    onClick: () => runDemoAction('train')
                  }, demoBusy === 'train' ? '训练模拟中…' : '开始演示训练'),
                  e('button', {
                    style: styles.btn,
                    disabled: Boolean(demoBusy),
                    onClick: () => runDemoAction('preview')
                  }, demoBusy === 'preview' ? '预演中…' : '单步预演 (3 局面)'),
                  localRefereeAvailable
                    ? e('button', {
                        style: styles.btn,
                        disabled: Boolean(demoBusy),
                        onClick: () => runDemoAction('local_referee')
                      }, demoBusy === 'local_referee' ? '裁判互打中…' : '本地裁判互打 (vs 静止)')
                    : null
                ),
                demoMsg ? e('div', { style: styles.alert(demoMsg.startsWith('失败') ? 'danger' : 'info') }, demoMsg) : null
              ),

              demoPractice?.preview?.length || demoPractice?.previewError
                ? e('section', { style: styles.card },
                    e('div', { style: styles.sectionHeading },
                      e('h3', { style: styles.cardTitle }, '演示单步预演（3 个固定局面）'),
                      e('div', { style: styles.row },
                        ...(demoPractice.preview ?? []).map((z, idx) =>
                          e('button', {
                            key: z.id ?? idx,
                            style: demoSceneIdx === idx ? styles.btnPrimary : styles.btnFlat,
                            onClick: () => setDemoSceneIdx(idx)
                          }, '局面 ' + (idx + 1))
                        )
                      )
                    ),
                    e(PreviewBoard, { scene: demoPractice.preview?.[demoSceneIdx], error: demoPractice.previewError, meta: demoPractice.previewMeta })
                  )
                : null,

              demoPractice?.localMatch
                ? e('section', { style: styles.card },
                    e('div', { style: styles.sectionHeading },
                      e('h3', { style: styles.cardTitle }, '演示本地裁判互打（boji-referee）'),
                      e('span', { style: styles.badge('ok') }, demoPractice.localMatch.maps * 2 + ' 回合')
                    ),
                    demoPractice.localMatch.summary?.totals
                      ? e('p', { style: styles.muted },
                          demoPractice.localMatch.labelA + ' vs ' + demoPractice.localMatch.labelB + ' · ' +
                          'B 方 ' + demoPractice.localMatch.summary.totals[1].wins + ' 胜 ' +
                          demoPractice.localMatch.summary.totals[1].losses + ' 负 ' +
                          demoPractice.localMatch.summary.totals[1].draws + ' 平（击杀 ' +
                          demoPractice.localMatch.summary.totals[1].eliminations + '，自毁 ' +
                          demoPractice.localMatch.summary.totals[1].selfDestructs + '）'
                        )
                      : e('p', { style: styles.muted }, demoPractice.localMatch.error || '互打结束')
                  )
                : null,

              demoPractice?.report
                ? e('section', { style: styles.card },
                    e('div', { style: styles.sectionHeading },
                      e('h3', { style: styles.cardTitle }, '演示训练结果（BOJI 原版 7 列报告）'),
                      e('button', {
                        style: styles.btnFlat,
                        onClick: () => setDemoSeed(String(demoPractice.report.seed))
                      }, '复用种子 ' + demoPractice.report.seed)
                    ),
                    e('p', { style: styles.muted },
                      (TIER_LABELS[demoPractice.report.opponent] ?? demoPractice.report.opponent) +
                      '陪练 · 起始地图 ' + demoPractice.report.seed + ' · ' +
                      demoPractice.report.rounds.length + ' 回合 · ' +
                      demoPractice.report.totals.wins + ' 胜 ' +
                      demoPractice.report.totals.losses + ' 负 ' +
                      demoPractice.report.totals.draws + ' 平（击杀 ' +
                      demoPractice.report.totals.eliminations + '，阵亡 ' +
                      demoPractice.report.totals.deaths + '，自毁 ' +
                      demoPractice.report.totals.selfDestructs + '）'
                    ),
                    e(BojiRoundTable, {
                      rounds: demoPractice.report.rounds,
                      onWatchRound: demoLiveSlots.length
                        ? rd => {
                            const idx = liveSlots.findIndex(s => s.mode === 'demo' && s.seed === rd.seed && s.start === rd.start && s.opponent === demoPractice.report.opponent);
                            if (idx >= 0) {
                              setSelectedSlotIdx(idx);
                              setReplaySource('live');
                              setActiveTab('replay');
                            }
                          }
                        : null
                    })
                  )
                : null
            )
          : null,

        // TAB 4: REPLAY VIEWER (BOJI paper arena!)
        activeTab === 'replay'
          ? e(React.Fragment, null,
              e('section', { style: styles.card },
                e('div', { style: styles.between },
                  e('h3', { style: styles.cardTitle }, '回放来源切换'),
                  e('div', { style: styles.row },
                    e('button', {
                      style: effectiveReplaySource === 'live' ? styles.btnPrimary : styles.btn,
                      onClick: () => setReplaySource('live')
                    }, '本次实况回放' + (liveSlots.length ? ' (' + liveSlots.length + ')' : '')),
                    e('button', {
                      style: effectiveReplaySource === 'demo' ? styles.btnPrimary : styles.btn,
                      onClick: () => setReplaySource('demo')
                    }, '内置历史示例')
                  )
                ),
                e('span', { style: styles.caption }, '实况回放（模型实测 / 演示试跑）与内置历史示例严格区分，不会互相替代。')
              ),

              effectiveReplaySource === 'live'
                ? e('section', { style: styles.card },
                    hasAnyLiveReplay
                      ? e(React.Fragment, null,
                          liveSlots.length > 1
                            ? e('div', { style: { ...styles.row, marginBottom: 10 } },
                                ...liveSlots.map((slot, idx) =>
                                  e('button', {
                                    key: slot.mode + '-' + slot.seed + '-' + slot.opponent + '-' + slot.start,
                                    style: idx === selectedSlotIdx ? styles.btnPrimary : styles.btnFlat,
                                    onClick: () => setSelectedSlotIdx(idx)
                                  },
                                    (slot.mode === 'first_draft' ? '首稿 ' : slot.mode === 'demo' ? '演示 ' : '留出 ') +
                                    slot.seed + ' · ' + (TIER_LABELS[slot.opponent] ?? slot.opponent) +
                                    ' · ' + (slot.start === 1 ? 'A' : 'B') +
                                    ' (' + (OUTCOME_LABELS[slot.outcome] ?? slot.outcome) + ')'
                                  )
                                )
                              )
                            : null,
                          e(ReplayPlayer, {
                            endpoint: liveReplayUrl,
                            badgeText: activeLiveSlot?.mode === 'demo' ? '演示试跑 · 非模型评测成绩' : '实时结果 · 当前实测策略',
                            badgeTone: activeLiveSlot?.mode === 'demo' ? 'info' : 'ok',
                            headerNote: activeLiveSlot?.mode === 'demo'
                              ? '来自「训练场演示」的实时对局录帧，仅用于展示 BOJI 机器人与裁判回放。'
                              : '已核对策略 SHA-256、地图种子、出生位与裁判结果一致。',
                            autoLoad: true
                          })
                        )
                      : e('div', null,
                          e('span', { style: styles.badge('neutral') }, '暂无本次实况回放'),
                          e('p', { style: { ...styles.muted, marginTop: 8 } },
                            data?.replayDirConfigured
                              ? '已配置回放目录：完成一次模型评测或在「训练场演示」运行 1–2 图演示训练后，实况回放会自动出现在这里。'
                              : '当前未配置 DSH_TANK_REPLAY_DIR，或运行的是标准版游戏服务。请按 README 使用 build-replay.sh 构建观测版服务并设置 DSH_TANK_REPLAY_DIR。'
                          ),
                          e('div', { style: { ...styles.row, marginTop: 8 } },
                            e('button', { style: styles.btnPrimary, onClick: () => setActiveTab('playground') }, '去「训练场演示」立即试跑'),
                            hasDemoReplay
                              ? e('button', { style: styles.btn, onClick: () => setReplaySource('demo') }, '播放内置 6.3 Astra 历史示例')
                              : null
                          )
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

        // TAB 5: REFERENCE CATALOGS
        activeTab === 'references'
          ? e(React.Fragment, null,
              e('div', { style: styles.alert('info') },
                '首稿直测（地图 1729/1730）与准备后留出（地图 31013/31014）测试条件不同，分开列示且不可直接相减。单样本参考仅辅助判断异常，不能作为模型降智或通用排名结论。'
              ),

              e('section', { style: styles.card },
                e('div', { style: styles.sectionHeading },
                  e('h3', { style: styles.cardTitle }, '准备后留出参考（地图 31013 / 31014 · boji-agent-preparation-v1）')
                ),
                e('table', { style: styles.table },
                  e('thead', null,
                    e('tr', null,
                      e('th', { style: styles.th }, '模型'),
                      e('th', { style: styles.th }, '简单'),
                      e('th', { style: styles.th }, '普通'),
                      e('th', { style: styles.th }, '凶猛'),
                      e('th', { style: styles.th }, '合计 / 备注')
                    )
                  ),
                  e('tbody', null,
                    ...(data?.prepared ?? []).map((ref, idx) => {
                      const sum = sumArrayCounts(ref.counts);
                      return e('tr', { key: ref.modelId, style: idx === 0 ? { background: BOJI.tableLeader } : undefined },
                        e('td', { style: { ...styles.td, fontWeight: 700 } }, ref.modelId, e('span', { style: styles.caption }, (ref.samples ?? 1) + ' 样本 · ' + formatDate(ref.measuredOn))),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.easy)),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.normal)),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.hard)),
                        e('td', { style: { ...styles.td, fontWeight: 700 } }, sum[0] + '胜 ' + sum[1] + '负 ' + sum[2] + '平')
                      );
                    }),
                    ...(data?.unscoredPrepared ?? []).map(item =>
                      e('tr', { key: item.modelId },
                        e('td', { style: { ...styles.td, fontWeight: 650 } }, item.modelId, e('span', { style: styles.caption }, item.measuredOn)),
                        e('td', { colSpan: 3, style: styles.td }, e('span', { style: styles.badge('warn') }, '暂无有效分数')),
                        e('td', { style: { ...styles.td, fontSize: 11, color: BOJI.copy } }, item.note)
                      )
                    )
                  )
                )
              ),

              e('section', { style: styles.card },
                e('div', { style: styles.sectionHeading },
                  e('h3', { style: styles.cardTitle }, '首稿直测参考（地图 1729 / 1730 · boji-cel-v1）')
                ),
                e('table', { style: styles.table },
                  e('thead', null,
                    e('tr', null,
                      e('th', { style: styles.th }, '模型'),
                      e('th', { style: styles.th }, '简单'),
                      e('th', { style: styles.th }, '普通'),
                      e('th', { style: styles.th }, '凶猛'),
                      e('th', { style: styles.th }, '合计 / 备注')
                    )
                  ),
                  e('tbody', null,
                    ...(data?.references ?? []).map((ref, idx) => {
                      const sum = sumArrayCounts(ref.counts);
                      return e('tr', { key: ref.modelId, style: idx === 0 ? { background: BOJI.tableLeader } : undefined },
                        e('td', { style: { ...styles.td, fontWeight: 700 } }, ref.modelId, e('span', { style: styles.caption }, (ref.attempts ?? 1) + ' 样本 · ' + formatDate(ref.measuredOn))),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.easy)),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.normal)),
                        e('td', { style: { ...styles.td, ...styles.mono } }, formatCounts(ref.counts?.hard)),
                        e('td', { style: { ...styles.td, fontWeight: 700 } },
                          sum[0] + '胜 ' + sum[1] + '负 ' + sum[2] + '平',
                          ref.sessionFinal === 'error' ? e('span', { style: { ...styles.caption, fontWeight: 400 } }, '对局完成，赛后总结遇到过载') : null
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
            description: () => '查看模型的首稿直测、准备预演、本地裁判自博弈、训练迭代、留出成绩与 BOJI 演示训练场'
          }]
        }), 'tank.tab');
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () =>
          ctx.slots.register({ name: 'sidebar.right.pane.tab', key: KIND }, Panel)
        ), 'tank.body');
      }
    };
  }
});
