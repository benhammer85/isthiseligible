/* Pattern sheet: fill a sheet of paper with a repeating motif and frame it with a
   border, then print a 1:1 placement guide that numbers every stamping.
   Layout is worked out in plate coordinates (as on the board); the preview shows
   the paper, mirrored when the app's Mirror option is on, as a stamp prints. */
(function () {
  'use strict';
  const BF = window.BF, app = BF.app;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v) => (Math.round(v * 10) / 10).toString();
  const PAPER = { a6: ['A6', 105, 148], a5: ['A5', 148, 210], a4: ['A4', 210, 297], a3: ['A3', 297, 420], letter: ['Letter', 216, 279], sq: ['Square', 200, 200] };
  const MAX = 900; // most pieces we lay out, to keep phones quick

  /* ---------- motifs ---------- */
  let groovy = [];
  function motifOptions(withNone, withSame) {
    groovy = BF.groovy.all({ big: false, waves: 3, repeats: 4 });
    const g = groovy.map((t) => `<option value="g:${t.char}">${esc(t.label)}</option>`).join('');
    const icons = (BF.SHAPES || []).filter((s) => s.cat === 'icons').map((s) => `<option value="s:${s.id}">${esc(s.name)}</option>`).join('');
    const pcs = BF.PIECES.map((p) => `<option value="p:${p.id}">#${p.id} ${esc(p.name)}</option>`).join('');
    return (withNone ? '<option value="none">None</option>' : '') + (withSame ? '<option value="same">Same as the edge</option>' : '') +
      '<option value="board">From the board</option>' +
      `<optgroup label="Wavy">${g}</optgroup>${icons ? `<optgroup label="Icons">${icons}</optgroup>` : ''}<optgroup label="Single pieces">${pcs}</optgroup>`;
  }
  function getMotif(v, turn) {
    let list = [];
    if (v === 'board') list = app.motif();
    else if (v.startsWith('g:')) list = (groovy.find((t) => t.char === v.slice(2)) || { pieces: [] }).pieces;
    else if (v.startsWith('s:')) list = ((BF.SHAPES || []).find((s) => s.id === v.slice(2)) || { pieces: [] }).pieces;
    else if (v.startsWith('p:')) list = [{ piece: +v.slice(2), x: 0, y: 0, rot: 0, flip: false }];
    list = list.map((p, i) => ({ uid: i + 1, piece: p.piece, x: p.x, y: p.y, rot: p.rot || 0, flip: !!p.flip, pass: p.pass || 1, group: p.group || 0 }));
    if (!list.length) return null;
    if (turn) list = list.map((p) => BF.transformed(p, { angle: turn }));
    const b = BF.designBounds(list);
    for (const p of list) { p.x -= b.x; p.y -= b.y; }
    const passes = new Set(list.map((p) => p.pass));
    const plan = BF.planPasses(list);
    return { list, w: b.w, h: b.h, multi: passes.size > 1 || plan.count > 1, plan };
  }

  /* one stamping of motif M with its centre at (cx, cy), turned and/or mirrored */
  function stamp(M, cx, cy, angle, mirror, ink, kind) {
    const mcx = M.w / 2, mcy = M.h / 2;
    const pieces = M.list.map((p) => {
      const q = BF.transformed(p, { mirror, angle, cx: mcx, cy: mcy, dx: cx - mcx, dy: cy - mcy });
      // a motif that needs passes of its own keeps them; otherwise the stamping takes the chosen ink
      const k = M.multi ? M.plan.passOf.get(p.uid) : 0;
      q.pass = M.multi ? ((k - 1) % 3) + 1 : ink;
      q.group = M.multi ? Math.floor((k - 1) / 3) : 0; // past three passes: another round
      q.ink = ink;
      return q;
    });
    return { pieces, cx, cy, kind };
  }
  const rnd = (n) => { let x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  const half = (v) => Math.floor(v * 2 + 1e-6) / 2;

  /* ---------- fill ---------- */
  function fill(M, R, o, inkOf) {
    const out = [];
    const gap = o.gap, turn = o.repeat === 'pinwheel' || o.repeat === 'truchet';
    const sq = Math.max(M.w, M.h);
    const sx = half((turn ? sq : M.w) + gap), sy = half((turn ? sq : M.h) + gap);
    const fw = turn ? sq : M.w, fh = turn ? sq : M.h;
    const Rw = R.x1 - R.x0, Rh = R.y1 - R.y0;
    if (o.repeat === 'mandala') {
      const N = o.count, d = sq;
      const cx = (R.x0 + R.x1) / 2, cy = (R.y0 + R.y1) / 2, lim = Math.min(Rw, Rh) / 2;
      let r = Math.max((d + gap) / (2 * Math.sin(Math.PI / N)), d + gap);
      if (d / 2 <= lim) out.push(stamp(M, cx, cy, 0, false, inkOf(0, 0), 'fill'));
      for (let ring = 1; r + (d * Math.SQRT2) / 2 <= lim + 0.01; ring++) {
        for (let k = 0; k < N; k++) {
          const a = (360 / N) * (k + (ring % 2 ? 0 : 0.5)), rad = (a * Math.PI) / 180;
          out.push(stamp(M, cx + r * Math.sin(rad), cy - r * Math.cos(rad), a, false, inkOf(k, ring), 'fill'));
        }
        r += d + gap;
      }
      return out;
    }
    const brick = o.repeat === 'brick', drop = o.repeat === 'halfdrop';
    const cols = Math.max(0, Math.floor((Rw + gap) / sx - (brick ? 0.5 : 0) + 1e-6));
    const rows = Math.max(0, Math.floor((Rh + gap) / sy - (drop ? 0.5 : 0) + 1e-6));
    const usedW = cols * sx - gap + (brick && rows > 1 ? sx / 2 : 0), usedH = rows * sy - gap + (drop && cols > 1 ? sy / 2 : 0);
    const ox = R.x0 + (Rw - usedW) / 2 + fw / 2, oy = R.y0 + (Rh - usedH) / 2 + fh / 2;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let angle = 0, mirror = false;
      if (o.repeat === 'mirror') { angle = j % 2 ? 180 : 0; mirror = (i + j) % 2 === 1; }
      if (turn) angle = [[0, 270], [90, 180]][i % 2][j % 2];
      if (o.repeat === 'truchet') angle = 90 * Math.floor(rnd(i * 7919 + j * 104729 + o.seed) * 4);
      const cx = ox + i * sx + (brick && j % 2 ? sx / 2 : 0), cy = oy + j * sy + (drop && i % 2 ? sy / 2 : 0);
      out.push(stamp(M, cx, cy, angle, mirror, inkOf(i, j), 'fill'));
    }
    return out;
  }

  /* ---------- border ---------- */
  /* bars along a straight line of length L (rounded down to 10 mm), as stampings */
  function ruleBars(x, y, L, horiz, ink) {
    const out = []; let pos = 0; L = Math.floor(L / 10 + 1e-6) * 10;
    const lens = []; let r = L / 10; while (r > 0) { const s = r === 5 ? 3 : Math.min(4, r); lens.push(s); r -= s; }
    const BAR = { 1: 15, 2: 18, 3: 1, 4: 8 };
    for (const s of lens) {
      const p = horiz ? { piece: BAR[s], x: x + pos, y, rot: s === 1 ? 0 : 90, flip: false, pass: ink } : { piece: BAR[s], x, y: y + pos, rot: 0, flip: false, pass: ink };
      p.ink = ink;
      out.push({ pieces: [p], cx: horiz ? x + pos + s * 5 : x + 5, cy: horiz ? y + 5 : y + pos + s * 5, kind: 'rule' });
      pos += s * 10;
    }
    return out;
  }
  /* a rectangle of ruled bars with outer corner (x0, y0) and size w × h (multiples of 10) */
  function ruleRect(x0, y0, w, h, ink) {
    return ruleBars(x0, y0, w, true, ink).concat(ruleBars(x0 + w - 10, y0 + 10, h - 20, false, ink), ruleBars(x0, y0 + h - 10, w, true, ink).reverse(), ruleBars(x0, y0 + 10, h - 20, false, ink).reverse());
  }
  function border(E, C, box, o, ink) {
    const out = [];
    let slack = 0; // the most extra room left between repeats on any edge, as a share of one repeat
    const cs = C ? Math.max(C.w, C.h) : 0;
    const T = Math.max(E.h, cs);
    const { x0, y0, x1, y1 } = box;
    const corners = [[x0 + T / 2, y0 + T / 2, 0], [x1 - T / 2, y0 + T / 2, 90], [x1 - T / 2, y1 - T / 2, 180], [x0 + T / 2, y1 - T / 2, 270]];
    // edges: clockwise from top-left; each edge's motif faces out
    const edges = [
      { a: x0 + T, b: x1 - T, at: (t) => [t, y0 + T / 2], angle: 0 },
      { a: y0 + T, b: y1 - T, at: (t) => [x1 - T / 2, t], angle: 90 },
      { a: x1 - T, b: x0 + T, at: (t) => [t, y1 - T / 2], angle: 180 },
      { a: y1 - T, b: y0 + T, at: (t) => [x0 + T / 2, t], angle: 270 },
    ];
    edges.forEach((e, k) => {
      if (C) out.push(stamp(C, corners[k][0], corners[k][1], corners[k][2], false, ink, 'corner'));
      const L = Math.abs(e.b - e.a) - (C ? 0 : 0);
      const sp = o.espace;
      const n = Math.max(0, Math.floor((L + sp) / (E.w + sp) + 1e-6));
      if (!n) return;
      const step = L / n, dir = Math.sign(e.b - e.a);
      slack = Math.max(slack, (step - (E.w + sp)) / (E.w + sp));
      for (let i = 0; i < n; i++) {
        const t = e.a + dir * step * (i + 0.5);
        const [cx, cy] = e.at(t);
        const mirror = o.mirrorMid && i >= n / 2;
        out.push(stamp(E, cx, cy, e.angle, mirror, ink, 'edge'));
      }
    });
    return { stamps: out, T, slack };
  }

  /* ---------- the whole sheet ---------- */
  function layout(o) {
    let [, W, H] = PAPER[o.paper];
    if (o.orient === 'land') [W, H] = [H, W];
    const stamps = []; const notes = [];
    const ink = (k) => k;
    let inner = { x0: o.margin, y0: o.margin, x1: W - o.margin, y1: H - o.margin };
    let shift = null, around = null, bstats = null;
    if (o.around === 'design') {
      const d = (o.designItems || app.design.items).slice();
      if (!d.length) notes.push('Nothing on the board to frame yet.');
      else {
        const b = BF.designBounds(d);
        const E = getMotif(o.edge, o.eturn), C = o.corner === 'none' ? null : o.corner === 'same' ? E : getMotif(o.corner);
        const T = E ? Math.max(E.h, C ? Math.max(C.w, C.h) : 0) : 0;
        const rules = o.rules === 'double' ? 2 : o.rules === 'single' ? 1 : 0;
        const band = T + (T ? 5 : 0) + rules * 15;
        // content box rounded up to 10 mm so the rules fit whole bars
        const cw = Math.ceil((b.w + 2 * o.gap) / 10) * 10, ch = Math.ceil((b.h + 2 * o.gap) / 10) * 10;
        W = cw + 2 * (band + o.margin); H = ch + 2 * (band + o.margin);
        inner = { x0: o.margin, y0: o.margin, x1: W - o.margin, y1: H - o.margin };
        const ox = o.margin + band + (cw - b.w) / 2, oy = o.margin + band + (ch - b.h) / 2;
        shift = [b.x - ox, b.y - oy];
        around = d.map((p) => Object.assign({}, p, { x: p.x - b.x + ox, y: p.y - b.y + oy }));
      }
    }
    let R = Object.assign({}, inner);
    if (o.around !== 'off') {
      const E = getMotif(o.edge, o.eturn);
      const C = o.corner === 'none' ? null : o.corner === 'same' ? E : getMotif(o.corner);
      if (E) {
        const bd = border(E, C, inner, o, o.bink);
        stamps.push(...bd.stamps);
        bstats = { slack: bd.slack, eh: E.h, cs: C ? Math.max(C.w, C.h) : 0 };
        R = { x0: inner.x0 + bd.T + 5, y0: inner.y0 + bd.T + 5, x1: inner.x1 - bd.T - 5, y1: inner.y1 - bd.T - 5 };
        if (E.multi || (C && C.multi)) notes.push('The border motif needs passes of its own, so it keeps them instead of one ink.');
      }
      const rules = o.rules === 'double' ? 2 : o.rules === 'single' ? 1 : 0;
      for (let k = 0; k < rules; k++) {
        const w = Math.floor((R.x1 - R.x0) / 10) * 10, h = Math.floor((R.y1 - R.y0) / 10) * 10;
        if (w < 30 || h < 30) break;
        const x0 = R.x0 + ((R.x1 - R.x0) - w) / 2, y0 = R.y0 + ((R.y1 - R.y0) - h) / 2;
        stamps.push(...ruleRect(x0, y0, w, h, o.bink));
        R = { x0: x0 + 10 + 5, y0: y0 + 10 + 5, x1: x0 + w - 15, y1: y0 + h - 15 };
      }
    }
    if (around) stamps.push({ pieces: around, cx: 0, cy: 0, kind: 'design' });
    else if (o.fill !== 'none') {
      const M = getMotif(o.fill);
      if (!M) notes.push('Put something on the board, or pick a motif, to fill the sheet.');
      else {
        const alt = (i, j) => (o.alt === 'rows' ? j : o.alt === 'cols' ? i : o.alt === 'checker' ? i + j : 0) % 2;
        const st = fill(M, R, o, (i, j) => (alt(i, j) ? o.fink2 : o.fink));
        if (!st.length) notes.push('The motif is bigger than the space left inside the border.');
        stamps.push(...st);
        if (M.multi) notes.push('The fill motif needs passes of its own, so it keeps them instead of the chosen inks.');
      }
    }
    let n = 0; const keep = [];
    for (const s of stamps) { n += s.pieces.length; if (n > MAX) { notes.push(`Stopped at ${MAX} pieces: use a bigger motif or gap for a sheet this size.`); break; } keep.push(s); }
    return { W, H, stamps: keep, notes, shift, bstats };
  }

  /* ---------- drawing ---------- */
  const INK = () => app.INKS;
  // a piece's ink: a named ink, a pass ink number, or its pass
  const colOf = (p) => (typeof p.ink === 'string' && app.INK_NAMES[p.ink] ? app.INK_NAMES[p.ink][1] : INK()[(p.ink || p.pass || 1) - 1]);
  let uid = 0;
  /* the inked pieces. fx.joins leaves a hairline of paper where pieces of one ink meet,
     as the real stamp prints; fx.grain speckles the ink like a hand-inked plate */
  function inkBody(all, T, mode, fx) {
    const d = (p) => BF.pathD(T(BF.placedPoints(p)));
    const id = 'sv' + (++uid);
    let defs = '', out = '';
    if (fx.grain) defs += BF.grainFilter(id + 'g', uid % 9);
    const byCol = new Map();
    for (const p of all) { const c = colOf(p); if (!byCol.has(c)) byCol.set(c, []); byCol.get(c).push(p); }
    let k = 0;
    for (const [c, list] of byCol) {
      k++;
      if (fx.joins) {
        // a hairline shows only where pieces of one press meet: a later press (or pass) that
        // overlaps prints over it, as ink over ink does. Presses that overlap no other share a mask.
        const by = new Map();
        for (const p of list) { const key = `${fx.layerOf ? fx.layerOf(p) : 0}:${p.group || 0}:${p.pass || 1}`; if (!by.has(key)) by.set(key, []); by.get(key).push(p); }
        const ls = [...by.values()].map((l) => ({ l, b: BF.designBounds(l) }));
        const hit = (a, c) => Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x) > 0.5 && Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y) > 0.5;
        const sep = ls.filter((a) => ls.some((c) => c !== a && hit(a.b, c.b)));
        const base = ls.filter((a) => !sep.includes(a)).flatMap((a) => a.l);
        const layers = (base.length ? [base] : []).concat(sep.map((a) => a.l));
        const one = (l, mid) => `<mask id="${mid}" maskUnits="userSpaceOnUse" x="-5000" y="-5000" width="10000" height="10000"><g fill="#fff">${l.map((p) => `<path d="${d(p)}"/>`).join('')}</g><g fill="none" stroke="#000" stroke-width=".7">${l.map((p) => `<path d="${d(p)}"/>`).join('')}</g></mask>`;
        if (layers.length < 2) defs += one(list, `${id}m${k}`);
        else {
          layers.forEach((l, j) => { defs += one(l, `${id}m${k}_${j}`); });
          defs += `<mask id="${id}m${k}" maskUnits="userSpaceOnUse" x="-5000" y="-5000" width="10000" height="10000">${layers.map((_, j) => `<rect x="-5000" y="-5000" width="10000" height="10000" fill="#fff" mask="url(#${id}m${k}_${j})"/>`).join('')}</mask>`;
        }
        out += `<g fill="${c}" mask="url(#${id}m${k})" style="mix-blend-mode:multiply">${list.map((p) => `<path d="${d(p)}"/>`).join('')}</g>`;
      } else {
        out += `<g fill="${c}" style="mix-blend-mode:multiply"${mode === 'view' ? ` stroke="${c}" stroke-width=".25"` : ''}>${list.map((p) => `<path d="${d(p)}"/>`).join('')}</g>`;
      }
    }
    if (fx.grain) out = `<g filter="url(#${id}g)">${out}</g>`;
    return (defs ? `<defs>${defs}</defs>` : '') + out;
  }
  function sheetSVG(L, mode, readable, fx) {
    // mode: 'view' (paper with grain), 'export' (crisp, mm sized), 'guide' (outlines, numbers, marks)
    const mir = app.opts.mirror && !readable;
    const T = (pts) => pts.map(([x, y]) => [mir ? L.W - x : x, y]);
    const sz = mode === 'view' ? '' : `width="${fmt(L.W)}mm" height="${fmt(L.H)}mm"`;
    let body = '';
    if (mode === 'guide') {
      let k = 0;
      for (const s of L.stamps) {
        if (s.kind === 'design') continue;
        k++;
        body += s.pieces.map((p) => `<path d="${BF.pathD(T(BF.placedPoints(p)))}" fill="none" stroke="#9a948a" stroke-width=".25" stroke-dasharray="1 .8"/>`).join('');
        const b = BF.designBounds(s.pieces), cx = mir ? L.W - (b.x + b.w / 2) : b.x + b.w / 2, cy = b.y + b.h / 2;
        body += `<path d="M${fmt(cx - 2)} ${fmt(cy)}h4M${fmt(cx)} ${fmt(cy - 2)}v4" stroke="#1d1c19" stroke-width=".2"/><text x="${fmt(cx + 1)}" y="${fmt(cy - 1)}" font-size="2.6" font-family="Archivo,Arial,sans-serif" fill="#1d1c19">${k}</text>`;
      }
      const m = 4;
      body += `<path d="M0 ${m}h${m - 1}M${m} 0v${m - 1}M${L.W} ${m}h${-(m - 1)}M${L.W - m} 0v${m - 1}M0 ${L.H - m}h${m - 1}M${m} ${L.H}v${-(m - 1)}M${L.W} ${L.H - m}h${-(m - 1)}M${L.W - m} ${L.H}v${-(m - 1)}" stroke="#1d1c19" stroke-width=".2"/>`;
      body += `<text x="${L.W / 2}" y="${L.H - 2}" text-anchor="middle" font-size="2.6" font-family="Georgia,serif" font-style="italic" fill="#6e695f">Placement guide, ${fmt(L.W)} × ${fmt(L.H)} mm, ${k} stampings, as printed${mir ? ' (mirror of the plate)' : ''}. Print at 100%.</text>`;
    } else {
      const all = [];
      for (const s of L.stamps) for (const p of s.pieces) all.push(p);
      // which press each piece belongs to, so hairlines show only inside one press
      const press = new Map();
      L.stamps.forEach((s, i) => s.pieces.forEach((p) => press.set(p, s.kind === 'design' && p.press != null ? 'd' + p.press : i)));
      body = inkBody(all, T, mode, Object.assign({}, fx || {}, { layerOf: (p) => press.get(p) }));
      if (mode === 'view') body = `<g opacity=".93">${body}</g>`;
      if (mode === 'view' && $('pb-nums').checked) {
        let k = 0;
        body += L.stamps.filter((s) => s.kind !== 'design').map((s) => {
          const b = BF.designBounds(s.pieces); k++;
          const cx = mir ? L.W - (b.x + b.w / 2) : b.x + b.w / 2;
          return `<text class="pb-num" x="${fmt(cx)}" y="${fmt(b.y + b.h / 2)}">${k}</text>`;
        }).join('');
      }
    }
    const bg = mode === 'view' ? `<rect width="${L.W}" height="${L.H}" fill="#fbfaf6"/><rect width="${L.W}" height="${L.H}" fill="url(#pbgrain)" opacity=".5"/>` : `<rect width="${L.W}" height="${L.H}" fill="#fff"/>`;
    const defs = mode === 'view' ? `<defs><filter id="pbg"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="2"/><feColorMatrix values="0 0 0 0 .3 0 0 0 0 .27 0 0 0 0 .22 0 0 0 .12 0"/></filter><pattern id="pbgrain" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" filter="url(#pbg)"/></pattern></defs>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" ${sz} viewBox="0 0 ${fmt(L.W)} ${fmt(L.H)}">${defs}${bg}${body}</svg>`;
  }

  /* ---------- UI ---------- */
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* no storage */ } } };
  const IDS = ['paper', 'orient', 'margin', 'fill', 'repeat', 'seed', 'gap', 'count', 'fink', 'alt', 'fink2', 'around', 'edge', 'eturn', 'espace', 'corner', 'mirrorMid', 'rules', 'bink'];
  const el = (k) => $('pb-' + k);
  const DEF = { paper: 'a4', orient: 'port', margin: 15, fill: 'p:20', repeat: 'truchet', seed: 1, gap: 0, count: 8, fink: 2, alt: 'none', fink2: 1, around: 'paper', edge: 'p:9', eturn: 90, espace: 0, corner: 'g:ringsmall', mirrorMid: false, rules: 'single', bink: 1 };
  let o = Object.assign({}, DEF, store.get('bf.sheet', {}));
  let last = null, lastSVG = '';
  function read() {
    for (const k of IDS) { const e = el(k); o[k] = e.type === 'checkbox' ? e.checked : /^(margin|gap|count|fink|fink2|bink|eturn|espace|seed)$/.test(k) ? +e.value : e.value; }
    store.set('bf.sheet', o);
  }
  function write() {
    for (const k of IDS) { const e = el(k); if (e.type === 'checkbox') e.checked = !!o[k]; else { e.value = String(o[k]); if (e.value !== String(o[k]) && e.options.length) e.selectedIndex = 0; } }
  }
  function render() {
    read();
    el('count').closest('label').hidden = o.repeat !== 'mandala';
    el('seed').closest('label').hidden = o.repeat !== 'truchet';
    el('fink2').closest('label').hidden = o.alt === 'none';
    for (const id of ['edge', 'eturn', 'espace', 'corner', 'mirrorMid', 'rules', 'bink']) el(id).closest('label').hidden = o.around === 'off';
    if (o.around === 'design') for (const id of ['fill', 'repeat', 'seed', 'count', 'fink', 'alt', 'fink2']) el(id).closest('label').hidden = true;
    else el('fill').closest('label').hidden = el('repeat').closest('label').hidden = el('fink').closest('label').hidden = el('alt').closest('label').hidden = false;
    el('paper').closest('label').hidden = el('orient').closest('label').hidden = o.around === 'design';
    const L = layout(o); last = L;
    $('pb-sheet').setAttribute('viewBox', `0 0 ${fmt(L.W)} ${fmt(L.H)}`);
    $('pb-sheet').innerHTML = sheetSVG(L, 'view').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    $('pb-sheet').style.aspectRatio = `${L.W} / ${L.H}`;
    const stampings = L.stamps.filter((s) => s.kind !== 'design').length;
    const pieces = L.stamps.reduce((n, s) => n + (s.kind === 'design' ? 0 : s.pieces.length), 0);
    const kinds = {}; for (const s of L.stamps) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
    const part = [kinds.fill && `${kinds.fill} in the fill`, kinds.edge && `${kinds.edge} along the edges`, kinds.corner && `${kinds.corner} corners`, kinds.rule && `${kinds.rule} bars in the rules`].filter(Boolean).join(', ');
    $('pb-sum').textContent = `${fmt(L.W)} × ${fmt(L.H)} mm · ${stampings} stampings, ${pieces} pieces`;
    $('pb-info').innerHTML = `<p>${stampings ? esc(part) + '.' : 'Nothing to stamp yet.'} Each stamping is one press of the motif, so the kit only ever needs the pieces of one motif.</p>${L.notes.map((n) => `<p>${esc(n)}</p>`).join('')}`;
  }
  function open() {
    const html = motifOptions(true, false);
    el('fill').innerHTML = html; el('edge').innerHTML = motifOptions(false, false); el('corner').innerHTML = motifOptions(true, true);
    if (!app.design.items.length && o.fill === 'board') o.fill = DEF.fill;
    write();
    app.closeSheets();
    $('pb').hidden = false; $('toast').classList.remove('on');
    render();
  }
  function close() { $('pb').hidden = true; }

  function exportSheet(kind) {
    if (!last || !last.stamps.length) return app.toast('Nothing to export yet');
    const svg = sheetSVG(last, kind === 'guide' ? 'guide' : 'export');
    lastSVG = svg;
    const text = '<?xml version="1.0" encoding="UTF-8"?>\n' + svg;
    const blob = new Blob([text], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    if (kind === 'png') {
      const ppm = 300 / 25.4, c = document.createElement('canvas');
      c.width = Math.round(last.W * ppm); c.height = Math.round(last.H * ppm);
      const img = new Image();
      img.onload = async () => {
        const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, c.width, c.height);
        const raw = await new Promise((r) => c.toBlob(r, 'image/png'));
        const png = BF.withPhys(new Uint8Array(await raw.arrayBuffer()), Math.round(ppm * 1000));
        close(); app.showExport(`Sheet PNG · ${fmt(last.W)} × ${fmt(last.H)} mm at 300 dpi`, png, 'png', null, URL.createObjectURL(png));
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/width="[^"]*mm" height="[^"]*mm"/, `width="${c.width}" height="${c.height}"`));
      return;
    }
    close();
    app.showExport(kind === 'guide' ? `Placement guide · ${fmt(last.W)} × ${fmt(last.H)} mm` : `Sheet SVG · ${fmt(last.W)} × ${fmt(last.H)} mm`, blob, 'svg', kind === 'guide' ? null : text, url);
    if (kind === 'guide') {
      const b = document.createElement('button'); b.textContent = 'Print at 100%'; b.className = 'primary';
      b.onclick = () => printSVG(svg, last.W, last.H);
      document.querySelector('#ex-body .row').prepend(b);
      document.querySelector('#ex-body .note').textContent = 'Print this at 100% (no "fit to page"). Each cross marks the centre of a stamping, numbered in order, with a dashed outline of where the ink lands. Lay it under thin paper on a window or light box, or mark the crosses through onto your sheet.';
    }
  }
  function printSVG(svg, W, H) {
    let host = $('print-host');
    if (!host) { host = document.createElement('div'); host.id = 'print-host'; document.body.appendChild(host); }
    host.innerHTML = `<style>@page{size:${fmt(W)}mm ${fmt(H)}mm;margin:0}</style>` + svg;
    setTimeout(() => window.print(), 50);
  }
  function place() {
    if (!last || !last.stamps.length) return app.toast('Nothing to place yet');
    const st = last.stamps.filter((s) => s.kind !== 'design');
    let dx, dy;
    if (last.shift) [dx, dy] = last.shift;
    else {
      const b = BF.designBounds(app.design.items);
      dx = b ? Math.ceil((b.x + b.w + 20) / 10) * 10 : 0; dy = b ? Math.floor(b.y / 10) * 10 : 0;
    }
    const moved = st.map((s) => ({ pieces: s.pieces.map((p) => Object.assign({}, p, { x: Math.round((p.x + dx) * 100) / 100, y: Math.round((p.y + dy) * 100) / 100 })) }));
    close();
    app.addStampings(moved);
    app.toast(`Sheet placed: ${moved.length} stampings`);
  }

  /* a random border: edge motif, turn, spacing, corners, rules and ink, tried until it
     leaves a fair share of the sheet for the fill and actually fits */
  /* motif values for borders, without the UI */
  function borderChoices() {
    groovy = BF.groovy.all({ big: false, waves: 3, repeats: 4 });
    return groovy.map((t) => 'g:' + t.char).concat((BF.SHAPES || []).filter((x) => x.cat === 'icons').map((x) => 's:' + x.id), BF.PIECES.map((p) => 'p:' + p.id));
  }
  /* Is a border tidy? No two stampings overlap (touching is fine), the repeats sit evenly
     (little spare room between them), and the corners are in scale with the edge. */
  function borderOK(r, minEdges) {
    const L = layout(Object.assign({}, r, { fill: 'none' }));
    const bs = L.stamps.filter((st) => st.kind === 'edge' || st.kind === 'corner' || st.kind === 'rule');
    if (bs.filter((st) => st.kind === 'edge').length < (minEdges || 8)) return false;
    const S = L.bstats;
    if (!S || S.slack > 0.35) return false;
    if (S.cs && (S.cs < S.eh * 0.9 || S.cs > S.eh * 2.2)) return false;
    const boxes = bs.map((st) => BF.designBounds(st.pieces));
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5) continue;
        for (const p of bs[i].pieces) for (const q of bs[j].pieces) if (BF.overlapArea(p, q) > 2) return false;
      }
    }
    return true;
  }
  /* a random border on top of base options: edge motif, turn, spacing, corners, rules and
     ink. Corners mostly come from the edge's own family. Candidates are tried until a
     few pass borderOK, and one of those is picked. */
  function randomBorder(base, minEdges) {
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const edges = borderChoices();
    // corner motifs that are about as wide as they are tall, so they sit square in the corner
    const squareish = () => edges.filter((v) => { const M = getMotif(v); return M && Math.abs(M.w - M.h) <= 0.2 * Math.max(M.w, M.h); });
    const before = JSON.stringify(base);
    const good = []; let fallback = null;
    for (let tries = 0; tries < 90 && good.length < 4; tries++) {
      const r = Object.assign({}, base);
      if (r.around === 'off') r.around = 'paper';
      r.edge = pick(edges); r.eturn = pick([0, 90, 180, 270]);
      r.espace = pick([0, 0, 0, 5, 10]);
      const u = Math.random();
      r.corner = u < 0.45 ? 'same' : u < 0.65 ? 'none' : pick(squareish());
      r.mirrorMid = Math.random() < 0.3;
      r.rules = pick(['none', 'single', 'single', 'double']);
      r.bink = pick([1, 2, 3]);
      const E = getMotif(r.edge, r.eturn);
      if (!E || E.h > 45 || E.w > 70 || JSON.stringify(r) === before) continue;
      if (!fallback && layout(Object.assign({}, r, { fill: 'none' })).stamps.filter((st) => st.kind === 'edge').length >= (minEdges || 8)) fallback = r;
      if (borderOK(r, minEdges)) good.push(r);
    }
    return good.length ? pick(good) : fallback || Object.assign({}, base);
  }
  const past = [];
  const keep = () => { past.push(Object.assign({}, o)); if (past.length > 40) past.shift(); $('pb-back').disabled = false; };
  function shuffleBorder() {
    keep();
    o = randomBorder(o);
    write(); render();
  }
  /* a whole new sheet: motif, repeat, inks and border */
  function surprise() {
    keep();
    const pickOpt = (k, skip) => { const v = [...el(k).options].map((x) => x.value).filter((v) => !skip || !skip.test(v)); return v[Math.floor(Math.random() * v.length)]; };
    // try until the fill has a good number of stampings (a big motif can leave the sheet empty)
    let best = null, bestN = -1;
    for (let t = 0; t < 12; t++) {
      const r = Object.assign({}, o, { around: o.around === 'design' ? 'design' : 'paper' });
      r.fill = pickOpt('fill', /^(board|none|s:)/) || r.fill;
      r.repeat = pickOpt('repeat'); r.seed = 1 + Math.floor(Math.random() * 8);
      r.gap = [0, 0, 5, 10][Math.floor(Math.random() * 4)];
      r.fink = 1 + Math.floor(Math.random() * 3); r.alt = pickOpt('alt'); r.fink2 = 1 + ((r.fink + Math.floor(Math.random() * 2)) % 3);
      const c = randomBorder(r, 2);
      if (c.around === 'design') { best = c; break; }
      const n = layout(c).stamps.filter((x) => !['edge', 'corner', 'rule'].includes(x.kind)).length;
      if (n > bestN) { best = c; bestN = n; }
      if (n >= 6) break;
    }
    o = best;
    write(); render();
  }
  $('pb-shuffle').onclick = shuffleBorder;
  $('pb-surprise').onclick = surprise;
  $('pb-back').onclick = () => { if (!past.length) return; o = past.pop(); $('pb-back').disabled = !past.length; write(); render(); };
  document.addEventListener('change', (e) => { if (e.target.closest && e.target.closest('#pb-ctl')) render(); });
  $('pb-nums').onchange = render;
  $('btn-sheet').onclick = open;
  $('pb-open').onclick = open;
  $('pb-close').onclick = close;
  $('pb-guide').onclick = () => exportSheet('guide');
  $('pb-png').onclick = () => exportSheet('png');
  $('pb-svg').onclick = () => exportSheet('svg');
  $('pb-place').onclick = place;
  $('pb-reset').onclick = () => { o = Object.assign({}, DEF); write(); render(); };
  document.addEventListener('keydown', (e) => { if (!$('pb').hidden && e.key === 'Escape') close(); });
  BF.sheet = { colOf, inkBody, shuffleBorder, surprise, borderOK, randomBorder, sheetSVG, DEF, open, close, layout, render, get last() { return last; }, get lastSVG() { return lastSVG; }, get opts() { return o; } };
})();
