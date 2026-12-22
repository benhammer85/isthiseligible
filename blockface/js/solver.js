/* "Fill this shape": find kit pieces that cover a target silhouette.
   The target is a raster at RES mm per cell. Every piece in every useful
   orientation is rasterised once, then a greedy search places the piece
   that covers the most uncovered target while spilling least outside it,
   until nothing worthwhile fits. Positions are on the 5 mm grid. */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});
  const RES = 2.5;            // mm per raster cell
  const STEP = 5 / RES;       // 5 mm grid in cells
  let shapes = null;          // oriented piece masks, built on first use

  function rasterPoly(pts, w, h) {
    const W = Math.ceil(w / RES - 0.05), H = Math.ceil(h / RES - 0.05);
    const S = 8; // supersampling
    const c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#000'; ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, (x / RES) * S, (y / RES) * S));
    ctx.closePath(); ctx.fill();
    const d = ctx.getImageData(0, 0, W * S, H * S).data;
    const cells = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let n = 0;
        for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) if (d[((y * S + yy) * W * S + x * S + xx) * 4 + 3] > 127) n++;
        if (n * 2 >= S * S) cells.push([x, y]);
      }
    return { W, H, cells };
  }

  function buildShapes() {
    shapes = [];
    for (const pc of BF.PIECES) {
      const seen = new Set();
      for (const rot of pc.angles) for (const flip of [false, true]) {
        const o = BF.orient(pc, rot, flip);
        const r = rasterPoly(o.pts, o.w, o.h);
        const key = r.W + 'x' + r.H + ':' + r.cells.map((c) => c.join(',')).join(';');
        if (seen.has(key) || !r.cells.length) continue;
        seen.add(key);
        shapes.push({ piece: pc.id, rot, flip, w: o.w, h: o.h, W: r.W, H: r.H, cells: r.cells, area: r.cells.length });
      }
    }
  }

  /* Row masks: bit b of a shape row is cell x+b; for a map, win[y*W+x] holds cells x..x+31 of row y. */
  function rowMasks(s) {
    const rows = new Uint32Array(s.H);
    for (const [x, y] of s.cells) rows[y] |= 1 << x;
    return rows;
  }
  function windows(map, W, H, out) {
    for (let y = 0; y < H; y++) { let v = 0; for (let x = W - 1; x >= 0; x--) { v = ((v << 1) | map[y * W + x]) >>> 0; out[y * W + x] = v; } }
    return out;
  }
  const pop = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0xf0f0f0f) * 0x1010101) >>> 24; };

  /* target: {W, H, data: Uint8Array(W*H)} at RES; opts.maxUses: copies per piece (1 = one kit).
     Scores with bit masks (32 cells per word) and skips any position whose box holds too little
     uncovered target to pass the 45% test: the same answer as checking every cell, much faster. */
  function solve(target, opts = {}) {
    if (!shapes) buildShapes();
    for (const s of shapes) if (!s.rows) s.rows = rowMasks(s);
    const maxUses = opts.maxUses || 1;
    const spillW = opts.spill ?? 3, overW = opts.over ?? 1.2;
    const { W, H, data } = target;
    const covered = new Uint8Array(W * H), free = new Uint8Array(W * H);
    const dataWin = windows(data, W, H, new Uint32Array(W * H)), freeWin = new Uint32Array(W * H);
    const sat = new Int32Array((W + 1) * (H + 1));
    const uses = new Map();
    const placed = [];
    for (let iter = 0; iter < (opts.maxPieces || 60); iter++) {
      for (let i = 0; i < W * H; i++) free[i] = data[i] && !covered[i] ? 1 : 0;
      windows(free, W, H, freeWin);
      for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += free[y * W + x]; sat[(y + 1) * (W + 1) + x + 1] = sat[y * (W + 1) + x + 1] + row; } }
      const freeIn = (x0, y0, w, h) => { const x1 = Math.min(W, x0 + w), y1 = Math.min(H, y0 + h); return sat[y1 * (W + 1) + x1] - sat[y0 * (W + 1) + x1] - sat[y1 * (W + 1) + x0] + sat[y0 * (W + 1) + x0]; };
      let best = null, bestScore = 0;
      for (const s of shapes) {
        if ((uses.get(s.piece) || 0) >= maxUses) continue;
        if (opts.square && s.rot % 90) continue;
        if (opts.only && !opts.only.has(s.piece)) continue;
        if (s.W > W + 1 || s.H > H + 1) continue;
        const need = 0.45 * s.area, rows = s.rows;
        const xs = positions(W, s.W), ys = positions(H, s.H);
        for (const y0 of ys) for (const x0 of xs) {
          if (freeIn(x0, y0, s.W, s.H) < need) continue;
          let gain = 0, inData = 0;
          for (let r = 0; r < s.H; r++) {
            const y = y0 + r; if (y >= H) break;
            const m = rows[r]; if (!m) continue;
            gain += pop(freeWin[y * W + x0] & m); inData += pop(dataWin[y * W + x0] & m);
          }
          if (gain < need) continue;
          const spill = s.area - inData, over = inData - gain;
          const score = (gain - spillW * spill - overW * over) * (s.rot % 90 ? 0.9 : 1);
          if (score > bestScore + 1e-9 && score > 0.4 * s.area) { bestScore = score; best = { s, x0, y0 }; }
        }
      }
      if (!best) break;
      const { s, x0, y0 } = best;
      for (const [dx, dy] of s.cells) { const x = x0 + dx, y = y0 + dy; if (x >= 0 && y >= 0 && x < W && y < H) covered[y * W + x] = 1; }
      uses.set(s.piece, (uses.get(s.piece) || 0) + 1);
      placed.push({ piece: s.piece, rot: s.rot, flip: s.flip, x: x0 * RES, y: y0 * RES });
    }
    let tot = 0, cov = 0;
    for (let i = 0; i < data.length; i++) if (data[i]) { tot++; if (covered[i]) cov++; }
    return { pieces: placed, coverage: tot ? cov / tot : 0 };
  }
  function positions(N, n) {
    const out = [];
    for (let p = 0; p <= N - n; p += STEP) out.push(p);
    if (N - n >= 0 && out[out.length - 1] !== N - n && (N - n) % 1 === 0) out.push(N - n);
    if (!out.length) out.push(0);
    return out;
  }

  /* Best of a few weightings: the one with good coverage and the fewest pieces. */
  function solveBest(target, opts = {}) {
    let best = null;
    for (const spill of opts.fast ? [3] : [3, 1.5]) for (const over of opts.fast ? [1.2, 0.4] : [3, 1.2, 0.4]) {
      const r = solve(target, Object.assign({}, opts, { spill, over }));
      const list = r.pieces.map((q, i) => ({ uid: i + 1, ...q }));
      const passes = list.length ? BF.feasibility(list).passes : 1;
      const score = r.coverage - r.pieces.length * 0.004 - (passes - 1) * 0.03;
      if (!best || score > best.score) best = Object.assign(r, { score });
    }
    return best;
  }

  /* Rasterise anything drawable on a canvas: draw(ctx) at 1 unit = 1 mm into a box w × h mm. */
  function targetFrom(w, h, draw, ink) {
    ink = ink || ((r, g, b, a) => a > 127);
    const S = 8; // px per cell for supersampling
    const W = Math.round(w / RES), H = Math.round(h / RES);
    const c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.scale(S / RES, S / RES);
    draw(ctx);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const data = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let n = 0;
        for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) { const o = ((y * S + yy) * c.width + x * S + xx) * 4; if (ink(d[o], d[o + 1], d[o + 2], d[o + 3])) n++; }
        data[y * W + x] = n * 2 >= S * S ? 1 : 0;
      }
    return { W, H, data };
  }
  function targetFromPath(w, h, d, holes) {
    return targetFrom(w, h, (ctx) => {
      ctx.fillStyle = '#000'; ctx.fill(new Path2D(d));
      if (holes) { ctx.globalCompositeOperation = 'destination-out'; ctx.fill(new Path2D(holes)); ctx.globalCompositeOperation = 'source-over'; }
    });
  }
  /* Fill with one kit if that covers the shape well, otherwise allow reusing pieces in later passes. */
  function fillShape(target, opts = {}) {
    const one = solveBest(target, Object.assign({}, opts, { maxUses: 1 }));
    if (one.coverage >= 0.92 || opts.oneKit) return one;
    const more = solveBest(target, Object.assign({}, opts, { maxUses: 3 }));
    return more.coverage > one.coverage + 0.04 ? more : one;
  }
  /* A character or emoji, scaled so its ink is `height` mm tall. */
  function targetFromText(text, height, mode) {
    const probe = document.createElement('canvas').getContext('2d');
    const font = (px) => `700 ${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",system-ui,sans-serif`;
    probe.font = font(100);
    const m = probe.measureText(text);
    const inkH = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) || 100;
    const inkW = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) || m.width || 100;
    const k = height / inkH;
    const w = Math.ceil((inkW * k) / 5) * 5, h = Math.ceil(height / 5) * 5;
    const t = targetFrom(w, h, (ctx) => {
      ctx.font = font(100 * k); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#000';
      ctx.fillText(text, m.actualBoundingBoxLeft * k, m.actualBoundingBoxAscent * k);
    }, mode === 'dark' ? (r, g, b, a) => a > 127 && 0.299 * r + 0.587 * g + 0.114 * b < 110 : null);
    t.w = w; t.h = h;
    return t;
  }
  function targetFromCells(cols, rows, on, cell) {
    const k = cell / RES, W = cols * k, H = rows * k, data = new Uint8Array(W * H);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (on[r * cols + c])
      for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) data[(r * k + y) * W + c * k + x] = 1;
    return { W, H, data };
  }

  BF.solver = { RES, solve, solveBest, fillShape, targetFrom, targetFromPath, targetFromText, targetFromCells };
})();
