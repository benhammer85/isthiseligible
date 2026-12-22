/* Wavy and groovy forms built from the kit's round pieces, made by rule rather than
   traced. The half rings chain into a snake: each one's end meets the next one's
   end on the same 10 mm band, so a column of them is a continuous wavy stroke.
   Small uses #9 (radius 5 to 15, a wave every 20 mm), large uses #12 (radius 10
   to 20, a wave every 30 mm). Every generator returns a template like the
   TypeBook ones: {style, char, label, w, h, pieces:[{piece,x,y,rot,flip}]}. */
(function () {
  'use strict';
  const BF = window.BF;
  const P = (piece, x, y, rot = 0, flip = false) => ({ piece, x, y, rot, flip });

  function norm0(list) {
    const b = BF.designBounds(list);
    return list.map((p) => Object.assign({}, p, { x: Math.round((p.x - b.x) * 100) / 100, y: Math.round((p.y - b.y) * 100) / 100 }));
  }
  function tpl(id, label, pieces) {
    pieces = norm0(pieces);
    const b = BF.designBounds(pieces);
    return { style: 'groovy', char: id, label, w: b.w, h: b.h, pieces };
  }

  /* one half ring of the snake: k-th piece, phase 0 starts bulging left */
  function half(big, k, phase, x0, y0) {
    const left = (k + phase) % 2 === 0;
    if (big) return left ? P(12, x0, y0 + 30 * k, 0, true) : P(12, x0 + 20, y0 + 30 * k);
    return left ? P(9, x0, y0 + 20 * k) : P(9, x0 + 15, y0 + 20 * k, 0, true);
  }
  const snake = (n, big, phase = 0, x0 = 0, y0 = 0) => [...Array(n)].map((_, k) => half(big, k, phase, x0, y0));

  /* horizontal bars of length L (mm) starting at x, made from pieces not used yet where possible */
  const BAR = { 10: [[15]], 20: [[18], [15, 15]], 30: [[1], [18, 15]], 40: [[8], [1, 15], [18, 18]], 50: [[8, 15], [1, 18]], 60: [[8, 18], [1, 1]] };
  function bar(x, y, L, used) {
    const opts = BAR[L] || [[15]];
    const pick = opts.find((o) => o.every((id) => !used.has(id))) || opts[0];
    const out = [];
    for (const id of pick) {
      const len = Math.round(BF.pieceById[id].h / 10) * 10;
      out.push(P(id, x, y, 90)); used.add(id); x += len;
    }
    return out;
  }

  function wavyO(n, big) {
    const pitch = big ? 30 : 20, col = big ? 40 : 30, end = big ? 20 : 15;
    const gap = n > 1 ? 10 : 0;
    const X0 = n > 1 ? col + gap : end + (big ? 0 : 5);      // left edge of the right-hand column
    const right = n > 1 ? snake(n, big, 1, X0) : [big ? P(12, X0 + 20, 0) : P(9, X0 + 15, 0, 0, true)];
    const list = snake(n, big, 0).concat(right);
    const used = new Set(list.map((p) => p.piece));
    const yb = pitch * (n - 1) + (big ? 30 : 20);
    return list.concat(bar(end, 0, X0, used), bar(end, yb, X0, used));
  }
  function wavyC(n, big) {
    const pitch = big ? 30 : 20, end = big ? 20 : 15;
    const list = snake(n, big, 0); const used = new Set(list.map((p) => p.piece));
    const yb = pitch * (n - 1) + (big ? 30 : 20);
    return list.concat(bar(end, 0, big ? 30 : 20, used), bar(end, yb, big ? 30 : 20, used));
  }
  function wavyS(big) {
    if (big) return [P(12, 0, 0, 0, true), P(12, 20, 30), P(18, 20, 0, 90), P(18, 0, 60, 90)];
    return [P(9, 0, 0), P(9, 15, 20, 0, true), P(15, 15, 0), P(15, 5, 40)];
  }
  function ring(big) { return big ? [P(12, 0, 0, 0, true), P(12, 20, 0)] : [P(9, 0, 0), P(9, 15, 0, 0, true)]; }
  /* a horizontal wave: the vertical snake turned on its side */
  function wave(n, big) { return snake(n, big).map((p) => BF.transformed(p, { angle: -90 })); }
  function zigzag(n) { return [...Array(n)].map((_, k) => P(k % 2 ? 14 : 7, 10 * k, 0)); }
  function arcade(n) { return [...Array(n)].map((_, k) => P(24, 40 * k, 0)); }
  /* copies of a piece around a centre: rays start r0 mm out, pointing outward */
  function radial(count, r0, pick, centre) {
    const out = [];
    for (let k = 0; k < count; k++) {
      const id = pick(k), pc = BF.pieceById[id];
      const p = P(id, -pc.w / 2, -(r0 + pc.h));
      out.push(BF.transformed(p, { angle: (360 / count) * k }));
    }
    return out.concat(centre || []);
  }
  /* four arches around a square, joined by squares at the corners */
  function quatrefoil() {
    const out = [];
    for (let k = 0; k < 4; k++) out.push(BF.transformed(P(9, -15, -30, 90), { angle: 90 * k }));
    for (const [x, y] of [[5, -15], [5, 5], [-15, 5], [-15, -15]]) out.push(P(15, x, y));
    return out;
  }
  const centreRing = () => ring(false).map((p) => Object.assign({}, p, { x: p.x - 15, y: p.y - 15 }));

  function all(o) {
    const n = o.waves, big = o.big, len = o.repeats, sz = big ? 'large' : 'small';
    const items = [
      tpl(`O${n}${sz}`, `Wavy O, ${n === 1 ? 'smooth' : n + ' waves'}`, wavyO(n, big)),
      tpl(`C${n}${sz}`, `Wavy C, ${n === 1 ? 'smooth' : n + ' waves'}`, wavyC(n, big)),
      tpl(`S${sz}`, 'Groovy S', wavyS(big)),
      tpl(`I${n}${sz}`, 'Wavy line, upright', snake(Math.max(2, n), big)),
      tpl(`ring${sz}`, big ? 'Ring, 40 mm' : 'Ring, 30 mm', ring(big)),
      tpl(`wave${len}${sz}`, `Wave border, ${len} curves`, wave(len, big)),
      tpl(`zig${len}`, `Zigzag border, ${len} strokes`, zigzag(len)),
      tpl(`arc${Math.ceil(len / 2)}`, `Arcade border, ${Math.ceil(len / 2)} arches`, arcade(Math.ceil(len / 2))),
      tpl('sun8', 'Sunburst', radial(8, 20, (k) => (k % 2 ? 18 : 1), centreRing())),
      tpl('daisy8', 'Daisy', radial(8, 18, (k) => (k % 2 ? 3 : 2), centreRing())),
      tpl('quatre', 'Quatrefoil', quatrefoil()),
      tpl('star8', 'Star burst', radial(8, 14, (k) => (k % 2 ? 18 : 8))),
    ];
    return items;
  }

  BF.groovy = { all, snake, wave, wavyO, ring, transform: BF.transformed };
})();
