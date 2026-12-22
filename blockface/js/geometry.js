/* BlockFace geometry: piece transforms, bounds, overlap tests and pass planning.
   All units are millimetres, y points down. A placement is
   {uid, piece, x, y, rot, flip, pass}: the piece outline is flipped horizontally
   inside its own box (if flip), rotated by rot degrees about the origin, then
   shifted so its bounding box starts at (x, y). The same convention is used by
   the TypeBook matcher (tools/match.py). */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});
  const cache = new Map();

  function orient(piece, rot, flip) {
    const key = piece.id + '|' + rot + '|' + (flip ? 1 : 0);
    let hit = cache.get(key);
    if (hit) return hit;
    const a = (rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    let pts = piece.pts.map(([x, y]) => {
      const fx = flip ? piece.w - x : x;
      return [fx * c - y * s, fx * s + y * c];
    });
    let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
    for (const [x, y] of pts) {
      if (x < mx) mx = x; if (y < my) my = y; if (x > Mx) Mx = x; if (y > My) My = y;
    }
    pts = pts.map(([x, y]) => [x - mx, y - my]);
    hit = { pts, w: Mx - mx, h: My - my };
    cache.set(key, hit);
    return hit;
  }

  function placedPoints(p) {
    const o = orient(BF.pieceById[p.piece], p.rot, p.flip);
    return o.pts.map(([x, y]) => [x + p.x, y + p.y]);
  }

  function bounds(p) {
    const o = orient(BF.pieceById[p.piece], p.rot, p.flip);
    return { x: p.x, y: p.y, w: o.w, h: o.h };
  }

  function designBounds(list) {
    if (!list.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of list) {
      const b = bounds(p);
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  function pathD(pts) {
    let d = '';
    for (let i = 0; i < pts.length; i++) d += (i ? 'L' : 'M') + pts[i][0].toFixed(2) + ' ' + pts[i][1].toFixed(2);
    return d + 'Z';
  }

  const snapTo = (v, step) => Math.round(v / step) * step;

  /* Rotate a placement about the centre of its box, keeping it on the snap grid. */
  function rotated(p, newRot, step) {
    const b = bounds(p);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const o = orient(BF.pieceById[p.piece], newRot, p.flip);
    return Object.assign({}, p, { rot: newRot, x: snapTo(cx - o.w / 2, step), y: snapTo(cy - o.h / 2, step) });
  }

  function norm(a) { a = Math.round((((a % 360) + 360) % 360) * 100) / 100; return a >= 360 ? 0 : a; }

  /* Overlap area (mm²) between two placements, by rasterising at 4 px/mm. */
  const ovCanvas = document.createElement('canvas');
  const ovCtx = ovCanvas.getContext('2d', { willReadFrequently: true });
  function overlapArea(a, b) {
    const A = bounds(a), B = bounds(b);
    const x0 = Math.max(A.x, B.x), y0 = Math.max(A.y, B.y);
    const x1 = Math.min(A.x + A.w, B.x + B.w), y1 = Math.min(A.y + A.h, B.y + B.h);
    if (x1 - x0 < 0.6 || y1 - y0 < 0.6) return 0;
    const R = 4, W = Math.ceil((x1 - x0) * R) + 2, H = Math.ceil((y1 - y0) * R) + 2;
    ovCanvas.width = W; ovCanvas.height = H;
    const draw = (p) => {
      const pts = placedPoints(p);
      ovCtx.beginPath();
      pts.forEach(([x, y], i) => (i ? ovCtx.lineTo : ovCtx.moveTo).call(ovCtx, (x - x0) * R + 1, (y - y0) * R + 1));
      ovCtx.closePath(); ovCtx.fill();
    };
    ovCtx.clearRect(0, 0, W, H);
    ovCtx.globalCompositeOperation = 'source-over'; ovCtx.fillStyle = '#000';
    draw(a);
    ovCtx.globalCompositeOperation = 'source-in';
    draw(b);
    ovCtx.globalCompositeOperation = 'source-over';
    const data = ovCtx.getImageData(0, 0, W, H).data;
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 128) n++;
    return n / (R * R);
  }

  /* Pairs of placements that overlap by more than a sliver (stamped edges touch, that's fine). */
  function overlaps(list, minArea = 3) {
    const out = [];
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = overlapArea(list[i], list[j]);
        if (a > minArea) out.push([list[i].uid, list[j].uid, a]);
      }
    return out;
  }

  /* Plan passes: two placements conflict if they use the same physical piece
     or overlap. Greedy colouring, biggest-conflict first. Returns
     {passOf: Map uid->pass (1-based), count}. */
  function planPasses(list, ov) {
    ov = ov || overlaps(list);
    // with more than one kit, each pass can hold that many copies of a piece
    const kits = Math.max(1, BF.kits || 1);
    const adj = new Map(list.map((p) => [p.uid, new Set()]));
    for (const [a, b] of ov) { adj.get(a).add(b); adj.get(b).add(a); }
    const same = new Map(list.map((p) => [p.uid, []]));
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++)
        if (list[i].piece === list[j].piece) { same.get(list[i].uid).push(list[j].uid); same.get(list[j].uid).push(list[i].uid); }
    const deg = (p) => adj.get(p.uid).size + same.get(p.uid).length / kits;
    const order = list.slice().sort((a, b) => deg(b) - deg(a) || a.y - b.y || a.x - b.x);
    const passOf = new Map();
    let count = list.length ? 1 : 0;
    for (const p of order) {
      const used = new Set([...adj.get(p.uid)].map((u) => passOf.get(u)).filter(Boolean));
      const copies = new Map();
      for (const u of same.get(p.uid)) { const k = passOf.get(u); if (k) copies.set(k, (copies.get(k) || 0) + 1); }
      let k = 1; while (used.has(k) || (copies.get(k) || 0) >= kits) k++;
      passOf.set(p.uid, k); count = Math.max(count, k);
    }
    return { passOf, count };
  }

  /* How a set of placements can be stamped with one kit. */
  function feasibility(list) {
    const counts = {};
    for (const p of list) counts[p.piece] = (counts[p.piece] || 0) + 1;
    const repeats = Object.keys(counts).filter((k) => counts[k] > 1).map(Number);
    const ov = overlaps(list);
    const plan = planPasses(list, ov);
    let kind = 'one';
    if (plan.count > 1) kind = plan.count <= 3 ? 'passes' : 'sets';
    return { kind, passes: plan.count, repeats, overlaps: ov, plan };
  }

  /* Mirror (about the vertical line x = cx) and/or rotate (by angle degrees about cx, cy)
     a placed piece, then shift it by dx, dy. Works for any angle: the placed outline is
     transformed and the new box corner read off it, so pieces keep their exact shape. */
  function transformed(p, t) {
    const cx = t.cx || 0, cy = t.cy || 0;
    let pts = placedPoints(p), flip = !!p.flip, rot = p.rot;
    if (t.mirror) { pts = pts.map(([x, y]) => [2 * cx - x, y]); flip = !flip; rot = -rot; }
    if (t.angle) {
      const a = (t.angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      pts = pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
      rot += t.angle;
    }
    let mx = Infinity, my = Infinity;
    for (const [x, y] of pts) { if (x < mx) mx = x; if (y < my) my = y; }
    const r2 = (v) => Math.round(v * 100) / 100;
    return Object.assign({}, p, { rot: norm(rot), flip, x: r2(mx + (t.dx || 0)), y: r2(my + (t.dy || 0)) });
  }

  Object.assign(BF, { transformed, orient, placedPoints, bounds, designBounds, pathD, snapTo, rotated, norm, overlapArea, overlaps, planPasses, feasibility });
})();
