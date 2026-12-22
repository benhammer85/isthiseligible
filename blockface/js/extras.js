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
    // the inked x ranges of a 1 mm row at height y
    const xs = [];
    for (const p of list) {
      const pts = BF.placedPoints(p);
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
        if ((y1 <= y) !== (y2 <= y)) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    const sp = [];
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = xs[i], b = xs[i + 1];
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
  function cutsOf(list) {
    const b = BF.designBounds(list), ok = [];
    // try every piece edge, and every 5 mm
    const ys = new Set();
    for (let y = b.y + 10; y <= b.y + b.h - 10; y += 5) ys.add(Math.round(y * 100) / 100);
    for (const p of list) { const q = pb(p); for (const v of [q.y, q.y + q.h]) if (v >= b.y + 9.5 && v <= b.y + b.h - 9.5) ys.add(Math.round(v * 100) / 100); }
    for (const y of [...ys].sort((u, v) => u - v)) {
      const cross = list.filter((p) => { const q = pb(p); return q.y < y - 0.3 && q.y + q.h > y + 0.3; });
      // only upright strokes may cross the cut
      if (cross.some((p) => !grows(p))) continue;
      // look just past the cut (TypeBook letters can leave a 2 mm gap between pieces)
      const up = spansAt(list, y - 0.5), dn = spansAt(list, y + 2.5);
      if (!up.length || !dn.length) continue;
      // the side with the narrower strokes sets the new bars; each of its strokes must
      // sit inside one on the other side, so the letter stays joined
      const inside = (A, B) => A.every(([a, c]) => B.some(([u, v]) => a > u - 0.6 && c < v + 0.6));
      const narrow = inside(dn, up) ? dn : inside(up, dn) ? up : null;
      if (!narrow) continue;
      const fills = [];
      let bad = false;
      for (const [x0, x1] of narrow) {
        let segs = [[x0, x1]];
        for (const p of cross) { const q = pb(p); segs = segs.flatMap(([a, c]) => (q.x + q.w <= a + 0.3 || q.x >= c - 0.3 ? [[a, c]] : [[a, q.x], [q.x + q.w, c]].filter(([u, v]) => v - u > 0.6))); }
        for (const [a, c] of segs) { const n = (c - a) / C; if (n < 0.9 || Math.abs(n - Math.round(n)) > 0.08) bad = true; else fills.push([a, Math.round(n)]); }
      }
      if (!bad) ok.push({ y, cross, fills });
    }
    return ok;
  }
  function stretch(t, D) {
    const list = t.pieces.map((q) => ({ piece: q.piece, x: q.x, y: q.y, rot: q.rot, flip: !!q.flip }));
    if (D <= 0) return null;
    const cuts = cutsOf(list);
    if (!cuts.length) return legs(t, list, D);
    const b = BF.designBounds(list), mid = b.y + b.h * 0.5;
    // the cut nearest the middle, leaning low (a long A keeps its bowl up top)
    const cut = cuts.reduce((a, c) => (Math.abs(c.y - mid - 2) < Math.abs(a.y - mid - 2) ? c : a));
    const r2 = (v) => Math.round(v * 100) / 100;
    const bars = (x, y, n) => { const o = []; for (const s of split(n)) { o.push({ piece: BAR[s], x: r2(x), y: r2(y), rot: 0, flip: false }); y += s * C; } return o; };
    const out = [];
    for (const p of list) {
      if (cut.cross.includes(p)) {
        const q = pb(p);
        if (grows(p) === 'down') out.push(p, ...bars(q.x, q.y + q.h, D / C));
        else out.push({ ...p, y: r2(p.y + D) }, ...bars(q.x, q.y, D / C));
      } else out.push(p.y >= cut.y - 0.3 ? { ...p, y: r2(p.y + D) } : p);
    }
    for (const [x0, n] of cut.fills) for (let c = 0; c < n; c++) out.push(...bars(x0 + c * C, cut.y, D / C));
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

  /* A style's letters, all stretched by D mm: punctuation is redrawn at the new height,
     and a letter that will not stretch (X, Z, 7) keeps its height. Cached per style. */
  const tallCache = new Map();
  function tall(sid, D) {
    const key = sid + D;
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
      return stretch(t, D) || Object.assign({}, t, { short: true });
    });
    tallCache.set(key, out);
    return out;
  }
  // the styles whose letters stretch cleanly
  const TALL_STYLES = ['standard', 'curved'];

  BF.stretch = stretch;
  BF.tall = tall;
  BF.TALL_STYLES = TALL_STYLES;
  BF.extras = { fill, punct, build, ACCENTED, NAMES };
  if (BF.TEMPLATES && BF.STYLES && BF.designBounds) {
    BF.pieceById = BF.pieceById || Object.fromEntries(BF.PIECES.map((p) => [p.id, p]));
    build();
  }
})();
