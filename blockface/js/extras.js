/* Characters the TypeBook does not draw: punctuation, + = ( ) and a heart, and accented
   letters (Ä É Ñ Ç …). They are built from the kit's own pieces on the 10 mm grid and
   sized to each style, so a 40 mm Grotesque word gets a 40 mm exclamation mark.

   Punctuation is drawn as 10 mm cells. Each run of cells becomes the longest bars that
   fit (40, 30, 20 or 10 mm): upright in upright strokes, flat in flat ones.
   Accented letters are the TypeBook letter with a mark stamped above it (or, for Ç,
   below): squares for ¨, a slanted bar for ´ and `, two quarter rings for ~.

   Each template gets `asc`: how far its baseline sits below its top edge, so a comma
   or a Ç can hang below the line. They are added to BF.TEMPLATES with extra: true. */
(function () {
  const BF = (window.BF = window.BF || {});
  const C = 10;
  const BAR = { 1: 15, 2: 18, 3: 1, 4: 8 };
  const split = (L) => { const out = []; while (L > 0) { const s = L === 5 ? 3 : Math.min(4, L); out.push(s); L -= s; } return out; };

  // cells -> pieces: repeatedly take the longest straight run of free cells
  function fill(rows, ox = 0, oy = 0) {
    const H = rows.length, W = Math.max(...rows.map((r) => r.length));
    const free = (c, r) => r >= 0 && r < H && c >= 0 && c < W && rows[r][c] === 'X' && !used[r * W + c];
    const used = new Uint8Array(W * H), pieces = [];
    for (;;) {
      let best = null;
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        if (!free(c, r)) continue;
        for (const v of [1, 0]) {
          if (free(c - (1 - v), r - v)) continue; // start of a run only
          let L = 0; while (free(c + (v ? 0 : L), r + (v ? L : 0))) L++;
          if (!best || L > best.L || (L === best.L && v > best.v)) best = { c, r, v, L };
        }
      }
      if (!best) break;
      let pos = 0;
      for (const s of split(best.L)) {
        const c = best.c + (best.v ? 0 : pos), r = best.r + (best.v ? pos : 0);
        pieces.push({ piece: BAR[s], x: ox + c * C, y: oy + r * C, rot: best.v || s === 1 ? 0 : 90, flip: false });
        for (let i = 0; i < s; i++) used[(r + (best.v ? i : 0)) * W + c + (best.v ? 0 : i)] = 1;
        pos += s;
      }
    }
    return pieces;
  }

  /* Punctuation as cell drawings, for a type height of n cells. `asc` is the baseline,
     in cells from the top; rows past it hang below the line. */
  const mid = (n) => Math.round((n - 1) / 2);
  const blank = (n, w) => [...Array(n)].map(() => '.'.repeat(w));
  const put = (g, r, s) => { g[r] = s; return g; };
  const PUNCT = {
    '.': (n) => put(blank(n, 1), n - 1, 'X'),
    ',': (n) => put(put(blank(n + 1, 1), n - 1, 'X'), n, 'X'),
    ':': (n) => put(put(blank(n, 1), n - 1, 'X'), n - 3, 'X'),
    ';': (n) => put(put(put(blank(n + 1, 1), n - 1, 'X'), n, 'X'), n - 3, 'X'),
    '!': (n) => blank(n, 1).map((_, r) => (r < n - 2 || r === n - 1 ? 'X' : '.')),
    '?': (n) => {
      const a = Math.max(0, Math.floor((n - 4) / 2)), g = ['XXX'];
      for (let i = 0; i < a; i++) g.push(i === 0 ? 'X.X' : '..X'); // a hook on the left when there is room
      g.push('.XX');
      while (g.length < n - 2) g.push('.X.');
      g.push('...', '.X.');
      return g;
    },
    '¡': (n) => PUNCT['!'](n).reverse(),
    '¿': (n) => PUNCT['?'](n).reverse().map((r) => [...r].reverse().join('')),
    "'": (n) => blank(n, 1).map((_, r) => (r < 2 ? 'X' : '.')),
    '"': (n) => blank(n, 3).map((_, r) => (r < 2 ? 'X.X' : '...')),
    '-': (n) => put(blank(n, 3), mid(n), 'XXX'),
    '+': (n) => { const m = mid(n), g = blank(n, 3); g[m - 1] = '.X.'; g[m] = 'XXX'; g[m + 1] = '.X.'; return g; },
    '=': (n) => { const m = mid(n), g = blank(n, 3); g[m - 1] = 'XXX'; g[m + 1] = 'XXX'; return g; },
    '♥': (n) => (n >= 6
      ? ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...']
      : ['XX.XX', 'XXXXX', '.XXX.', '..X..']),
  };
  const NAMES = { '.': 'Full stop', ',': 'Comma', ':': 'Colon', ';': 'Semicolon', '!': 'Exclamation mark', '?': 'Question mark', '¡': 'Opening exclamation mark', '¿': 'Opening question mark', "'": 'Apostrophe', '"': 'Quotes', '-': 'Dash', '+': 'Plus', '=': 'Equals', '♥': 'Heart', '(': 'Open bracket', ')': 'Close bracket' };

  function punct(ch, n) {
    if (ch === '(' || ch === ')') return bracket(ch, n);
    const g = PUNCT[ch](n);
    // the heart sits on the line and is never taller than the type
    return { pieces: fill(g), asc: Math.min(g.length, n) * C, lead: 0 };
  }
  // ( and ): two round corners joined by a bar, the full type height
  function bracket(ch, n) {
    const L = ch === '(';
    const pieces = [
      // #19 turned 90 is ╭, 0 is ╰, 180 is ╮, 270 is ╯
      { piece: 19, x: 0, y: 0, rot: L ? 90 : 180, flip: false },
      { piece: 19, x: 0, y: (n - 2) * C, rot: L ? 0 : 270, flip: false },
    ];
    const g = blank(n - 4, 2).map(() => (L ? 'X.' : '.X'));
    pieces.push(...fill(g, 0, 2 * C));
    return { pieces, asc: n * C };
  }

  /* ---------- accented letters ---------- */
  const MARKS = { '\u0308': 'uml', '\u0301': 'acute', '\u0300': 'grave', '\u0303': 'tilde', '\u0327': 'cedilla' };
  const ACCENTED = 'ÄËÏÖÜÁÉÍÓÚÀÈÌÒÙÑÇ';
  function markPieces(kind, b, top, lower, dot) {
    const cx = b.x + b.w / 2, sq = (x, y) => (lower && dot ? { piece: dot.piece, x, y, rot: dot.rot, flip: !!dot.flip } : { piece: 15, x, y, rot: 0, flip: false });
    const dw = lower && dot ? dot.w : C, dh = lower && dot ? dot.h : C;
    const y = lower && dot ? top + dot.off : top - C - dh;
    if (kind === 'uml') {
      if (b.w >= 30) return [sq(b.x, y), sq(b.x + b.w - dw, y)];
      return [sq(cx - dw - 5, y), sq(cx + 5, y)];
    }
    if (kind === 'acute' || kind === 'grave') {
      // the flat slanted bar (#23, 27 × 9), leaning the accent's way
      const h = 8.96, yy = lower && dot ? top + dot.off + dot.h - h : top - C - h;
      return [{ piece: 23, x: cx - 13.4, y: yy, rot: 0, flip: kind === 'grave' }];
    }
    if (kind === 'tilde') {
      // two quarter rings make one swing, 40 × 30
      const yy = (lower && dot ? top + dot.off + dot.h : top - C) - 30;
      return [{ piece: 20, x: cx - 20, y: yy + 10, rot: 90, flip: false }, { piece: 20, x: cx, y: yy, rot: 0, flip: true }];
    }
    return [];
  }

  function build() {
    const out = [];
    for (const st of BF.STYLES) {
      const T = BF.TEMPLATES.filter((t) => t.style === st.id && !t.extra);
      if (!T.length) continue;
      const lower = /^[a-z]/.test(T[0].char);
      const items = (t) => t.pieces.map((q) => ({ piece: q.piece, x: q.x, y: q.y, rot: q.rot, flip: !!q.flip }));
      const box = (t) => BF.designBounds(items(t));
      const get = (c) => T.find((t) => t.char === c);
      const H = box(get(lower ? 'h' : 'H')).h;
      const n = Math.max(4, Math.round(H / C));
      for (const ch of Object.keys(NAMES)) {
        const g = punct(ch, ch === '♥' && lower ? Math.round(box(get('x')).h / C) : n);
        // keep the pieces at the box's top left; asc becomes the baseline below that edge
        const gb = BF.designBounds(g.pieces);
        for (const p of g.pieces) { p.x = Math.round((p.x - gb.x) * 100) / 100; p.y = Math.round((p.y - gb.y) * 100) / 100; }
        out.push({ style: st.id, char: ch, name: NAMES[ch], pieces: g.pieces, asc: Math.round((g.asc - gb.y) * 100) / 100, extra: 'punct', unmatched: [] });
      }
      // the lowercase i's dot, to reuse for ¨ on lowercase letters
      let dot = null;
      if (lower) {
        const it = items(get('i')), stem = Math.min(...it.filter((p) => p.y > 5).map((p) => p.y));
        const d = it.find((p) => p.y < 5);
        if (d) { const b = BF.designBounds([d]); dot = Object.assign({}, d, { w: b.w, h: b.h, off: d.y - stem }); }
      }
      for (const A of ACCENTED) {
        const [base, mark] = A.normalize('NFD');
        const ch = lower ? A.toLowerCase() : A, bc = lower ? base.toLowerCase() : base;
        const t = get(bc); if (!t) continue;
        let list = items(t);
        if (lower && (bc === 'i' || bc === 'j') && dot) list = list.filter((p) => p.y > 5); // drop the dot
        const b = BF.designBounds(list);
        const kind = MARKS[mark];
        let extra;
        if (kind === 'cedilla') {
          extra = [{ piece: 15, x: b.x + b.w / 2 - 5, y: b.y + b.h, rot: 0, flip: false }]; // a tail under the C
        } else extra = markPieces(kind, b, b.y, lower, dot);
        const all = list.concat(extra.map((p) => ({ ...p, x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 })));
        const ab = BF.designBounds(all);
        for (const p of all) { p.x = Math.round((p.x - ab.x) * 100) / 100; p.y = Math.round((p.y - ab.y) * 100) / 100; }
        // baseline: the base letter's, unless the TypeBook letter hangs (g, j …) — none of these do
        out.push({ style: st.id, char: ch, name: `${ch}`, pieces: all, asc: b.y + b.h - ab.y, extra: 'accent', unmatched: [] });
      }
    }
    BF.TEMPLATES.push(...out);
  }
  /* ---------- stretched letters ----------
     After the tall, stretched letters of Will Mower's Alpha-Set poster. A letter is cut
     across at a height where nothing but upright strokes cross the cut; everything below
     the cut moves down and each stroke is lengthened with bars. A long O becomes a tube,
     an A gets long legs. Letters with no such cut (a slanted V, an X) keep their height. */
  function spansAt(list, y) {
    // the inked x ranges of a 1 mm row at height y (pieces may overlap: each is cut on its own, then merged)
    const iv = [];
    for (const p of list) {
      const pts = BF.placedPoints(p), xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
        if ((y1 <= y) !== (y2 <= y)) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) iv.push([xs[i], xs[i + 1]]);
    }
    iv.sort((a, b) => a[0] - b[0]);
    const sp = [];
    for (const [a, b] of iv) {
      if (sp.length && a <= sp[sp.length - 1][1] + 0.6) sp[sp.length - 1][1] = Math.max(sp[sp.length - 1][1], b);
      else sp.push([a, b]);
    }
    return sp;
  }
  const pb = (p) => BF.designBounds([p]);
  const near = (a, b) => Math.abs(a - b) < 0.6;
  // an upright piece one column wide whose top or bottom end is square: it can be lengthened
  function grows(p) {
    const q = pb(p);
    if (!near(q.w, C) || q.h < C + 1) return null;
    const flat = (y) => { const sp = spansAt([p], y); return sp.length === 1 && near(sp[0][1] - sp[0][0], C); };
    return flat(q.y + q.h - 0.5) ? 'down' : flat(q.y + 0.5) ? 'up' : null;
  }
  /* Places to cut a letter across. A strict cut lengthens strokes that are whole 10 mm
     columns; a loose one (for an X) also takes a stroke of odd width, covered by bars
     that overlap, so slanted strokes get a straight, upright stretch in the middle. */
  // A piece crossing the cut that is straight from the cut to one of its ends can stay
  // (straight below the cut) or move (straight above it); the bars fill in behind it.
  function straightAt(p, y) {
    const q = pb(p);
    if (y - q.y < 3 || q.y + q.h - y < 3) return null;
    const same = (a, b) => a.length && a.length === b.length && a.every((s, i) => near(s[0], b[i][0]) && near(s[1], b[i][1]) && Math.abs((s[1] - s[0]) / C - Math.round((s[1] - s[0]) / C)) < 0.08);
    const ref = spansAt([p], y);
    const run = (from, to) => { for (let v = from; (from < to ? v <= to : v >= to); v += from < to ? 1 : -1) if (!same(ref, spansAt([p], v))) return false; return true; };
    if (run(y, q.y + q.h - 0.5)) return 'stay';
    if (run(y, q.y + 0.5)) return 'move';
    return null;
  }
  function cutsOf(list, loose, thin) {
    const b = BF.designBounds(list), ok = [];
    // try every piece edge, and every 5 mm
    const ys = new Set();
    for (let y = b.y + 10; y <= b.y + b.h - 10; y += 5) ys.add(Math.round(y * 100) / 100);
    for (const p of list) { const q = pb(p); for (const v of [q.y, q.y + q.h]) if (v >= b.y + 9.5 && v <= b.y + b.h - 9.5) ys.add(Math.round(v * 100) / 100); }
    const inside = (A, B) => A.every(([a, c]) => B.some(([u, v]) => a > u - 0.6 && c < v + 0.6));
    for (const y of [...ys].sort((u, v) => u - v)) {
      const crossing = list.filter((p) => { const q = pb(p); return q.y < y - 0.3 && q.y + q.h > y + 0.3; });
      // what crosses the cut must be an upright stroke that can be lengthened, or a
      // piece whose part at the cut is straight (the arm of a round corner): that one
      // slides with whichever side holds most of it, and the bars bridge the gap
      if (crossing.some((p) => !grows(p) && !straightAt(p, y))) continue;
      const cross = crossing;
      const up = spansAt(list, y - 0.5);
      if (!up.length) continue;
      // a strict cut goes through square strokes only: not the tip of a V or a curve
      if (!loose && list.some((p) => { const q = pb(p); return [y - 4, y + 4].some((v) => v > q.y + 0.3 && v < q.y + q.h - 0.3 && spansAt([p], v).some(([u, w]) => Math.abs((w - u) / C - Math.round((w - u) / C)) > 0.08)); })) continue;
      // look just past the cut, or a little further (TypeBook letters can leave a 2 mm gap)
      for (const off of [0.5, 2.5]) {
        const dn = spansAt(list, y + off);
        if (!dn.length) continue;
        // the side with the narrower strokes sets the new bars; each of its strokes must
        // sit inside one on the other side, so the letter stays joined
        const narrow = inside(dn, up) ? dn : inside(up, dn) ? up : null;
        if (!narrow) continue;
        // and every stroke on the other side must carry on across the cut (none stops at it)
        const wide = narrow === dn ? up : dn;
        if (!wide.every(([u, v]) => narrow.some(([a, c]) => a > u - 0.6 && c < v + 0.6))) continue;
        const fills = [];
        let bad = false;
        for (const [x0, x1] of narrow) {
          let segs = [[x0, x1]];
          for (const p of cross) { const q = pb(p); segs = segs.flatMap(([a, c]) => (q.x + q.w <= a + 0.3 || q.x >= c - 0.3 ? [[a, c]] : [[a, q.x], [q.x + q.w, c]].filter(([u, v]) => v - u > 0.6))); }
          for (const [a, c] of segs) {
            const n = (c - a) / C, whole = Math.abs(n - Math.round(n)) <= 0.08 && n > 0.9;
            // (for wide letters, only strokes one bar thick: a 40 mm block of bars reads as a smear)
            if (whole && thin && Math.round(n) > 1) { bad = true; continue; }
            if (whole) { for (let i = 0; i < Math.round(n); i++) fills.push(a + i * C); continue; }
            if (!loose || n < 0.9 || n > 3) { bad = true; continue; }
            const k = Math.ceil(n - 0.08);
            for (let i = 0; i < k; i++) fills.push(Math.min(a + i * C, c - C));
          }
        }
        // thick: some stroke needs two bars side by side (a K's arm meeting its stem)
        if (!bad) { ok.push({ y, cross, fills, slides: crossing.filter((p) => !grows(p)).length, thick: narrow.some(([u, w]) => w - u > C + 1) }); break; }
      }
    }
    return ok;
  }
  function stretch(t, D, noLegs) {
    const list = t.pieces.map((q) => ({ piece: q.piece, x: q.x, y: q.y, rot: q.rot, flip: !!q.flip }));
    if (D <= 0) return null;
    // noLegs: a wide letter (turned on its side), which takes only clean cuts through thin strokes
    let cuts = cutsOf(list, false, noLegs);
    if (!cuts.length && !noLegs) { const l = legs(t, list, D); if (l) return l; cuts = cutsOf(list, true); }
    if (!cuts.length) return null;
    const b = BF.designBounds(list), mid = b.y + b.h * 0.5;
    // the cut nearest the middle, leaning low (a long A keeps its bowl up top)
    // (a cut that slides pieces apart only when there is no other)
    const tiers = [cuts.filter((c) => !c.slides && !c.thick), cuts.filter((c) => !c.thick), cuts.filter((c) => !c.slides), cuts];
    const pool = tiers.find((x) => x.length);
    const cut = pool.reduce((a, c) => (Math.abs(c.y - mid - 2) < Math.abs(a.y - mid - 2) ? c : a));
    const r2 = (v) => Math.round(v * 100) / 100;
    const bars = (x, y, n) => { const o = []; for (const s of split(n)) { o.push({ piece: BAR[s], x: r2(x), y: r2(y), rot: 0, flip: false }); y += s * C; } return o; };
    const out = [];
    for (const p of list) {
      if (cut.cross.includes(p)) {
        const q = pb(p);
        // an upright bar grows at its square end; a piece that is only straight through
        // the cut (a corner's arm) stays or moves, and bars fill in on its straight side
        const dir = grows(p) || (straightAt(p, cut.y) === 'stay' ? 'down' : 'up');
        const x = (spansAt([p], cut.y)[0] || [q.x])[0]; // where its straight part runs
        if (dir === 'down') out.push(p, ...bars(x, q.y + q.h, D / C));
        else out.push({ ...p, y: r2(p.y + D) }, ...bars(x, q.y, D / C));
      } else out.push(p.y >= cut.y - 0.3 ? { ...p, y: r2(p.y + D) } : p);
    }
    for (const x of cut.fills) out.push(...bars(x, cut.y, D / C));
    const r = Object.assign({}, t, { pieces: out, stretched: D });
    if (t.asc != null) r.asc = t.asc + D;
    return r;
  }

  // no clean cut (an M): lengthen only the upright strokes that stand on the line
  function legs(t, list, D) {
    const b = BF.designBounds(list), foot = b.y + b.h;
    const L = list.filter((p) => { const q = pb(p); return near(q.y + q.h, foot) && grows(p) === 'down'; });
    if (L.length < 2) return null;
    const out = list.slice();
    for (const p of L) {
      const q = pb(p); let y = q.y + q.h;
      for (const n of split(D / C)) { out.push({ piece: BAR[n], x: q.x, y: Math.round(y * 100) / 100, rot: 0, flip: false }); y += n * C; }
    }
    const r = Object.assign({}, t, { pieces: out, stretched: D });
    if (t.asc != null) r.asc = t.asc + D;
    return r;
  }

  /* Wide letters: the same cut, turned on its side. The letter is turned a quarter turn,
     stretched (so its flat strokes are lengthened), and turned back. A D, O or U gets
     broad; an I or a 1, with nothing flat to lengthen, stays as it is. */
  function turn(list, angle) {
    const out = list.map((p) => BF.transformed(p, { angle }));
    const b = BF.designBounds(out);
    return out.map((p) => ({ ...p, x: Math.round((p.x - b.x) * 100) / 100, y: Math.round((p.y - b.y) * 100) / 100 }));
  }
  /* A C-shaped piece (#10, #11) is the same shape as two round corners (#19), stacked.
     Swapping them in gives the stretch a place to cut through the curve of an O or a U.
     Each swap is checked point by point against the piece it replaces. */
  const BASE = {
    10: [[[19, 0, 0, 90], [19, 0, 10, 0]], [[19, 0, 0, 180], [19, 0, 10, 270]]],
    11: [[[19, 0, 0, 90], [19, 0, 20, 0]], [[19, 0, 0, 180], [19, 0, 20, 270]]],
  };
  const inPoly = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const swapCache = new Map();
  function swapFor(p) {
    const key = p.piece + ':' + p.rot + ':' + !!p.flip;
    if (swapCache.has(key)) return swapCache.get(key);
    let found = null;
    const q0 = { ...p, x: 0, y: 0 }, P = BF.placedPoints(q0), qb = BF.designBounds([q0]);
    for (const base of BASE[p.piece] || []) {
      for (const turnBy of [p.rot, -p.rot]) {
        let parts = base.map(([piece, x, y, rot]) => ({ piece, x, y, rot, flip: false }));
        const bb = BF.designBounds(parts);
        parts = parts.map((s) => BF.transformed(s, { angle: turnBy, cx: bb.x + bb.w / 2, cy: bb.y + bb.h / 2 }));
        const nb = BF.designBounds(parts);
        parts = parts.map((s) => ({ ...s, x: Math.round((s.x - nb.x + qb.x) * 100) / 100, y: Math.round((s.y - nb.y + qb.y) * 100) / 100 }));
        const polys = parts.map((s) => BF.placedPoints(s));
        let same = true;
        for (let y = 0.5; y < qb.h && same; y += 1) for (let x = 0.5; x < qb.w && same; x += 1) {
          const a = inPoly(P, x, y), b = polys.some((pp) => inPoly(pp, x, y));
          if (a !== b && !(Math.abs(x - qb.w / 2) < 0.6 || Math.abs(y - qb.h / 2) < 0.6)) same = false;
        }
        if (same) { found = parts; break; }
      }
      if (found) break;
    }
    swapCache.set(key, found);
    return found;
  }
  function explode(list) {
    let n = 0;
    const out = list.flatMap((p) => { const sw = BASE[p.piece] && swapFor(p); if (!sw) return [p]; n++; return sw.map((s) => ({ ...s, x: Math.round((s.x + p.x) * 100) / 100, y: Math.round((s.y + p.y) * 100) / 100 })); });
    return n ? out : null;
  }

  function widen(t, W) {
    if (W <= 0) return null;
    const list = t.pieces.map((q) => ({ piece: q.piece, x: q.x, y: q.y, rot: q.rot, flip: !!q.flip }));
    const b0 = BF.designBounds(list);
    let s = stretch(Object.assign({}, t, { pieces: turn(list, 90), asc: undefined }), W, true);
    if (!s) { const ex = explode(list); if (ex) s = stretch(Object.assign({}, t, { pieces: turn(ex, 90), asc: undefined }), W, true); }
    if (!s) return null;
    const back = turn(s.pieces, -90).map((p) => ({ ...p, x: Math.round((p.x + b0.x) * 100) / 100, y: Math.round((p.y + b0.y) * 100) / 100 }));
    const r = Object.assign({}, t, { pieces: back, widened: W });
    if (t.asc == null) delete r.asc;
    return r;
  }

  /* A style's letters, all stretched by D mm: punctuation is redrawn at the new height,
     and a letter that will not stretch (X, Z, 7) keeps its height. Cached per style. */
  const tallCache = new Map();
  function tall(sid, D, W = 0) {
    const key = sid + D + 'x' + W;
    if (tallCache.has(key)) return tallCache.get(key);
    const T = BF.TEMPLATES.filter((t) => t.style === sid);
    const H = (() => { const t = T.find((x) => x.char === 'H' || x.char === 'h'); return t ? BF.designBounds(t.pieces).h : 60; })();
    const n = Math.max(4, Math.round((H + D) / C));
    const out = T.map((t) => {
      if (t.extra === 'punct') {
        if (t.char === '♥') return t;
        const g = punct(t.char, n), gb = BF.designBounds(g.pieces);
        for (const p of g.pieces) { p.x = Math.round((p.x - gb.x) * 100) / 100; p.y = Math.round((p.y - gb.y) * 100) / 100; }
        return Object.assign({}, t, { pieces: g.pieces, asc: Math.round((g.asc - gb.y) * 100) / 100 });
      }
      const hi = D ? stretch(t, D) || Object.assign({}, t, { short: true }) : t;
      return (W && widen(hi, W)) || hi;
    });
    tallCache.set(key, out);
    return out;
  }

  /* ---------- staggered letters ----------
     One part of each letter steps sideways, like the long O on the Alpha-Set poster:
     the letter is cut across near its middle, the top half moves 10 mm over, and every
     stroke that crosses the cut gets a slant (#14, or #7 the other way) 40 mm tall to
     join the halves. The rest of the letter is stamped as usual. An upright bar that
     crosses the cut is split in two at the cut; a letter with no clean cut stays as is. */
  const BARLEN = { 1: 30, 8: 40, 18: 20, 15: 10 };
  const BAR_OF = { 10: 15, 20: 18, 30: 1, 40: 8 };
  function splitBars(list, y) {
    const out = [];
    for (const p of list) {
      const q = pb(p);
      if (!(q.y < y - 0.3 && q.y + q.h > y + 0.3)) { out.push(p); continue; }
      const L = BARLEN[p.piece];
      if (!L || !near(q.w, C) || (p.rot % 180) !== 0) return null;
      const a = Math.round((y - q.y) * 100) / 100, b = Math.round((q.y + q.h - y) * 100) / 100;
      const parts = [];
      for (const [len, top] of [[a, q.y], [b, y]]) {
        let left = Math.round(len / C), yy = top;
        if (Math.abs(len / C - left) > 0.08 || left < 1) return null;
        for (const s of split(left)) { parts.push({ piece: BAR_OF[s * C], x: q.x, y: Math.round(yy * 100) / 100, rot: 0, flip: false }); yy += s * C; }
      }
      out.push(...parts);
    }
    return out;
  }
  function stagger(t, dir = 1) {
    const list0 = t.pieces.map((q) => ({ piece: q.piece, x: q.x, y: q.y, rot: q.rot, flip: !!q.flip }));
    const b = BF.designBounds(list0), mid = b.y + b.h * 0.5;
    const ys = new Set();
    for (let y = b.y + 10; y <= b.y + b.h - 10; y += 5) ys.add(Math.round(y * 100) / 100);
    for (const p of list0) { const q = pb(p); for (const v of [q.y, q.y + q.h]) if (v >= b.y + 9.5 && v <= b.y + b.h - 9.5) ys.add(Math.round(v * 100) / 100); }
    let best = null;
    for (const y of [...ys].sort((u, v) => Math.abs(u - mid) - Math.abs(v - mid))) {
      const list = splitBars(list0, y);
      if (!list) continue;
      if (Math.abs(y - mid) > 12) break; // the step sits near the middle in every letter, or not at all
      const cut = cutsOf(list, false).find((c) => near(c.y, y) && !c.cross.length);
      // only upright strokes meet the cut (a slant would fight a diagonal's own slope)
      const same = (u, v) => { const A = spansAt(list, u), B = spansAt(list, v); return A.length === B.length && A.every((x, i) => near(x[0], B[i][0]) && near(x[1], B[i][1])); };
      if (cut && cut.fills.length && same(y - 0.5, y - 6) && same(y + 0.5, y + 6)) { best = { list, cut }; break; }
    }
    if (!best) return null;
    const { list, cut } = best, D = 40, r2 = (v) => Math.round(v * 100) / 100;
    const out = list.map((p) => (pb(p).y >= cut.y - 0.3 ? { ...p, y: r2(p.y + D) } : { ...p, x: r2(p.x + dir * C) }));
    for (const x of cut.fills) out.push(dir > 0 ? { piece: 14, x: r2(x), y: r2(cut.y), rot: 0, flip: false } : { piece: 7, x: r2(x - C), y: r2(cut.y), rot: 0, flip: false });
    const nb = BF.designBounds(out);
    for (const p of out) { p.x = r2(p.x - nb.x); p.y = r2(p.y - nb.y); }
    const r = Object.assign({}, t, { pieces: out, staggered: dir });
    if (t.asc != null) r.asc = t.asc + D;
    return r;
  }
  const stagCache = new Map();
  function staggered(sid, dir = 1) {
    const key = sid + ':' + dir;
    if (stagCache.has(key)) return stagCache.get(key);
    // a letter with nowhere clean to step is stretched to the same height instead
    const hi = tall(sid, 40);
    const out = BF.TEMPLATES.filter((t) => t.style === sid).map((t, i) => (t.extra === 'punct' ? hi[i] : stagger(t, dir) || Object.assign({}, hi[i], { plain: true })));
    stagCache.set(key, out);
    return out;
  }
  // the styles whose letters stretch cleanly
  const TALL_STYLES = ['standard', 'curved'];

  BF.stretch = stretch;
  BF.widen = widen;

  BF.tall = tall;
  BF.stagger = stagger;
  BF.staggered = staggered;
  BF.TALL_STYLES = TALL_STYLES;
  BF.extras = { fill, punct, build, explode, ACCENTED, NAMES };
  if (BF.TEMPLATES && BF.STYLES && BF.designBounds) {
    BF.pieceById = BF.pieceById || Object.fromEntries(BF.PIECES.map((p) => [p.id, p]));
    build();
  }
})();
