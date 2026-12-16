import {jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment} from "react/jsx-runtime"; function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } }import { useEffect, useMemo, useRef, useState } from 'react';
import snap from './snapshot.js';


const AS_OF = snap.asOf;
const AS_OF_FMT = `${AS_OF.slice(0, 4)}-${AS_OF.slice(4, 6)}-${AS_OF.slice(6, 8)}`;
const PIN_KEY = 'xuangu.pins.v1';
const UI_KEY = 'xuangu.ui.v1';
const IS_WEB = typeof location !== 'undefined' && /^https?:/.test(location.protocol);
const loadUi = () => {
  try {
    const o = JSON.parse(localStorage.getItem(UI_KEY));
    return o && typeof o === 'object' ? o : {};
  } catch (e2) {
    return {};
  }
};
const codeFromUrl = () => {
  try {
    const c = new URLSearchParams(location.search).get('c');
    return c && /^\d{6}$/.test(c) ? c : null;
  } catch (e3) {
    return null;
  }
};
const BATCH = 80;
const FIRST = 80;
const STEP = 200;

const px = (v) => (v == null || !isFinite(v) ? '—' : v.toFixed(2));
const pct = (v) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + v.toFixed(1) + '%');
const amt = (v) => {
  if (v == null || !isFinite(v) || v <= 0) return '—';
  if (v >= 1e8) return (v / 1e8).toFixed(1) + '亿';
  if (v >= 1e4) return (v / 1e4).toFixed(0) + '万';
  return String(Math.round(v));
};
const tone = (v) => (v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat');
const dist = (p, m) => (m > 0 ? (p / m - 1) * 100 : 0);
const ten = (c) => (c[0] === '6' ? 'sh' : 'sz') + c;
const signed = (v, n = 1) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + v.toFixed(n));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/* 腾讯时间戳 20261211161451 → 12-11 16:14 */
const qtStamp = (t) => (t && t.length >= 12 ? `${t.slice(4, 6)}-${t.slice(6, 8)} ${t.slice(8, 10)}:${t.slice(10, 12)}` : '');
const clock = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

/* ───────────── 100 分位置评分（试运行 v1） ─────────────
   权重：MA20位置与趋势 30 / 量比与活跃度 25 / 60日价格位置 25 / 成交额比 20
   缺失一项就把该项权重剔出分母，按剩余权重归一化到 100 分。
   所有计算只用 12-11 收盘静态数据；腾讯实时价格不参与评分。
   ------------------------------------------------------------------ */
function calcScore(s) {
  const parts = [];

  /* 1) MA20 位置与趋势 30 = 位置12 + 多头排列10 + MA5斜率8
        位置最优在 MA20 上方约 2%，偏离越远扣分越多（上下都扣） */
  const d = s.d20s;
  const posPts = 12 * clamp(1 - Math.abs(d - 2) / 18, 0, 1);
  const a1 = clamp((s.m5 / s.m20 - 1) / 0.04, 0, 1);
  const a2 = clamp((s.m10 / s.m20 - 1) / 0.04, 0, 1);
  const arrPts = 10 * (0.5 * a1 + 0.5 * a2);
  let slope = 0;
  if (s.k && s.k.length >= 6) {
    const t = s.k.slice(-5).reduce((a, b) => a + b, 0) / 5;
    const y = s.k.slice(-6, -1).reduce((a, b) => a + b, 0) / 5;
    slope = y > 0 ? (t / y - 1) * 100 : 0;
  }
  const slopePts = 8 * clamp((slope + 0.4) / 1.6, 0, 1);
  parts.push({
    key: 'MA20位置与趋势', w: 30,
    v: posPts + arrPts + slopePts,
    note: `${signed(d)}% · 排列${(arrPts * 10).toFixed(0)}% · 5日斜率${signed(slope, 2)}%`,
  });

  /* 2) 量比与活跃度 25：峰值在 1.6 倍，缩量或爆量都扣分 */
  let lbPts = null;
  if (s.vr != null && isFinite(s.vr)) lbPts = 25 * clamp(1 - Math.abs(s.vr - 1.6) / 1.6, 0, 1);
  parts.push({ key: '量比与活跃度', w: 25, v: lbPts, note: s.vr != null ? `量比 ${s.vr} 倍` : '数据缺失' });

  /* 3) 60日价格位置 25：位置越低分越高，0% 满分、100% 零分 */
  const p60 = s.pos;
  const p60Pts = p60 == null ? null : 25 * clamp(1 - p60 / 100, 0, 1);
  parts.push({ key: '60日价格位置', w: 25, v: p60Pts, note: p60 == null ? '数据缺失' : `区间位置 ${p60}%` });

  /* 4) 成交额 / 20日均额 20：峰值在 1.2 倍，缩量或爆量都扣分 */
  const r = s.a20raw > 0 && s.t > 0 ? s.t / s.a20raw : null;
  const amtPts = r == null ? null : 20 * clamp(1 - Math.abs(r - 1.2) / 1.2, 0, 1);
  parts.push({ key: '成交额/20日均额', w: 20, v: amtPts, note: r == null ? '数据缺失' : `${r.toFixed(2)} 倍` });

  const avail = parts.filter((p) => p.v != null);
  const wsum = avail.reduce((a, b) => a + b.w, 0);
  const got = avail.reduce((a, b) => a + b.v, 0);
  return {
    total: wsum > 0 ? (got / wsum) * 100 : null,
    coverage: wsum,
    parts,
  };
}

const PRESETS = [
  { id: 'all', label: '全部', test: () => true },
  {
    id: 'early', label: '早盘口径', test: (s) => !!s.early,
    hint: '9:45 选股硬筛的收盘近似：价≤50 · 总市值30–200亿 · 涨幅−3~+3% · 距MA20 0~+6% · 5日涨停≤1 · 前2日涨幅−2~+10% · 成交额/20日均额≥0.4 · 强板块(≥3家涨停)内跌超−1%剔除（不含 9:45 实时量比）',
  },
  { id: 'pin', label: '关注', test: (s, pins) => pins.includes(s.c) },
  { id: 'dip', label: '贴月线', test: (s) => s.d20s >= -2 && s.d20s <= 8 },
  { id: 'above', label: '站上月线', test: (s) => s.d20s > 0 },
  { id: 'below', label: '跌破月线', test: (s) => s.d20s <= 0 },
  { id: 'low', label: '位置≤35%', test: (s) => s.pos != null && s.pos <= 35 },
  { id: 'vol', label: '量比≥1.5', test: (s) => s.vr != null && s.vr >= 1.5 },
  { id: 'start', label: '启动', test: (s) => s.d20s > 2 && s.d20s <= 12 },
  { id: 'high', label: '高位', test: (s) => s.d20s > 12 && s.d20s <= 35 },
  { id: 'hot', label: '超买', test: (s) => s.d20s > 35 },
];

/* def = 第一次点这一项时的默认方向 */
const SORTS = [
  { id: 'score', label: '形态分', def: 'desc' },
  { id: 'rank', label: '平均名次', def: 'asc' },
  { id: 'prox', label: '贴近月线', def: 'asc' },
  { id: 'pos', label: '60日位置', def: 'asc' },
  { id: 'amt', label: '成交额', def: 'desc' },
  { id: 'chg', label: '涨幅', def: 'desc' },
  { id: 'lb', label: '量比', def: 'desc' },
];

/* 一律按升序写，方向由 dir 统一取反（asc 原样 / desc 取负） */
const CMP = {
  score: (a, b) => (_nullishCoalesce(a.sc.total, () => ( -1))) - (_nullishCoalesce(b.sc.total, () => ( -1))),
  rank: (a, b) => (_nullishCoalesce(a.rank, () => ( 9999))) - (_nullishCoalesce(b.rank, () => ( 9999))),
  prox: (a, b) => Math.abs(a.d20s) - Math.abs(b.d20s),
  pos: (a, b) => (_nullishCoalesce(a.pos, () => ( 999))) - (_nullishCoalesce(b.pos, () => ( 999))),
  amt: (a, b) => a.a20raw - b.a20raw,
  chg: (a, b) => a.chg - b.chg,
  lb: (a, b) => (_nullishCoalesce(a.vr, () => ( -1))) - (_nullishCoalesce(b.vr, () => ( -1))),
};

/* 带方向 + 同值时按代码兜底，保证顺序稳定 */
function makeCmp(key, dir) {
  const f = CMP[key] || CMP.score;
  const sign = dir === 'asc' ? 1 : -1;
  return (a, b) => {
    const d = f(a, b) * sign;
    if (d !== 0) return d;
    return a.c < b.c ? -1 : a.c > b.c ? 1 : 0;
  };
}

function loadPins() {
  try {
    const a = JSON.parse(localStorage.getItem(PIN_KEY));
    return Array.isArray(a) ? a.map(String) : [];
  } catch (e4) {
    return [];
  }
}

async function fetchTencent(codes) {
  if (!codes.length) return {};
  const res = await fetch('https://qt.gtimg.cn/q=' + codes.map(ten).join(','));
  const buf = await res.arrayBuffer();
  const text = new TextDecoder('gbk').decode(buf);
  const out = {};
  for (const part of text.split(';')) {
    const m = part.match(/v_(?:sh|sz)(\d{6})="([^"]*)"/);
    if (!m) continue;
    const a = m[2].split('~');
    if (a.length < 52) continue;
    const p = parseFloat(a[3]);
    if (!isFinite(p) || p <= 0) continue;
    out[m[1]] = {
      p,
      chg: parseFloat(a[32]),
      amt: parseFloat(a[37]) * 1e4,
      lb: parseFloat(a[49]),
      avg: parseFloat(a[51]),
      t: a[30] || '',
    };
  }
  return out;
}

function Spark({ data, up }) {
  const w = 320;
  const h = 76;
  if (!data || data.length < 2) return null;
  const lo = Math.min(...data);
  const hi = Math.max(...data);
  const span = hi - lo || 1;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - 6 - ((v - lo) / span) * (h - 12);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    _jsxs('svg', { className: "spark", viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: "none", children: [
      _jsx('polygon', { points: `0,${h} ${pts.join(' ')} ${w},${h}`, fill: up ? 'var(--up-soft)' : 'var(--down-soft)',} )
      , _jsx('polyline', { points: pts.join(' '), fill: "none", stroke: up ? 'var(--up)' : 'var(--down)', strokeWidth: "1.6", strokeLinejoin: "round",} )
    ]})
  );
}

/* 近60日 K 线：蜡烛图 + MA5/10/20（红涨绿跌，按A股习惯）；点一下看当日数据 */
const fmtKDate = (v) => {
  if (!v) return '';
  const s = String(v);
  return s.length >= 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
};
function KLine({ data, dates, m60 }) {
  const [sel, setSel] = useState(null);
  const [range, setRange] = useState(60);
  const svgRef = useRef(null);
  useEffect(() => {
    setSel(null);
  }, [range]);
  if (!data || data.length < 10) return null;
  const nAll = data.length;
  const rng = Math.min(range, nAll);
  const off = nAll - rng;
  const view = data.slice(off);
  const n = view.length;
  const W = 340, H = 246, PL = 2, PR = 40, PT = 10, PB = 6;
  const volH = 40, gap = 8;
  const priceBot = H - PB - volH - gap;
  const closes = data.map((d) => d[3]);
  const maOf = (len) =>
    closes.map((_, i) => {
      if (i < len - 1) return null;
      let s = 0;
      for (let j = i - len + 1; j <= i; j++) s += closes[j];
      return s / len;
    });
  const ma5 = maOf(5).slice(off);
  const ma10 = maOf(10).slice(off);
  const ma20 = maOf(20).slice(off);
  const ma60 = m60 && m60.length === nAll ? m60.slice(off) : null;
  const all = [
    ...view.map((d) => d[1]),
    ...view.map((d) => d[2]),
    ...ma5.filter((x) => x != null),
    ...ma10.filter((x) => x != null),
    ...ma20.filter((x) => x != null),
    ...(ma60 ? ma60.filter((x) => x != null) : []),
  ];
  const hi = Math.max(...all);
  const lo = Math.min(...all);
  const span = hi - lo || 1;
  const plotW = W - PL - PR;
  const xOf = (i) => PL + ((i + 0.5) / n) * plotW;
  const yOf = (v) => PT + ((hi - v) / span) * (priceBot - PT);
  const cw = Math.max(2, (plotW / n) * 0.64);
  const line = (arr) =>
    arr
      .map((v, i) => (v == null ? null : `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`))
      .filter(Boolean)
      .join(' ');
  const amts = view.map((d) => d[4] || 0);
  const maxAmt = Math.max(...amts) || 1;
  const vyOf = (a) => H - PB - (a / maxAmt) * volH;
  const last = view[n - 1];
  const selIn = sel != null && sel < n ? sel : null;
  const cur = selIn != null ? view[selIn] : null;
  const pc = selIn != null && selIn + off > 0 ? data[selIn + off - 1][3] : null;
  const pchg = cur && pc ? (cur[3] / pc - 1) * 100 : null;
  const pick = (e) => {
    const el = svgRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const i = Math.min(n - 1, Math.max(0, Math.floor(((x - PL) / plotW) * n)));
    setSel((v) => (v === i ? null : i));
  };
  return (
    _jsxs('div', { children: [
      _jsxs('div', { className: "krange", children: [
        _jsx('button', { className: rng === 20 ? 'on' : '', onClick: () => setRange(20), children: "20日"})
        , _jsx('button', { className: rng === 60 ? 'on' : '', onClick: () => setRange(60), children: "60日"})
      ]})
      , _jsx('div', { className: "kinfo", children: 
        cur ? (
          _jsxs(_Fragment, { children: [
            _jsx('span', { className: "kdate", children: fmtKDate(dates && dates[selIn + off])})
            , _jsxs('span', { children: ["开 " , cur[0].toFixed(2)]})
            , _jsxs('span', { children: ["高 " , cur[1].toFixed(2)]})
            , _jsxs('span', { children: ["低 " , cur[2].toFixed(2)]})
            , _jsxs('span', { className: tone(pchg), children: ["收 " , cur[3].toFixed(2)]})
            , _jsx('span', { className: tone(pchg), children: pchg == null ? '' : pct(pchg)})
            , cur[4] != null ? _jsxs('span', { children: ["额 " , amt(cur[4] * 1e4)]}) : null
          ]})
        ) : (
          _jsx('span', { className: "khint", children: "👆 点一下 K 线看当日数据"   })
        )
      })
      , _jsxs('svg', { ref: svgRef, className: "kline", viewBox: `0 0 ${W} ${H}`, onClick: pick, children: [
        [hi, (hi + lo) / 2, lo].map((v, i) => (
          _jsxs('g', { children: [
            _jsx('line', { x1: PL, x2: W - PR, y1: yOf(v), y2: yOf(v), stroke: "var(--line)", strokeWidth: "0.6",} )
            , _jsx('text', { x: W - PR + 4, y: yOf(v) + 3, fontSize: "9", fill: "var(--ink2)", children: 
              v.toFixed(2)
            })
          ]}, i)
        ))
        , _jsx('line', { x1: PL, x2: W - PR, y1: priceBot + gap / 2, y2: priceBot + gap / 2, stroke: "var(--line)", strokeWidth: "0.6",} )
        , view.map((d, i) => {
          const [o, h, l, c, a] = d;
          const up = c >= o;
          const col = up ? 'var(--up)' : 'var(--down)';
          const x = xOf(i);
          const bw = Math.max(1, cw * 0.55);
          const top = yOf(Math.max(o, c));
          const bot = yOf(Math.min(o, c));
          const bh = Math.max(1, bot - top);
          const vtop = vyOf(a || 0);
          return (
            _jsxs('g', { children: [
              _jsx('line', { x1: x, x2: x, y1: yOf(h), y2: yOf(l), stroke: col, strokeWidth: "1",} )
              , _jsx('rect', { x: x - cw / 2, y: top, width: cw, height: bh, fill: col,} )
              , _jsx('rect', { x: x - cw / 2, y: vtop, width: cw, height: Math.max(0.5, H - PB - vtop), fill: col, opacity: "0.45",} )
            ]}, i)
          );
        })
        , _jsx('polyline', { points: line(ma5), fill: "none", stroke: "#e8a33d", strokeWidth: "1",} )
        , _jsx('polyline', { points: line(ma10), fill: "none", stroke: "#3b82f6", strokeWidth: "1",} )
        , _jsx('polyline', { points: line(ma20), fill: "none", stroke: "#a855f7", strokeWidth: "1",} )
        , ma60 ? _jsx('polyline', { points: line(ma60), fill: "none", stroke: "#7d8b96", strokeWidth: "1", strokeDasharray: "4 2" ,} ) : null
        , _jsx('circle', { cx: xOf(n - 1), cy: yOf(last[3]), r: "2.2", fill: "var(--accent)",} )
        , cur ? (
          _jsxs('g', { pointerEvents: "none", children: [
            _jsx('line', {
              x1: xOf(selIn), x2: xOf(selIn), y1: PT, y2: H - PB,
              stroke: "var(--ink2)", strokeWidth: "0.7", strokeDasharray: "3 2" ,}
            )
            , _jsx('circle', {
              cx: xOf(selIn), cy: yOf(cur[3]), r: "4.5",
              fill: "none", stroke: "var(--accent)", strokeWidth: "1.4",}
            )
          ]})
        ) : null
      ]})
      , _jsxs('div', { className: "kleg", children: [
        _jsxs('span', { children: [_jsx('i', { style: { background: '#e8a33d' },} ), "MA5", cur && ma5[selIn] != null ? ` ${ma5[selIn].toFixed(2)}` : '']})
        , _jsxs('span', { children: [_jsx('i', { style: { background: '#3b82f6' },} ), "MA10", cur && ma10[selIn] != null ? ` ${ma10[selIn].toFixed(2)}` : '']})
        , _jsxs('span', { children: [_jsx('i', { style: { background: '#a855f7' },} ), "MA20", cur && ma20[selIn] != null ? ` ${ma20[selIn].toFixed(2)}` : '']})
        , ma60 ? (
          _jsxs('span', { children: [_jsx('i', { style: { background: '#7d8b96' },} ), "MA60", cur && ma60[selIn] != null ? ` ${ma60[selIn].toFixed(2)}` : '']})
        ) : null
        , _jsxs('span', { className: "kleg-r", children: ["近", rng, "日 · 红涨绿跌"  ]})
      ]})
    ]})
  );
}

const scTone = (v) => (v == null ? 'flat' : v >= 70 ? 'good' : v >= 55 ? 'mid' : 'low');

export default function App() {
  const [pins, setPins] = useState(loadPins);
  const [live, setLive] = useState({});
  const [status, setStatus] = useState('idle');
  const [stamp, setStamp] = useState('');
  const [preset, setPreset] = useState(() => loadUi().preset || 'all');
  const [sector, setSector] = useState(() => loadUi().sector || '');
  const [risk, setRisk] = useState(() => loadUi().risk || 'all');
  const [showRank, setShowRank] = useState(false);
  const [rankAll, setRankAll] = useState(false);
  const [sort, setSort] = useState(() => loadUi().sort || 'score');
  const [dir, setDir] = useState(() => loadUi().dir || 'desc');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(codeFromUrl);
  const [pageSize, setPageSize] = useState(FIRST);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const seq = useRef(0);
  const asked = useRef(new Set());
  const liveRef = useRef({});
  const noteTimer = useRef(0);
  const manual = useRef(false);

  const flash = (msg) => {
    setNote(msg);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(''), 5000);
  };

  /* 记住筛选和排序（本机） */
  useEffect(() => {
    try {
      localStorage.setItem(UI_KEY, JSON.stringify({ preset, sector, risk, sort, dir }));
    } catch (e5) {}
  }, [preset, sector, risk, sort, dir]);
  useEffect(() => () => clearTimeout(noteTimer.current), []);

  /* 点同一项：翻转正/倒序；点新的一项：回到该项目的默认方向 */
  const pickSort = (id) => {
    if (id === sort) {
      setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    const s = SORTS.find((x) => x.id === id) || SORTS[0];
    setSort(id);
    setDir(s.def);
    setPageSize(FIRST);
  };

  /* 静态底表：只用快照算，实时数据不参与评分 */
  const base = useMemo(() => {
    const rows = snap.stocks.map((s) => {
      const prev = s.k.length > 1 ? s.k[s.k.length - 2] : s.p;
      const row = {
        c: s.c, n: s.n, s: s.s,
        p0: s.p, k: s.k, kl: s.kl, kc: s.kc, m60s: s.m60s || null,
        fl: s.fl || null, fw: s.fw || null,
        m5: s.m5, m10: s.m10, m20: s.m20, m60: s.m60,
        hi: s.hi, lo: s.lo, mv: s.mv,
        tmv: _nullishCoalesce(_nullishCoalesce(s.tmv, () => ( s.mv)), () => ( null)),
        lu5: _nullishCoalesce(s.lu5, () => ( null)), ch2: _nullishCoalesce(s.ch2, () => ( null)), rel: _nullishCoalesce(s.rel, () => ( null)),
        c5: s.c5, c20: s.c20, c60: s.c60,
        t: s.t, vr: s.vr, pos: s.pos,
        a20raw: (s.a20 || 0) * 1e4,
        d20s: dist(s.p, s.m20),
        d60s: dist(s.p, s.m60),
        chg0: prev > 0 ? (s.p / prev - 1) * 100 : 0,
        chg: prev > 0 ? (s.p / prev - 1) * 100 : 0,
      };
      row.sc = calcScore(row);
      return row;
    });

    /* ── 早盘口径（2026-12-16 加）：9:45 选股硬筛的收盘近似 ──
       价≤50 · 总市值30~200亿 · 当日涨幅 -3~+3% · 距MA20 0~+6% · 5日涨停≤1 ·
       前2日累计涨幅 -2~+10% · 成交额/20日均额≥0.4 · 强板块(行业涨停≥3家)内当日跌超-1% 剔除。
       9:45 的实时量比（15分钟量÷20日均量≥0.4）收盘数据复现不了，用成交额/20日均额近似（偏宽松）。 */
    const ztByInd = new Map();
    for (const r of rows) {
      if (r.chg0 > 9.5 && r.s && r.s !== '—') ztByInd.set(r.s, (ztByInd.get(r.s) || 0) + 1);
    }
    for (const r of rows) {
      const miss = [];
      if (!(r.p0 <= 50)) miss.push('价>50');
      if (!(r.tmv >= 30 && r.tmv <= 200)) miss.push('市值不在30-200亿');
      if (!(r.chg0 >= -3 && r.chg0 <= 3)) miss.push('涨幅不在±3%');
      if (!(r.d20s >= 0 && r.d20s <= 6)) miss.push('距MA20不在0~+6%');
      if (r.lu5 == null) miss.push('5日涨停数据缺');
      else if (r.lu5 > 1) miss.push('5日涨停>1');
      if (r.ch2 == null) miss.push('前2日涨幅数据缺');
      else if (r.ch2 < -2 || r.ch2 > 10) miss.push('前2日涨幅越界');
      if (!(r.a20raw > 0 && r.t / r.a20raw >= 0.4)) miss.push('量能<0.4倍均额');
      if ((ztByInd.get(r.s) || 0) >= 3 && r.chg0 < -1) miss.push('强板块跌超-1%');
      r.early = miss.length === 0;
      r.earlyMiss = miss;
    }
    /* 平均名次 = (距MA20贴近名次 + 60日相对强度名次)/2，只在早盘口径池子里排；越小越优先（同 pick.py） */
    const pool = rows.filter((r) => r.early);
    const byDev = pool.slice().sort((a, b) => Math.abs(a.d20s) - Math.abs(b.d20s) || (a.c < b.c ? -1 : 1));
    const byRel = pool.filter((r) => r.rel != null).sort((a, b) => b.rel - a.rel || (a.c < b.c ? -1 : 1));
    const rd = new Map(byDev.map((r, i) => [r.c, i]));
    const rr = new Map(byRel.map((r, i) => [r.c, i]));
    for (const r of pool) {
      const a = rd.get(r.c);
      const b = rr.has(r.c) ? rr.get(r.c) : a;   // rel 缺失时退化为只看距MA20
      r.rank = (a + b) / 2;
    }
    return rows;
  }, []);

  /* 预设 + 搜索之后、板块筛选之前的集合 */
  const poolBase = useMemo(() => {
    const key = q.trim().toLowerCase();
    const p = PRESETS.find((x) => x.id === preset) || PRESETS[0];
    return base.filter((s) => (!key || s.n.toLowerCase().includes(key) || s.c.includes(key)) && p.test(s, pins));
  }, [base, preset, q, pins]);

  /* 板块统计：只数、上涨家数、平均涨幅；行业缺失的归到「未分类」排最后 */
  const sectors = useMemo(() => {
    const m = new Map();
    for (const s of poolBase) {
      const k = s.s && s.s !== '—' ? s.s : '未分类';
      const e = m.get(k) || { name: k, n: 0, up: 0, sum: 0 };
      e.n += 1;
      e.sum += s.chg;
      if (s.chg > 0) e.up += 1;
      m.set(k, e);
    }
    return [...m.values()]
      .filter((e) => e.n >= 3)
      .sort((a, b) => (a.name === '未分类') - (b.name === '未分类') || b.n - a.n);
  }, [poolBase]);

  /* 板块涨幅榜：全市场快照、按板块等权平均涨幅降序（不跟预设/搜索走） */
  const rankSectors = useMemo(() => {
    const m = new Map();
    for (const s of base) {
      if (!s.s || s.s === '—') continue;
      const e = m.get(s.s) || { name: s.s, n: 0, up: 0, sum: 0 };
      e.n += 1;
      e.sum += s.chg;
      if (s.chg > 0) e.up += 1;
      m.set(s.s, e);
    }
    return [...m.values()]
      .filter((e) => e.n >= 3)
      .map((e) => ({ ...e, avg: e.sum / e.n }))
      .sort((a, b) => b.avg - a.avg || b.n - a.n);
  }, [base]);

  const activeSector = sector ? (sectors.find((e) => e.name === sector) || rankSectors.find((e) => e.name === sector)) : null;

  /* 大盘广度：全市场快照上涨家数占比（板块榜对照用） */
  const marketBreadth = useMemo(() => {
    let up = 0;
    let tot = 0;
    for (const s of base) {
      tot += 1;
      if (s.chg > 0) up += 1;
    }
    return { up, tot, pct: tot ? (up / tot) * 100 : 0 };
  }, [base]);

  /* 避雷条数：0=无、1=注意、≥2=风险（只做筛选，不改排序/评分） */
  const riskCounts = useMemo(() => {
    const c = { ok: 0, warn: 0, bad: 0 };
    for (const s of poolBase) {
      const n = s.fl ? s.fl.length : 0;
      if (n >= 2) c.bad += 1;
      else if (n === 1) c.warn += 1;
      else c.ok += 1;
    }
    return c;
  }, [poolBase]);

  const riskPass = (s) => {
    const n = s.fl ? s.fl.length : 0;
    if (risk === 'ok') return n === 0;
    if (risk === 'warn') return n === 1;
    if (risk === 'bad') return n >= 2;
    return true;
  };

  const pool = useMemo(
    () =>
      poolBase
        .filter((s) => (sector ? (s.s && s.s !== '—' ? s.s : '未分类') === sector : true))
        .filter(riskPass),
    [poolBase, sector, risk]
  );

  const universe = useMemo(() => {
    const arr = pool.slice().sort(makeCmp(sort, dir));
    return arr.slice(0, pageSize);
  }, [pool, sort, dir, pageSize]);

  const wantKey = useMemo(() => universe.map((s) => s.c).join(','), [universe]);

  useEffect(() => {
    liveRef.current = live;
  }, [live]);

  useEffect(() => {
    const need = wantKey ? wantKey.split(',').filter((c) => !asked.current.has(c)) : [];
    if (!need.length) return;
    need.forEach((c) => asked.current.add(c));
    const id = ++seq.current;
    const first = !Object.keys(liveRef.current).length;
    const isManual = manual.current;
    manual.current = false;
    setBusy(true);
    (async () => {
      const got = {};
      try {
        for (let i = 0; i < need.length; i += BATCH) {
          if (seq.current !== id) return;
          Object.assign(got, await fetchTencent(need.slice(i, i + BATCH)));
        }
        if (seq.current !== id) return;
        if (!Object.keys(got).length) throw new Error('empty');
        const prev = liveRef.current;
        const changed = Object.entries(got).filter(([c, v]) => {
          const o = prev[c];
          return o && (o.p !== v.p || o.chg !== v.chg || o.amt !== v.amt || o.lb !== v.lb || o.avg !== v.avg);
        }).length;
        setLive((p) => ({ ...p, ...got }));
        const any = Object.values(got).find((x) => x.t);
        if (any) setStamp(qtStamp(any.t));
        setStatus('live');
        if (isManual && !first) flash(changed ? `已刷新 ${clock()} · ${changed} 只更新` : `已刷新 ${clock()} · 数据未变`);
      } catch (e6) {
        need.forEach((c) => asked.current.delete(c));
        if (seq.current === id) {
          setStatus('offline');
          flash('刷新失败 · 仍用快照');
        }
      } finally {
        if (seq.current === id) setBusy(false);
      }
    })();
  }, [wantKey, tick]);

  const refresh = () => {
    if (busy) return;
    if (!wantKey) {
      flash('当前没有可刷新的股票');
      return;
    }
    wantKey.split(',').forEach((c) => asked.current.delete(c));
    manual.current = true;
    setTick((t) => t + 1);
  };

  const rows = useMemo(() => {
    const arr = universe.map((s) => {
      const lv = live[s.c];
      const p = lv ? lv.p : s.p0;
      return {
        ...s,
        p,
        chg: lv && isFinite(lv.chg) ? lv.chg : s.chg0,
        lb: lv && isFinite(lv.lb) && lv.lb > 0 ? lv.lb : null,
        amt: lv && lv.amt > 0 ? lv.amt : s.t,
        avg: lv && isFinite(lv.avg) ? lv.avg : null,
        d20: dist(p, s.m20),
        live: !!lv,
      };
    });
    return arr.sort(makeCmp(sort, dir));
  }, [universe, live, sort, dir]);

  const exportPins = () => {
    const txt = pins.join(',');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(
        () => flash('关注列表已复制'),
        () => window.prompt('复制关注列表', txt)
      );
    } else {
      window.prompt('复制关注列表', txt);
    }
  };

  const importPins = () => {
    const v = window.prompt('粘贴关注代码（逗号或空格分隔）', pins.join(','));
    if (v == null) return;
    const codes = (v.match(/\d{6}/g) || []).filter((c, i, a) => a.indexOf(c) === i);
    if (!codes.length) {
      flash('没找到 6 位代码');
      return;
    }
    setPins(codes);
    try {
      localStorage.setItem(PIN_KEY, JSON.stringify(codes));
    } catch (e7) {}
    flash(`已导入 ${codes.length} 只关注`);
  };

  const togglePin = (code) => {
    setPins((prev) => {
      const next = prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code];
      try {
        localStorage.setItem(PIN_KEY, JSON.stringify(next));
      } catch (e8) {}
      return next;
    });
  };

  const selRow = useMemo(() => {
    if (!sel) return null;
    const hit = rows.find((r) => r.c === sel);
    if (hit) return hit;
    const b = base.find((r) => r.c === sel);
    if (!b) return null;
    const lv = live[b.c];
    const p = lv ? lv.p : b.p0;
    return {
      ...b,
      p,
      chg: lv && isFinite(lv.chg) ? lv.chg : b.chg0,
      lb: lv && isFinite(lv.lb) && lv.lb > 0 ? lv.lb : null,
      amt: lv && lv.amt > 0 ? lv.amt : b.t,
      avg: lv && isFinite(lv.avg) ? lv.avg : null,
      d20: dist(p, b.m20),
      live: !!lv,
    };
  }, [sel, rows, base, live]);

  if (selRow) {
    return (
      _jsx(Detail, { s: selRow, pinned: pins.includes(selRow.c), onPin: togglePin, onBack: () => setSel(null), stamp: stamp,} )
    );
  }

  return (
    _jsxs('div', { className: "app", children: [
      _jsxs('div', { className: "bar", children: [
        _jsx('input', {
          className: "search",
          value: q,
          onChange: (e) => setQ(e.target.value),
          placeholder: "搜代码或名称",
          inputMode: "search",}
        )
        , _jsxs('div', { className: "meta", children: [
          _jsxs('span', { children: [
            snap.count, " 只 · 数据 "    , AS_OF_FMT
          ]})
          , _jsxs('span', { className: "metaR", children: [
            _jsx('span', { className: note || status === 'live' ? 'ok' : 'dim', children: 
              busy
                ? '刷新中…'
                : note || (status === 'live' ? `行情 ${stamp}` : status === 'offline' ? '行情未连上' : '连接中…')
            })
            , _jsx('button', { className: "rf", onClick: refresh, disabled: busy, children: 
              busy ? '⟳ 刷新中' : '⟳ 刷新'
            })
          ]})
        ]})
      ]})

      , _jsx('div', { className: "chips", children: 
        PRESETS.map((p) => (
          _jsx('button', {

            className: 'chip' + (preset === p.id ? ' on' : ''),
            title: p.hint || undefined,
            onClick: () => {
              setPreset(p.id);
              setSector('');
              setPageSize(FIRST);
              if (p.id === 'early') {
                setSort('rank');
                setDir('asc');
              } else if (sort === 'rank') {
                setSort('score');
                setDir('desc');
              }
            },
 children: 
            p.label
          }, p.id)
        ))
      })

      , _jsxs('div', { className: "chips risk" , title: "避雷条数筛选：只筛显示，不改排序与评分", children: [
        _jsx('button', {
          className: 'chip sm' + (risk === 'all' ? ' on' : ''),
          onClick: () => {
            setRisk('all');
            setPageSize(FIRST);
          },
 children: "避雷 全部"

        })
        , _jsxs('button', {
          className: 'chip sm' + (risk === 'ok' ? ' on' : ''),
          onClick: () => {
            setRisk('ok');
            setPageSize(FIRST);
          },
 children: ["✅ 无避雷 "
            , _jsx('i', { className: "cn", children: riskCounts.ok})
        ]})
        , _jsxs('button', {
          className: 'chip sm' + (risk === 'warn' ? ' on' : ''),
          onClick: () => {
            setRisk('warn');
            setPageSize(FIRST);
          },
 children: ["⚠️ 1条 "
            , _jsx('i', { className: "cn", children: riskCounts.warn})
        ]})
        , _jsxs('button', {
          className: 'chip sm' + (risk === 'bad' ? ' on' : ''),
          onClick: () => {
            setRisk('bad');
            setPageSize(FIRST);
          },
 children: ["❌ ≥2条 "
            , _jsx('i', { className: "cn", children: riskCounts.bad})
        ]})
      ]})

      , preset === 'pin' ? (
        _jsxs('div', { className: "pinbar", children: [
          _jsx('button', { className: "chip sm" , onClick: exportPins, children: "导出关注"})
          , _jsx('button', { className: "chip sm" , onClick: importPins, children: "导入关注"})
          , _jsxs('span', { className: "pinhint", children: ["共 " , pins.length, " 只 · 存在本机"   ]})
        ]})
      ) : null

      , sectors.length > 1 ? (
        _jsxs('div', { className: "chips sec" , title: "按行业板块筛选（只列当前条件下 ≥3 只的板块）"  , children: [
          _jsx('button', {
            className: 'chip sm' + (!sector ? ' on' : ''),
            onClick: () => {
              setSector('');
              setPageSize(FIRST);
            },
 children: "全部板块"

          })
          , sectors.slice(0, 40).map((e) => (
            _jsxs('button', {

              className: 'chip sm' + (sector === e.name ? ' on' : ''),
              onClick: () => {
                setSector(sector === e.name ? '' : e.name);
                setPageSize(FIRST);
              },
 children: [
              e.name
              , _jsx('i', { className: "cn", children: e.n})
            ]}, e.name)
          ))
        ]})
      ) : null

      , rankSectors.length > 1 ? (
        _jsxs('div', { className: "rankwrap", children: [
          _jsxs('button', { className: "rankh", onClick: () => setShowRank((v) => !v), children: [
            _jsx('span', { children: "🏆 板块涨幅榜" })
            , _jsx('span', { className: "rankh-r", children: showRank ? '收起 ▴' : `全市场 ${rankSectors.length} 个板块 ▾`})
          ]})
          , showRank ? (
            _jsxs('div', { className: "ranklist", children: [
              _jsxs('div', { className: "rankcap", children: ["按板块等权平均涨幅排序 · 大盘广度 "
                   , marketBreadth.up, "/", marketBreadth.tot, "（", marketBreadth.pct.toFixed(0), "%）· 点板块看成分股"
              ]})
              , rankSectors.slice(0, rankAll ? 300 : 15).map((e, i) => (
                _jsxs('button', {

                  className: 'rrow' + (sector === e.name ? ' on' : ''),
                  onClick: () => {
                    setPreset('all');
                    setQ('');
                    setSector(sector === e.name ? '' : e.name);
                    setPageSize(FIRST);
                    setShowRank(false);
                  },
 children: [
                  _jsx('span', { className: 'rk' + (i < 3 ? ' top' : ''), children: i + 1})
                  , _jsx('span', { className: "rn", children: e.name})
                  , _jsx('span', { className: 'ra ' + tone(e.avg), children: pct(e.avg)})
                  , _jsxs('span', { className: "rb", children: [e.up, "/", e.n, "涨"]})
                ]}, e.name)
              ))
              , rankSectors.length > 15 ? (
                _jsx('button', { className: "more", onClick: () => setRankAll((v) => !v), children: 
                  rankAll ? '收起' : `展开全部 ${rankSectors.length} 个板块`
                })
              ) : null
            ]})
          ) : null
        ]})
      ) : null

      , _jsxs('div', { className: "sub", children: [
        _jsxs('span', { className: "count", children: [
          pool.length, " 只 · 前 "    , universe.length
          , activeSector ? ` · 上涨 ${activeSector.up}/${activeSector.n}` : ''
        ]})
        , _jsx('div', { className: "sorts", title: "点一项排序，再点同一项反转方向", children: 
          SORTS.map((s) => (
            _jsxs('button', {

              className: 'sort' + (sort === s.id ? ' on' : ''),
              onClick: () => pickSort(s.id),
 children: [
              s.label
              , sort === s.id ? _jsx('em', { className: "arrow", children: dir === 'asc' ? '↑' : '↓'}) : null
            ]}, s.id)
          ))
        })
      ]})

      , _jsxs('div', { className: "list", children: [
        rows.map((s) => (
          _jsxs('button', { className: "row", onClick: () => setSel(s.c), children: [
            _jsxs('div', { className: "col name" , children: [
              _jsxs('div', { className: "nm", children: [
                pins.includes(s.c) ? _jsx('span', { className: "star", children: "★"}) : null
                , s.n
                , s.fl && s.fl.length ? (
                  _jsxs('span', { className: 'rflag ' + (s.fl.length >= 2 ? 'bad' : 'warn'), children: [
                    s.fl.length >= 2 ? '❌' : '⚠', " 避雷" , s.fl.length
                  ]})
                ) : null
              ]})
              , _jsxs('div', { className: "cd", children: [
                s.c, " · "  , s.s
                , (_nullishCoalesce(s.lb, () => ( s.vr))) != null ? ` · 量比${(_nullishCoalesce(s.lb, () => ( s.vr))).toFixed(2)}` : ''
              ]})
            ]})
            , _jsxs('div', { className: "col price" , children: [
              _jsx('div', { className: 'pv ' + tone(s.chg), children: px(s.p)})
              , _jsx('div', { className: 'cg ' + tone(s.chg), children: pct(s.chg)})
            ]})
            , _jsxs('div', { className: "col pos" , children: [
              _jsxs('div', { className: 'dp ' + tone(s.d20), children: [signed(s.d20), "%"]})
              , _jsx('div', { className: "dg", children: "距月线"})
            ]})
            , _jsx('div', { className: 'col score ' + (preset === 'early' && s.rank != null ? '' : scTone(s.sc.total)), children: 
              preset === 'early' && s.rank != null ? (
                _jsxs(_Fragment, { children: [
                  _jsx('div', { className: "sv", children: s.rank.toFixed(1)})
                  , _jsx('div', { className: "sw", children: "平均名次"})
                ]})
              ) : (
                _jsxs(_Fragment, { children: [
                  _jsx('div', { className: "sv", children: s.sc.total == null ? '—' : s.sc.total.toFixed(0)})
                  , _jsxs('div', { className: "sw", children: ["覆盖 " , s.sc.coverage, "%"]})
                ]})
              )
            })
          ]}, s.c)
        ))
        , !rows.length ? _jsx('div', { className: "empty", children: "这个条件下没有票"}) : null
        , pool.length > universe.length ? (
          _jsxs('button', { className: "more", onClick: () => setPageSize((n) => n + STEP), children: ["再看后面 "
             , Math.min(STEP, pool.length - universe.length), " 只"
          ]})
        ) : null
      ]})

      , _jsxs('div', { className: "foot", children: ["形态排序分（试运行 100 分制）：MA20位置与趋势 30＋量比 25＋60日位置 25＋成交额比 20，缺项按剩余权重归一化。"

        , _jsx('b', { children: "权重未经回测，只当排序参考，不是买入概率。"}), "「早盘口径」＝9:45 选股硬筛的收盘近似（不含 9:45 实时量比）；平均名次＝(距MA20名次＋60日相对强度名次)/2，越小越优先。 均线与形态分按 "

         , AS_OF_FMT, " 收盘算；实时价格不参与评分。避雷标签只做风险提示，不改排序。资金面未接入。"
      ]})
    ]})
  );
}

function Detail({ s, pinned, onPin, onBack, stamp }) {
  const [kl, setKl] = useState(null);
  const [dkl, setDkl] = useState(null);
  const [m60, setM60] = useState(null);
  const [kerr, setKerr] = useState(false);
  const [ktry, setKtry] = useState(0);
  useEffect(() => {
    let on = true;
    setKerr(false);
    fetch('./klines/k' + s.kc + '.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!on) return;
        if (!d) { setKerr(true); return; }
        const e = d[s.c] || d;
        setKl(e.kl || e);
        setDkl(e.dkl || null);
        setM60(e.m60s || null);
      })
      .catch(() => { if (on) setKerr(true); });
    return () => { on = false; };
  }, [s.c, ktry]);
  const mas = [
    { k: 'MA5', v: s.m5 },
    { k: 'MA10', v: s.m10 },
    { k: 'MA20', v: s.m20 },
    { k: 'MA60', v: s.m60 },
  ];
  const pos60 = s.hi > s.lo ? ((s.p - s.lo) / (s.hi - s.lo)) * 100 : 50;
  const sc = s.sc;
  return (
    _jsxs('div', { className: "app", children: [
      _jsxs('div', { className: "dhead", children: [
        _jsx('button', { className: "back", onClick: onBack, children: "‹ 返回"

        })
        , _jsxs('span', { className: "dhead-r", children: [
          IS_WEB ? (
            _jsx('button', {
              className: "pin",
              onClick: () => {
                const url = location.origin + location.pathname + '?c=' + s.c;
                if (navigator.clipboard && navigator.clipboard.writeText) {
                  navigator.clipboard.writeText(url).then(() => alert('链接已复制：' + url), () => window.prompt('复制链接', url));
                } else {
                  window.prompt('复制链接', url);
                }
              },
 children: "分享"

            })
          ) : null
          , _jsx('button', { className: 'pin' + (pinned ? ' on' : ''), onClick: () => onPin(s.c), children: 
            pinned ? '★ 已关注' : '☆ 关注'
          })
        ]})
      ]})

      , _jsxs('div', { className: "dtitle", children: [
        _jsxs('div', { children: [
          _jsx('div', { className: "dn", children: s.n})
          , _jsxs('div', { className: "dc", children: [
            s.c, " · "  , s.s
          ]})
        ]})
        , _jsxs('div', { className: 'dprice ' + tone(s.chg), children: [
          _jsx('div', { className: "dpv", children: px(s.p)})
          , _jsx('div', { className: "dcg", children: pct(s.chg)})
        ]})
      ]})

      , _jsxs('div', { className: "card", children: [
        _jsxs('div', { className: "cardh", children: ["形态排序分 "
           , _jsxs('span', { className: "hint", children: ["覆盖 " , sc.coverage, "% · 不是买入概率"  ]})
        ]})
        , _jsxs('div', { className: 'bigscore ' + scTone(sc.total), children: [
          sc.total == null ? '—' : sc.total.toFixed(1)
          , _jsx('span', { className: "of100", children: " / 100"  })
        ]})
        , _jsx('div', { className: "scbar", children: 
          _jsx('span', { className: 'scfill ' + scTone(sc.total), style: { width: (sc.total || 0) + '%' },} )
        })
        , sc.parts.map((p) => (
          _jsxs('div', { className: "scrow", children: [
            _jsxs('span', { className: "sck", children: [
              p.key, " " , _jsxs('i', { className: "sci", children: [p.w, "分"]})
            ]})
            , _jsx('span', { className: "scn", children: p.note})
            , _jsx('span', { className: 'scv ' + (p.v == null ? 'flat' : ''), children: 
              p.v == null ? '—' : p.v.toFixed(1)
            })
          ]}, p.key)
        ))
        , _jsx('div', { className: "scnote", children: "试运行权重，未经回测；缺项不计入分母。只当排序参考，不是买入概率。"})
      ]})

      , _jsxs('div', { className: "card", children: [
        _jsxs('div', { className: "cardh", children: ["早盘口径 "
           , _jsx('span', { className: "hint", children: "9:45 选股硬筛的收盘近似 · 不含 9:45 实时量比"     })
        ]})
        , s.early ? (
          _jsxs('div', { className: "kv", children: [
            _jsx('span', { children: "判定"})
            , _jsxs('b', { className: "down", children: ["✅ 合格"
               , s.rank != null ? ` · 平均名次 ${s.rank.toFixed(1)}` : ''
            ]})
          ]})
        ) : (
          _jsxs('div', { className: "kv", children: [
            _jsx('span', { children: "判定"})
            , _jsxs('b', { className: "warn", children: ["未过 · "  , (s.earlyMiss || []).join(' / ') || '—']})
          ]})
        )
        , _jsx('div', { className: "scnote", children: "硬筛：价≤50 · 总市值30–200亿 · 涨幅−3~+3% · 距MA20 0~+6% · 5日涨停≤1 · 前2日涨幅−2~+10% · 成交额/20日均额≥0.4 · 强板块(≥3家涨停)内跌超−1%剔除。 平均名次＝(距MA20贴近名次＋60日相对强度名次)/2，越小越优先（同 pick.py）。"


        })
      ]})

      , _jsxs('div', { className: "card", children: [
        _jsxs('div', { className: "cardh", children: ["避雷检查 "
           , _jsx('span', { className: "hint", children: "只做风险提示，不改排序"})
        ]})
        , s.fl && s.fl.length ? (
          s.fl.map((f) => (
            _jsxs('div', { className: "kv", children: [
              _jsx('span', { children: s.fl.length >= 2 ? '❌ 避雷' : '⚠️ 避雷'})
              , _jsx('b', { className: s.fl.length >= 2 ? 'up' : 'warn', children: f})
            ]}, f)
          ))
        ) : (
          _jsxs('div', { className: "kv", children: [
            _jsx('span', { children: "避雷条目"})
            , _jsx('b', { className: "down", children: "✅ 无" })
          ]})
        )
        , s.fw && s.fw.length
          ? s.fw.map((f) => (
              _jsxs('div', { className: "kv", children: [
                _jsx('span', { children: "注意"})
                , _jsx('b', { children: f})
              ]}, f)
            ))
          : null
        , _jsxs('div', { className: "scnote", children: ["按 " , AS_OF_FMT, " 收盘数据：≥2 条 ❌ 不买，1 条 ⚠️ 注意。"       ]})
      ]})

      , _jsxs('div', { className: "card", children: [
        _jsx('div', { className: "cardh", children: "均线位置"})
        , mas.map((m) => {
          const dv = dist(s.p, m.v);
          const w = Math.min(50, Math.abs(dv) * 2.5);
          return (
            _jsxs('div', { className: "marow", children: [
              _jsx('span', { className: "mlab", children: m.k})
              , _jsx('span', { className: "mval", children: px(m.v)})
              , _jsx('span', { className: "mbar", children: 
                _jsx('span', { className: 'mfill ' + tone(dv), style: { width: w + '%', [dv < 0 ? 'right' : 'left']: '50%' },} )
              })
              , _jsxs('span', { className: 'mdv ' + tone(dv), children: [signed(dv), "%"]})
            ]}, m.k)
          );
        })
      ]})

      , _jsxs('div', { className: "card", children: [
        _jsxs('div', { className: "cardh", children: ["60日区间 "
           , _jsxs('span', { className: "hint", children: ["位置 " , pos60.toFixed(0), "%"]})
        ]})
        , _jsxs('div', { className: "range", children: [
          _jsx('span', { className: "rl", children: px(s.lo)})
          , _jsx('span', { className: "rtrack", children: 
            _jsx('span', { className: "rfill", style: { width: Math.max(0, Math.min(100, pos60)) + '%' },} )
          })
          , _jsx('span', { className: "rr", children: px(s.hi)})
        ]})
        , _jsx('div', { className: "rsub", children: "近60日最低到最高，现价落在哪儿"})
      ]})

      , _jsxs('div', { className: "card", children: [
        _jsx('div', { className: "cardh", children: "近60日K线"})
        , kl && kl.length > 10 ? (
          _jsx(KLine, { data: kl, dates: dkl || snap.dates, m60: m60,}, s.c )
        ) : kerr ? (
          _jsx('button', { className: "more", onClick: () => setKtry((t) => t + 1), children: "K线加载失败 · 点此重试"  })
        ) : (
          _jsx(Spark, { data: s.k, up: (_nullishCoalesce(s.c60, () => ( 0))) >= 0,} )
        )
        , _jsxs('div', { className: "rsub", children: ["20日 "
           , pct(s.c20), " · 5日 "   , pct(s.c5), " · 60日 "   , pct(s.c60)
        ]})
      ]})

      , _jsxs('div', { className: "card", children: [
        _jsx('div', { className: "cardh", children: "快照"})
        , _jsxs('div', { className: "kv", children: [
          _jsx('span', { children: s.live ? '今日成交额' : '当日成交额'})
          , _jsx('b', { children: amt(s.amt)})
        ]})
        , _jsxs('div', { className: "kv", children: [
          _jsx('span', { children: "20日均额"})
          , _jsx('b', { children: amt(s.a20raw)})
        ]})
        , _jsxs('div', { className: "kv", children: [
          _jsx('span', { children: "成交额/均额"})
          , _jsx('b', { children: s.a20raw > 0 ? (s.t / s.a20raw).toFixed(2) + ' 倍' : '—'})
        ]})
        , _jsxs('div', { className: "kv", children: [
          _jsx('span', { children: "总市值"})
          , _jsx('b', { children: s.tmv ? s.tmv.toFixed(0) + '亿' : '—'})
        ]})
        , _jsxs('div', { className: "kv", children: [
          _jsx('span', { children: "5日涨停"})
          , _jsx('b', { children: s.lu5 != null ? s.lu5 + ' 次' : '—'})
        ]})
        , _jsxs('div', { className: "kv", children: [
          _jsx('span', { children: "前2日涨幅"})
          , _jsx('b', { children: s.ch2 != null ? signed(s.ch2) + '%' : '—'})
        ]})
        , _jsxs('div', { className: "kv", children: [
          _jsx('span', { children: "60日相对强度"})
          , _jsx('b', { children: s.rel != null ? signed(s.rel) + '%' : '—'})
        ]})
        , _jsxs('div', { className: "kv", children: [
          _jsx('span', { children: "收盘量比"})
          , _jsx('b', { children: s.vr != null ? s.vr.toFixed(2) : '—'})
        ]})
        , s.lb != null ? (
          _jsxs('div', { className: "kv", children: [
            _jsx('span', { children: "实时量比"})
            , _jsx('b', { children: s.lb.toFixed(2)})
          ]})
        ) : null
        , _jsxs('div', { className: "kv", children: [
          _jsx('span', { children: "分时均价"})
          , _jsx('b', { children: s.avg != null ? px(s.avg) : '—'})
        ]})
      ]})

      , _jsxs('div', { className: "foot", children: [
        s.live ? `行情 ${stamp || '实时'}` : '行情未连上，显示快照', " · 均线与形态分按 "   , AS_OF_FMT, " 收盘算 · 避雷标签不改排序 · 资金面未接入"
      ]})
    ]})
  );
}
