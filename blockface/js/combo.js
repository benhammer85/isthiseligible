/* Combination: a seventh letter style, after Josef Albers' idea of a "combination type"
   built from a few basic shapes. Every letter sits on one 10 mm grid, 30 × 50 mm, and is
   made of bars and squares, the round corner (#19), its square twin (#22) and, for the
   diagonal letters, the V (#6) and Slant B (#14). One rule gives it a face: only the
   top-left and bottom-right corners are ever round, so every letter leans the same way.
   Loaded after geometry.js and before extras.js, which adds punctuation and accents. */
(function () {
  'use strict';
  const BF = window.BF;
  if (!BF || !BF.TEMPLATES || !BF.placedPoints) return;
  BF.pieceById = BF.pieceById || Object.fromEntries(BF.PIECES.map((p) => [p.id, p]));
  const P = (piece, x, y, rot = 0, flip = false) => ({ piece, x, y, rot, flip });
  const inside = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };

  // the turn of a 20 × 20 corner piece that fills the three cells of an L, with its
  // outer corner round (#19) or square (#22)
  const CELL = { tl: [5, 5], tr: [15, 5], bl: [5, 15], br: [15, 15] };
  const TIP = { tl: [1.2, 1.2], tr: [18.8, 1.2], bl: [1.2, 18.8], br: [18.8, 18.8] };
  const ARMS = { tl: ['tl', 'tr', 'bl'], tr: ['tl', 'tr', 'br'], bl: ['tl', 'bl', 'br'], br: ['tr', 'bl', 'br'] };
  const turns = {};
  function turnFor(id, k) {
    const key = id + k;
    if (turns[key]) return turns[key];
    for (const rot of [0, 90, 180, 270]) for (const flip of [false, true]) {
      const p = P(id, 0, 0, rot, flip), pts = BF.placedPoints(p), bb = BF.designBounds([p]);
      const at = (x, y) => inside(pts, bb.x + x, bb.y + y);
      if (Object.keys(CELL).every((c) => at(...CELL[c]) === ARMS[k].includes(c)) && (id !== 19 || !at(...TIP[k]))) return (turns[key] = { rot, flip, bb });
    }
    throw new Error('Combination: no turn of #' + id + ' for ' + k);
  }
  const corner = (id) => (c, r, k) => { const t = turnFor(id, k); return P(id, c * 10 - t.bb.x, r * 10 - t.bb.y, t.rot, t.flip); };
  const R = corner(19), K = corner(22);
  const BAR = { 1: 15, 2: 18, 3: 1, 4: 8 };
  const run = (n) => { const o = []; while (n > 0) { const s = n === 5 ? 3 : Math.min(4, n); o.push(s); n -= s; } return o; };
  const V = (c, r, n) => run(n).map((s) => { const p = P(BAR[s], c * 10, r * 10); r += s; return p; });
  const H = (c, r, n) => run(n).map((s) => { const p = P(BAR[s], c * 10, r * 10, 90); c += s; return p; });
  const S = (c, r) => P(15, c * 10, r * 10);
  const f = (...a) => a.flat();

  const O = () => f(R(0, 0, 'tl'), V(2, 0, 3), V(0, 2, 3), R(1, 3, 'br'));
  const L = {
    A: f(R(0, 0, 'tl'), V(2, 0, 5), V(0, 2, 3), S(1, 2)),
    B: f(V(0, 0, 5), K(1, 0, 'tr'), H(1, 2, 2), R(1, 3, 'br')),
    C: f(R(0, 0, 'tl'), S(2, 0), V(0, 2, 2), H(0, 4, 3)),
    D: f(V(0, 0, 5), K(1, 0, 'tr'), S(2, 2), R(1, 3, 'br')),
    E: f(R(0, 0, 'tl'), S(2, 0), V(0, 2, 2), S(1, 2), H(0, 4, 3)),
    F: f(R(0, 0, 'tl'), S(2, 0), V(0, 2, 3), S(1, 2)),
    G: f(R(0, 0, 'tl'), S(2, 0), V(0, 2, 3), S(2, 2), R(1, 3, 'br')),
    H: f(V(0, 0, 5), V(2, 0, 5), S(1, 2)),
    I: f(V(0, 0, 5)),
    J: f(V(2, 0, 3), R(1, 3, 'br'), S(0, 4)),
    K: f(V(0, 0, 5), R(1, 0, 'br'), S(1, 2), R(1, 3, 'tr')),
    L: f(V(0, 0, 4), H(0, 4, 3)),
    M: f(R(0, 0, 'tl'), V(0, 2, 3), V(2, 0, 5), K(3, 0, 'tr'), V(4, 2, 3)),
    N: f(R(0, 0, 'tl'), V(0, 2, 3), S(2, 0), V(2, 1, 4)),
    O: O(),
    P: f(R(0, 0, 'tl'), S(2, 0), R(1, 1, 'br'), V(0, 2, 3)),
    Q: f(O(), S(3, 4)),
    R: f(R(0, 0, 'tl'), S(2, 0), R(1, 1, 'br'), V(0, 2, 3), V(2, 3, 2)),
    S: f(R(0, 0, 'tl'), S(2, 0), H(0, 2, 3), R(1, 3, 'br'), S(0, 4)),
    T: f(H(0, 0, 3), V(1, 1, 4)),
    U: f(V(0, 0, 5), V(2, 0, 3), R(1, 3, 'br')),
    V: f(S(0, 0), S(2, 0), P(6, 0, 10)),
    W: f(S(0, 0), S(2, 0), S(4, 0), P(6, 0, 10), P(6, 20, 10)),
    X: f(P(6, 0, 0), P(6, 0, 10, 180)),
    Y: f(P(6, 0, 0), S(1, 4)),
    Z: f(H(0, 0, 3), P(14, 10, 10), H(0, 4, 3)),
    1: f(S(0, 0), V(1, 0, 5)),
    2: f(H(0, 0, 2), V(2, 0, 3), R(0, 2, 'tl'), H(0, 4, 3)),
    3: f(H(0, 0, 2), V(2, 0, 3), S(1, 2), R(1, 3, 'br'), S(0, 4)),
    4: f(V(0, 0, 3), S(1, 2), V(2, 0, 5)),
    5: f(H(0, 0, 3), V(0, 1, 2), H(1, 2, 2), R(1, 3, 'br'), S(0, 4)),
    6: f(R(0, 0, 'tl'), S(2, 0), V(0, 2, 3), H(1, 2, 2), R(1, 3, 'br')),
    7: f(H(0, 0, 3), P(14, 10, 10)),
    8: f(O(), S(1, 2)),
    9: f(R(0, 0, 'tl'), V(2, 0, 3), H(0, 2, 2), R(1, 3, 'br')),
    0: O(),
  };
  const r2 = (v) => Math.round(v * 100) / 100;
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890') {
    const list = L[ch];
    const b = BF.designBounds(list);
    const pieces = list.map((p) => ({ piece: p.piece, x: r2(p.x - b.x), y: r2(p.y - b.y), rot: p.rot, flip: p.flip ? 1 : 0 }));
    BF.TEMPLATES.push({ style: 'combo', char: String(ch), w: r2(b.w), h: r2(b.h), pieces, unmatched: [], made: 'combination' });
  }
  if (!BF.STYLES.some((s) => s.id === 'combo')) BF.STYLES.push({ id: 'combo', name: 'Combination', height: 50 });
})();
