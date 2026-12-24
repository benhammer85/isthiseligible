/* Make a print: type the words, pick a border, get the steps.
   Text is set in a TypeBook style (letters on a shared baseline, lines centred),
   framed with a border from the pattern sheet, put on the board in stamping order,
   and the build guide opens on it. */
(function () {
  'use strict';
  const BF = window.BF, app = BF.app;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v) => (Math.round(v * 10) / 10).toString();
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* no storage */ } } };
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const PAPERS = [['A6', 105, 148], ['A5', 148, 210], ['A4', 210, 297], ['A3', 297, 420], ['A2', 420, 594]];

  const NUM = ['vermilion', 'blue', 'marigold'];
  let st = Object.assign({ text: 'HELLO', style: 'slab', scale: 1, tall: 0, wide: 0, stag: 0, sten: false, layout: 'lines', ink: 'vermilion', ink2: 'blue', bink: 'vermilion', lines: 'one', echo: false, waves: 0, turns: 0, over: 0, cap: false, pop: false, joins: true, seed: 1, border: 0, noBorder: false }, store.get('bf.make', {}));
  for (const k of ['ink', 'ink2', 'bink']) if (typeof st[k] === 'number') st[k] = NUM[st[k] - 1] || 'vermilion';
  let word = null, borders = [], chosen = 0;
  const rand = (seed) => { let a = seed * 9301 + 49297; return () => { a = (a * 9301 + 49297) % 233280; return a / 233280; }; };

  /* passes for one stamping: a letter that needs several lifts keeps them, and past
     three passes it becomes another round (its own group) */
  function inkUp(list, ink) {
    const plan = BF.planPasses(list);
    for (const p of list) {
      const kk = plan.passOf.get(p.uid);
      p.pass = ((kk - 1) % 3) + 1;
      p.group = Math.floor((kk - 1) / 3);
      p.ink = ink;
    }
    return Math.ceil(plan.count / 3);
  }

  /* two-tone: the letter's pieces split between two inks, in turn by reading order
     (the T's stem in one, its bar in the other). Each ink is its own pass or passes. */
  function inkUp2(list, inkA, inkB) {
    const c = (p) => { const b = BF.designBounds([p]); return [b.x + b.w / 2, b.y + b.h / 2]; };
    const sorted = list.slice().sort((p, q) => { const [px, py] = c(p), [qx, qy] = c(q); return Math.abs(py - qy) > 4 ? py - qy : px - qx; });
    return inkSplit(sorted.filter((_, i) => i % 2 === 0), sorted.filter((_, i) => i % 2 === 1), inkA, inkB);
  }
  /* curves and straights: every curved piece in the second ink, every straight one in the first */
  const CURVED = new Set([2, 3, 9, 10, 11, 12, 13, 19, 20, 24]);
  function inkUpCurves(list, inkA, inkB) {
    const A = list.filter((p) => !CURVED.has(p.piece)), B = list.filter((p) => CURVED.has(p.piece));
    return A.length && B.length ? inkSplit(A, B, inkA, inkB) : inkUp(list, B.length ? inkB : inkA);
  }
  function inkSplit(A, B, inkA, inkB) {
    const pa = BF.planPasses(A), pb = BF.planPasses(B);
    let n = 0;
    for (const [set, plan, ink, off] of [[A, pa, inkA, 0], [B, pb, inkB, pa.count]]) {
      for (const p of set) {
        const kk = plan.passOf.get(p.uid) + off;
        p.pass = ((kk - 1) % 3) + 1; p.group = Math.floor((kk - 1) / 3); p.ink = ink;
        n = Math.max(n, kk);
      }
    }
    return Math.ceil(n / 3);
  }

  /* ---------- typesetting ---------- */
  // tall: millimetres added to each letter's height (the stretched, Alpha-Set look)
  // wide: millimetres added to each letter's width (flat strokes lengthened)
  const tallOf = (sid, o) => ((o && o.tall) && BF.TALL_STYLES.includes(sid) ? o.tall : 0);
  const wideOf = (sid, o) => ((o && o.wide) && BF.TALL_STYLES.includes(sid) ? o.wide : 0);
  // stag: one part of each letter steps sideways, 1 = the top to the right, -1 = to the left
  const stagOf = (sid, o) => ((o && o.stag) && BF.TALL_STYLES.includes(sid) ? o.stag : 0);
  // stencil: every stamp of a letter pulled a little away from the letter's middle, so
  // each seam opens into a 1-3 mm gap and the letter shows how it is built
  function stencil(t) {
    const ps = t.pieces.map((q) => ({ ...q, flip: !!q.flip })), b = BF.designBounds(ps), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const moved = ps.map((p) => { const q = BF.designBounds([p]); return { ...p, x: p.x + (q.x + q.w / 2 - cx) * 0.09, y: p.y + (q.y + q.h / 2 - cy) * 0.09 }; });
    const nb = BF.designBounds(moved), r2 = (v) => Math.round(v * 100) / 100;
    const out = Object.assign({}, t, { pieces: moved.map((p) => ({ ...p, x: r2(p.x - nb.x + b.x), y: r2(p.y - nb.y + b.y) })), stencil: true });
    if (t.asc != null) out.asc = t.asc * (nb.h / (b.h || 1));
    return out;
  }
  function glyphs(sid, k, tall = 0, wide = 0, stag = 0, sten = false) {
    const tpls = stag ? BF.staggered(sid, stag) : tall || wide ? BF.tall(sid, tall, wide) : app.tplByStyle(sid);
    const find = (ch) => tpls.find((t) => t.char === ch) || tpls.find((t) => t.char === ch.toUpperCase()) || tpls.find((t) => t.char === ch.toLowerCase());
    const punct = (ch) => { const s = (BF.SHAPES || []).find((x) => x.cat === 'punct' && x.ch === ch); return s && { style: 'shape', char: s.id, pieces: s.pieces }; };
    const glyph = (ch, kk = k) => { const g = glyph0(ch, kk); return sten && g && g.pieces.length > 1 ? stencil(g) : g; };
    const glyph0 = (ch, kk = k) => {
      const t = find(ch) || punct(ch);
      if (!t || kk <= 1 || t.style === 'shape') return t;
      const big = BF.bigTemplate(t, kk);
      if (t.asc != null) big.asc = t.asc * kk; // keep a comma or Ç hanging below the line
      return big;
    };
    return { tpls, find, glyph };
  }
  // ink of each line: one ink, alternate lines, or the last line in the second ink
  function lineInks(n, o) {
    return [...Array(n)].map((_, i) => (o.lines === 'alt' ? (i % 2 ? o.ink2 : o.ink) : o.lines === 'last' && n > 1 && i === n - 1 ? o.ink2 : o.ink));
  }
  /* print treatments, after printmakers' tricks with type they already have:
     a big first letter (a drop cap from a taller style), vowels standing out in the second
     ink, and overprinting (the words stamped again in the second ink, a little off) */
  const capFrom = (sid) => { const s = BF.STYLES.find((x) => x.id === sid); return s && (!s.height || s.height <= 50) ? 'curved' : null; };
  const VOWELS = /[AEIOUÄËÏÖÜÁÉÍÓÚÀÈÌÒÙ]/i;
  const POP_STYLE = { grotesque: 'bauhaus' }; // Grotesque's O's swap for Bauhaus's taller ones
  const OVER = { 2: [2, 2], 5: [5, 5], 10: [10, 0] }; // 2 is Carved: a thin shadow down and right
  function typeset(text, sid, k, o) {
    o = Object.assign({ ink: 'vermilion', ink2: 'blue', lines: 'one', echo: false, waves: 0, over: 0, cap: false, pop: false }, typeof o === 'object' ? o : { ink: NUM[(o || 1) - 1] });
    const { tpls, find, glyph } = glyphs(sid, k, tallOf(sid, o), wideOf(sid, o), stagOf(sid, o), !!(o && o.sten));
    const capG = o.cap && capFrom(sid) ? glyphs(capFrom(sid), k) : null;
    const popG = o.pop && POP_STYLE[sid] ? glyphs(POP_STYLE[sid], k) : null;
    const box = (t) => BF.designBounds(app.tplItems(t, 0, 0, 0));
    // metrics from the style itself
    const lower = /^[a-z]/.test(tpls[0] ? tpls[0].char : '');
    const hOf = (chs) => median(chs.split('').map((c) => find(c)).filter(Boolean).map((t) => box(t).h)) * (k > 1 ? k : 1);
    const capH = lower ? hOf('bdfhklt') : hOf('EFHILT');
    const xH = lower ? hOf('acemnorsuvwxz') : capH;
    const desc = lower ? Math.max(0, hOf('gpqy') - xH) : 0;
    // accents over capitals need room above the line
    const marks = lower ? 0 : /[ÑÕÃ]/i.test(text) ? 30 : /[ÄËÏÖÜÁÉÍÓÚÀÈÌÒÙ]/i.test(text) ? 20 : 0;
    const gap = 10 * k, space = Math.max(20, Math.round((capH * 0.45) / 10) * 10), lead = capH + desc + (20 + marks) * k;
    const stamps = [], missing = [];
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l, i, a) => l || a.length === 1);
    const inks = lineInks(lines.length, o);
    if (o.echo && lines.length && lines[lines.length - 1]) { lines.push(lines[lines.length - 1]); inks.push(inks[inks.length - 1] === o.ink2 ? o.ink : o.ink2); }
    const placedLines = [];
    // the big first letter, and the room it needs above the first line
    const c0 = (lines[0] || '').replace(/\s/g, '')[0];
    const capT = capG && c0 ? capG.glyph(c0.toUpperCase()) : null;
    const capUp = capT ? Math.max(0, box(capT).h - capH) : 0;
    lines.forEach((line, li) => {
      // an echo line sits close under the line it repeats
      const base = capUp + li * lead - (o.echo && li === lines.length - 1 && li > 0 ? (desc + 10 * k) : 0) + capH;
      let x = 0; const ls = [];
      let first = li === 0;
      for (const ch of line) {
        if (ch === ' ') { x += space; continue; }
        const isCap = first && !!capT; first = false;
        const isPop = !isCap && o.pop && VOWELS.test(ch);
        const t = isCap ? capT : isPop && popG && /o/i.test(ch) ? popG.glyph(ch.toUpperCase()) || glyph(ch) : glyph(ch);
        if (!t) { if (!missing.includes(ch)) missing.push(ch); continue; }
        const list = app.tplItems(t, 0, 0, 0);
        const b = BF.designBounds(list);
        let top;
        if (lower && /[gpqy]/.test(ch)) top = base - xH;
        else if (lower && ch === 'j') top = base + desc - b.h;
        else top = base - b.h;
        if (t.style === 'shape') top = base - b.h; // punctuation sits on the line
        if (t.asc != null) top = base - t.asc;    // built characters know their own baseline
        if (isCap || (isPop && t.style !== sid)) top = base - b.h; // a letter borrowed from a taller style sits on the line
        const dx = x - b.x, dy = top - b.y;
        for (const p of list) { p.x = Math.round((p.x + dx) * 100) / 100; p.y = Math.round((p.y + dy) * 100) / 100; }
        const rounds = isCap || isPop ? inkUp(list, o.ink2) : o.lines === 'accent' ? inkUp(list, inks[li]) : o.lines === 'two' && list.length > 1 ? inkUp2(list, inks[li], o.ink2) : o.lines === 'curves' ? inkUpCurves(list, inks[li], o.ink2) : inkUp(list, inks[li]);
        ls.push({ ch: (find(ch) || {}).char || ch, list, rounds, ink: inks[li], plain: !isCap && !isPop });
        x += b.w + gap;
      }
      placedLines.push({ ls, w: Math.max(0, x - gap) });
    });
    // centre the lines
    const W = Math.max(0, ...placedLines.map((l) => l.w));
    for (const l of placedLines) {
      const off = (W - l.w) / 2;
      for (const g of l.ls) {
        for (const p of g.list) p.x = Math.round((p.x + off) * 100) / 100;
        stamps.push({ pieces: g.list, label: `the ${g.ch}`, kind: 'letter', ch: g.ch, rounds: g.rounds, ink: g.ink, plain: g.plain });
      }
    }
    // one accent: a single curved piece somewhere in the words, in the second ink; the rest in the first
    if (o.lines === 'accent') {
      const cand = [];
      stamps.forEach((s, i) => { if (s.plain && s.pieces.length > 1) s.pieces.forEach((p) => { if (CURVED.has(p.piece)) cand.push([i, p]); }); });
      if (!cand.length) stamps.forEach((s, i) => { if (s.plain && s.pieces.length > 1) s.pieces.forEach((p) => cand.push([i, p])); });
      if (cand.length) {
        const [i, p] = cand[Math.floor(rand(o.seed || 1)() * cand.length)], s = stamps[i];
        s.rounds = inkSplit(s.pieces.filter((q) => q !== p), [p], s.ink, o.ink2); s.accent = true;
      }
    }
    for (const s of stamps) { delete s.ink; delete s.plain; }
    // overprint: every letter again in the second ink, shifted, after the first ink has dried
    if (OVER[o.over]) {
      const [ox, oy] = OVER[o.over], carved = o.over === 2;
      for (const s of stamps.slice()) {
        const list = s.pieces.map((p) => Object.assign({}, p, { x: Math.round((p.x + ox) * 100) / 100, y: Math.round((p.y + oy) * 100) / 100 }));
        const rounds = inkUp(list, o.ink2);
        stamps.push({ pieces: list, label: carved ? `the ${s.ch} again, 2 mm down and right in the second ink: its shadow` : `the ${s.ch} again, overprinted in the second ink`, kind: 'over', ch: s.ch, rounds });
      }
    }
    // rows of waves under the words, one half ring per stamping
    let all = stamps.flatMap((s) => s.pieces);
    if (o.waves && all.length) {
      const b = BF.designBounds(all);
      const n = Math.max(3, Math.floor((b.w - 10) / 20));
      const unit = BF.groovy.wave(n, false), ub = BF.designBounds(unit);
      const waves = [];
      for (let r = 0; r < o.waves; r++) {
        const dx = b.x + (b.w - ub.w) / 2 - ub.x, dy = b.y + b.h + 15 * k - ub.y + r * (ub.h + 10);
        unit.forEach((q) => waves.push({ uid: waves.length + 1, piece: q.piece, x: Math.round((q.x + dx) * 100) / 100, y: Math.round((q.y + dy) * 100) / 100, rot: q.rot, flip: !!q.flip, pass: 1, group: 0, ink: o.ink2 }));
      }
      waves.forEach((p, i) => stamps.push({ pieces: [p], label: `wave, curve ${i + 1} of ${waves.length}`, kind: 'wave', rounds: 1 }));
      all = stamps.flatMap((s) => s.pieces);
    }
    // random turns: rows of quarter rings under the words, each turned a random quarter, in either ink
    if (o.turns && all.length) {
      const b = BF.designBounds(all), R = rand((o.seed || 1) + 7);
      const n = Math.max(3, Math.floor(b.w / 20)), x0 = b.x + (b.w - n * 20) / 2, y0 = b.y + b.h + 15 * k;
      const rings = [];
      for (let r = 0; r < o.turns; r++) for (let c = 0; c < n; c++) {
        const rot = 90 * Math.floor(R() * 4), q = { piece: 20, x: 0, y: 0, rot, flip: false }, qb = BF.designBounds([q]);
        rings.push({ uid: rings.length + 1, piece: 20, x: Math.round((x0 + c * 20 - qb.x) * 100) / 100, y: Math.round((y0 + r * 20 - qb.y) * 100) / 100, rot, flip: false, pass: 1, group: 0, ink: o.ink === o.ink2 || R() < 0.5 ? o.ink : o.ink2 });
      }
      rings.forEach((p, i) => stamps.push({ pieces: [p], label: `quarter ring ${i + 1} of ${rings.length}, turned ${p.rot}°`, kind: 'turn', rounds: 1 }));
      all = stamps.flatMap((s) => s.pieces);
    }
    stamps.forEach((s, i) => s.pieces.forEach((p) => { p.press = i; })); // each stamping is one press of the block
    return { stamps, all, missing, bounds: all.length ? BF.designBounds(all) : null };
  }

  /* ---------- single-letter poster: one letter alone on a lot of paper; the words go in the pencil line ---------- */
  function poster(text, sid, k, o) {
    const first = text.replace(/\s/g, '')[0] || '';
    return typeset(first, sid, k, Object.assign({}, o, { lines: o.lines === 'two' || o.lines === 'curves' || o.lines === 'accent' ? o.lines : 'one', echo: false, waves: 0, turns: 0, cap: false, pop: false }));
  }
  const build = () => (st.layout === 'comp' ? compose(st.text, st.style, st.scale, st) : st.layout === 'poster' ? poster(st.text, st.style, st.scale, st) : typeset(st.text, st.style, st.scale, st));

  /* ---------- composition: big letters, tilted and overlapping, one small one in a second ink ---------- */
  function compose(text, sid, k, o) {
    const { find, glyph } = glyphs(sid, k, 0, 0, 0, !!(o && o.sten)); // tall letters scatter into sticks: a composition keeps them as drawn
    const R = rand(o.seed || 1);
    const chars = [...text.replace(/\s+/g, '')];
    const missing = [], made = [];
    const ANG = [0, 0, 0, 90, -90, 180, 15, -15, 30, -30];
    const accent = chars.length > 1 ? Math.floor(R() * chars.length) : -1;
    chars.forEach((ch, i) => {
      const small = i === accent;
      const t = glyph(ch, small ? Math.max(1, k - 1) : k);
      if (!t) { if (!missing.includes(ch)) missing.push(ch); return; }
      const list = app.tplItems(t, 0, 0, 0);
      const rounds = o.lines === 'two' && !small && list.length > 1 ? inkUp2(list, o.ink, o.ink2) : inkUp(list, small ? o.ink2 : o.ink);
      const b = BF.designBounds(list), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const angle = ANG[Math.floor(R() * ANG.length)];
      made.push({ ch: (find(ch) || {}).char || ch, list, rounds, cx, cy, angle, r: Math.max(b.w, b.h) / 2, small });
    });
    // walk: each letter lands overlapping the last, heading down and across
    let px = 0, py = 0, dir = R() * Math.PI * 2;
    made.forEach((m, i) => {
      if (i) {
        const prev = made[i - 1];
        dir += (R() - 0.5) * 1.6;
        const d = (prev.r + m.r) * (m.small ? 0.5 : 0.72 + R() * 0.18);
        px += Math.cos(dir) * d; py += Math.sin(dir) * d;
      }
      m.list = m.list.map((p) => {
        const q = BF.transformed(p, { angle: m.angle, cx: m.cx, cy: m.cy, dx: px - m.cx, dy: py - m.cy });
        return Object.assign(q, { uid: p.uid, pass: p.pass, group: p.group, ink: p.ink, x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 });
      });
    });
    // the small accent letter is stamped last, on top
    const order = made.filter((m) => !m.small).concat(made.filter((m) => m.small));
    const stamps = order.map((m) => ({ pieces: m.list, label: `the ${m.ch}${m.angle ? `, turned ${m.angle > 0 ? m.angle + '°' : -m.angle + '° the other way'}` : ''}`, kind: 'letter', ch: m.ch, rounds: m.rounds }));
    const all = stamps.flatMap((s) => s.pieces);
    stamps.forEach((s, i) => s.pieces.forEach((p) => { p.press = i; })); // each stamping is one press of the block
    return { stamps, all, missing, bounds: all.length ? BF.designBounds(all) : null };
  }

  /* ---------- borders ---------- */
  function baseOpts() {
    return Object.assign({}, BF.sheet.DEF, { around: 'design', designItems: word.all, margin: 10, gap: 10 });
  }
  function makeBorders() {
    const base = baseOpts();
    borders = [Object.assign({}, base)];
    for (let i = 0; i < 5; i++) borders.push(BF.sheet.randomBorder(base, 4));
  }
  function frame(i) {
    if (st.noBorder || !word.all.length) {
      const b = word.bounds || { x: 0, y: 0, w: 10, h: 10 }, m = st.layout === 'poster' ? Math.max(35, Math.round(Math.max(b.w, b.h) * 0.55)) : 15;
      const items = word.all.map((p) => Object.assign({}, p, { x: p.x - b.x + m, y: p.y - b.y + m }));
      return { W: b.w + 2 * m, H: b.h + 2 * m, stamps: [{ pieces: items, kind: 'design' }], shift: [b.x - m, b.y - m], notes: [] };
    }
    const L = BF.sheet.layout(Object.assign({}, borders[i], { designItems: word.all }));
    // the border in its own ink (a border motif that needs passes keeps them, in that ink)
    for (const s of L.stamps) if (s.kind !== 'design') s.pieces = s.pieces.map((p) => Object.assign({}, p, { ink: st.bink }));
    return L;
  }

  /* ---------- UI ---------- */
  /* the printmaker's pencil line under the print: edition on the left, title on the right (written, not stamped) */
  function pencil(L) {
    const ed = (st.edition || '').trim();
    if (!ed && st.layout !== 'poster') return '';
    const fs = Math.max(3.2, Math.min(7, L.W / 45)), y = L.H - fs * 0.9;
    const title = st.text.replace(/\s+/g, ' ').trim();
    return `<g font-family="Newsreader,Georgia,serif" font-style="italic" font-size="${fs}" fill="#6e695f" opacity=".85"><text x="${fs * 1.5}" y="${y}">${esc(ed)}</text><text x="${L.W - fs * 1.5}" y="${y}" text-anchor="end">${esc(title)}</text></g>`;
  }
  function fits(W, H) {
    const p = PAPERS.find(([, a, b]) => (W <= a && H <= b) || (W <= b && H <= a));
    return p ? p[0] : null;
  }
  function render(rebuild) {
    st.text = $('mk-text').value; st.style = $('mk-style').value; st.scale = +$('mk-scale').value; st.tall = +$('mk-tall').value; st.wide = +$('mk-wide').value; st.stag = +$('mk-stag').value; st.sten = $('mk-sten').checked; st.noBorder = $('mk-none').checked;
    st.layout = $('mk-layout').value; st.ink = $('mk-ink').value; st.ink2 = $('mk-ink2').value; st.bink = $('mk-bink').value;
    st.lines = $('mk-lines').value; st.echo = $('mk-echo').checked; st.waves = +$('mk-waves').value; st.turns = +$('mk-turns').value; st.joins = $('mk-joins').checked;
    st.over = +$('mk-over').value; st.cap = $('mk-cap').checked; st.pop = $('mk-pop').checked;
    st.edition = $('mk-edition').value;
    store.set('bf.make', st);
    const comp = st.layout === 'comp';
    const poster = st.layout === 'poster';
    for (const id of ['mk-echo-l', 'mk-waves-l', 'mk-turns-l', 'mk-pop-l']) $(id).hidden = comp || poster;
    $('mk-over-l').hidden = comp;
    $('mk-cap-l').hidden = comp || poster || !capFrom(st.style); // a drop cap needs a taller style to borrow from
    $('mk-tall-l').hidden = $('mk-wide-l').hidden = $('mk-stag-l').hidden = comp || !BF.TALL_STYLES.includes(st.style); // Standard and Curved stretch cleanly

    $('mk-again').hidden = !comp;
    $('mk-ink2-l').firstChild.textContent = comp ? 'Small letter ' : 'Second ink ';
    if (rebuild) { word = build(); if (!st.noBorder && word.all.length) makeBorders(); }
    if (!word.all.length) {
      $('mk-borders').innerHTML = ''; $('mk-view').innerHTML = ''; $('mk-go').disabled = true;
      $('mk-info').textContent = 'Type some letters to start.';
      return;
    }
    $('mk-borders').hidden = $('mk-shuffle').hidden = st.noBorder;
    if (!st.noBorder) {
      $('mk-borders').innerHTML = borders.map((_, i) => {
        const L = frame(i);
        return `<button class="gl mk-b" data-b="${i}" aria-pressed="${i === chosen}" aria-label="Border ${i + 1}">${BF.sheet.sheetSVG(L, 'view', true, { joins: st.joins })}</button>`;
      }).join('');
    }
    const L = frame(chosen);
    $('mk-view').setAttribute('viewBox', `0 0 ${fmt(L.W)} ${fmt(L.H)}`);
    $('mk-view').innerHTML = BF.sheet.sheetSVG(L, 'view', true, { joins: st.joins, grain: true }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '') + pencil(L);
    const letters = word.stamps.filter((x) => x.kind === 'letter').length, waves = word.stamps.filter((x) => x.kind === 'wave').length, border = L.stamps.filter((s) => s.kind !== 'design').length;
    const overs = word.stamps.filter((x) => x.kind === 'over').length, turns = word.stamps.filter((x) => x.kind === 'turn').length;
    const paper = fits(L.W, L.H);
    $('mk-info').innerHTML = `<strong>${fmt(L.W)} × ${fmt(L.H)} mm</strong>${paper ? `, fits on ${paper}` : ', bigger than A2: try fewer letters a line'}. ${letters} letter${letters === 1 ? '' : 's'}${stagOf(st.style, st) && st.layout !== 'comp' ? ', staggered' : ''}${st.sten ? ', stencil gaps' : ''}${overs ? (st.over === 2 ? ', carved' : ', overprinted') : ''}${word.stamps.some((x) => x.accent) ? ', one accent' : ''}${waves ? `, ${waves} wave curves` : ''}${turns ? `, ${turns} quarter rings at random turns` : ''}${border ? ` and ${border} border stampings` : ''}.` +
      (word.missing.length ? ` <span class="warn-t">No ${esc(word.missing.join(' '))} in this style, so left out.</span>` : '');
    $('mk-go').disabled = false;
  }
  // the ink menus offer the pads you own (plus any ink this design already uses)
  function inkOptions() {
    const own = app.ownedInks(), use = new Set(own.concat([st.ink, st.ink2, st.bink]));
    const html = Object.entries(app.INK_NAMES).filter(([k]) => use.has(k)).map(([k, v]) => `<option value="${k}">${v[0]}${own.includes(k) ? '' : ' (not in your inks)'}</option>`).join('');
    for (const id of ['mk-ink', 'mk-ink2', 'mk-bink']) $(id).innerHTML = html;
  }
  function fill() {
    inkOptions();
    $('mk-text').value = st.text; $('mk-style').value = st.style; $('mk-scale').value = String(st.scale); $('mk-tall').value = String(st.tall || 0); $('mk-wide').value = String(st.wide || 0); $('mk-stag').value = String(st.stag || 0); $('mk-sten').checked = !!st.sten; $('mk-none').checked = !!st.noBorder;
    $('mk-ink').value = st.ink; $('mk-ink2').value = st.ink2; $('mk-bink').value = st.bink; $('mk-layout').value = st.layout;
    $('mk-lines').value = st.lines; $('mk-echo').checked = !!st.echo; $('mk-waves').value = String(st.waves); $('mk-turns').value = String(st.turns || 0); $('mk-joins').checked = st.joins !== false;
    $('mk-over').value = String(st.over || 0); $('mk-cap').checked = !!st.cap; $('mk-pop').checked = !!st.pop;
    $('mk-edition').value = st.edition || '';
  }
  function open(keep) {
    $('mk-style').innerHTML = BF.STYLES.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
    inkOptions();
    fill();
    app.closeSheets(); $('sheet-make').hidden = false;
    if (keep === true && word && word.all.length) render(false); else { chosen = 0; render(true); }
    remember();
    renderLikes(); showIdeas();
  }

  /* ---------- inspiration: surprise me, back and forward, likes ---------- */
  const PALETTES = [['vermilion', 'blue'], ['black', 'vermilion'], ['navy', 'coral'], ['black', 'marigold'], ['green', 'coral'], ['blue', 'marigold'], ['black', 'navy'], ['vermilion', 'black'], ['coral', 'navy']];
  const WORDS = ['HELLO', 'DEEP\nEND', 'yes!', 'LOVE', 'HERE', 'Good\nday', 'START', 'HOME'];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const snap = () => ({ st: Object.assign({}, st), borders: borders.map((b) => { const c = Object.assign({}, b); delete c.designItems; return c; }), chosen });
  const key = (x) => JSON.stringify([x.st, x.borders[x.chosen] || null]);
  let hist = [], hi = -1;
  function remember() {
    if (!word || !word.all.length) return;
    const x = snap();
    if (hi >= 0 && key(hist[hi]) === key(x)) { hist[hi] = x; return navState(); }
    hist = hist.slice(0, hi + 1); hist.push(x); if (hist.length > 60) hist.shift(); hi = hist.length - 1;
    navState();
  }
  function restore(x) {
    st = Object.assign({}, x.st); fill();
    word = build();
    borders = x.borders.map((b) => Object.assign({}, b)); chosen = x.chosen;
    if (!st.noBorder && word.all.length && !borders.length) makeBorders();
    render(false); navState();
  }
  function navState() {
    $('mk-back').disabled = hi <= 0; $('mk-fwd').disabled = hi >= hist.length - 1;
    const liked = word && word.all.length ? isHearted() : false;
    $('mk-like').setAttribute('aria-pressed', String(liked)); $('mk-like').textContent = liked ? '♥ Hearted' : '♡ Heart';
  }
  function palettes() {
    const own = app.ownedInks();
    const ok = PALETTES.filter(([a, b]) => own.includes(a) && own.includes(b));
    if (ok.length) return ok;
    const pairs = [];
    for (const a of own) for (const b of own) if (a !== b) pairs.push([a, b]);
    return pairs.length ? pairs : [[own[0], own[0]]];
  }
  function surprise(rng) {
    const R = rng || Math.random;
    surpriseState(R);
    fill(); render(true);
    if (!st.noBorder) { chosen = Math.floor(R() * borders.length); render(false); }
    remember();
    return idea();
  }
  /* a new look in st alone: style, layout, inks, a trick; nothing drawn */
  function surpriseState(R) {
    const pk = (a) => a[Math.floor(R() * a.length)];
    const text = st.text.trim() ? st.text : pk(WORDS).replace(/\\n/g, '\n');
    const [a, b] = pk(palettes());
    const n = text.replace(/\s/g, '').length;
    const u = R();
    const layout = n >= 2 && n <= 8 && u < 0.25 ? 'comp' : n >= 2 && u < 0.4 ? 'poster' : 'lines';
    Object.assign(st, {
      text, style: pk(BF.STYLES).id, layout,
      scale: 1, // the TypeBook letters print cleanest; poster sizes stay a choice
      tall: layout !== 'comp' && R() < 0.3 ? pk([40, 60, 80]) : 0, // only Standard and Curved stretch
      wide: layout !== 'comp' && R() < 0.2 ? pk([20, 40]) : 0,
      stag: layout !== 'comp' && R() < 0.15 ? pk([1, -1]) : 0,
      sten: R() < 0.12,
      ink: a, ink2: b, bink: pk([a, b, a]),
      lines: a === b ? 'one' : pk(['one', 'one', 'alt', 'last', 'two', 'curves']), echo: layout === 'lines' && R() < 0.2,
      waves: layout === 'lines' && R() < 0.25 ? pk([1, 2]) : 0, turns: 0, noBorder: layout === 'poster' || R() < 0.4,
      seed: 1 + Math.floor(R() * 999),
    });
    // a printmaker's trick, about every other time
    const tricks = [];
    if (layout !== 'comp' && a !== b) tricks.push(() => { st.over = pk([5, 5, 10]); }, () => { st.lines = pk(['two', 'curves']); }, () => { st.over = 2; st.lines = 'one'; }, () => { st.lines = 'accent'; });
    if (layout === 'lines') tricks.push(() => { st.turns = pk([1, 2]); st.waves = 0; });
    if (layout === 'lines' && a !== b) tricks.push(() => { st.pop = true; });
    if (layout === 'lines' && a !== b && n >= 3) tricks.push(() => { st.style = pk(['grotesque', 'bauhaus', 'lowercase']); st.cap = true; st.tall = st.wide = 0; });
    st.over = 0; st.cap = false; st.pop = false;
    if (tricks.length && R() < 0.55) pk(tricks)();
  }
  /* the idea in words, for the toast */
  function idea() {
    const s = BF.STYLES.find((x) => x.id === st.style);
    const bits = [s ? s.name : st.style];
    if (st.layout === 'comp') bits.push('a composition'); else if (st.layout === 'poster') bits.push('one letter');
    if (st.layout !== 'comp' && BF.TALL_STYLES.includes(st.style)) { if (st.stag) bits.push('staggered'); else { if (st.tall) bits.push('tall'); if (st.wide) bits.push('wide'); } }
    if (st.sten) bits.push('stencil');
    if (st.cap && capFrom(st.style) && st.layout === 'lines') bits.push('big first letter');
    if (st.pop && st.layout === 'lines') bits.push('vowels stand out');
    const many = st.layout === 'lines' && st.text.trim().includes('\n');
    if (st.lines === 'two') bits.push('two-tone'); else if (st.lines === 'curves') bits.push('curves in the second ink'); else if (many && st.lines === 'alt') bits.push('lines take turns'); else if (many && st.lines === 'last') bits.push('last line in the second ink');
    if (st.lines === 'accent' && st.layout !== 'comp') bits.push('one accent');
    if (st.over && st.layout !== 'comp') bits.push(st.over === 10 ? 'doubled' : st.over === 2 ? 'carved' : 'overprinted');
    if (st.echo && st.layout === 'lines') bits.push('echo'); if (st.waves && st.layout === 'lines') bits.push('waves'); if (st.turns && st.layout === 'lines') bits.push('random turns');
    bits.push(`${(app.INK_NAMES[st.ink] || [st.ink])[0].toLowerCase()} and ${(app.INK_NAMES[st.ink2] || [st.ink2])[0].toLowerCase()}`);
    bits.push(st.noBorder ? 'no border' : 'a border');
    return bits.join(', ');
  }
  /* today's idea: the same surprise all day (from the date), on your words */
  function today() {
    const d = new Date(), seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
    const what = surprise(rand(seed));
    app.toast(`Today's idea, ${d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}: ${what}`);
  }
  /* remix: keep the words and the layout, change two things */
  function remix() {
    const moves = [
      () => { [st.ink, st.ink2] = [st.ink2, st.ink]; return 'inks swapped'; },
      () => { const o = ['one', 'alt', 'last', 'two'].filter((x) => x !== st.lines); st.lines = pick(o); return 'colours'; },
      () => { const o = BF.STYLES.map((x) => x.id).filter((x) => x !== st.style); st.style = pick(o); return 'letters'; },
      () => { st.seed = 1 + Math.floor(Math.random() * 999); return 'arrangement'; },
      () => { const [a, b] = pick(palettes()); st.ink = a; st.ink2 = b; return 'new inks'; },
      () => { st.noBorder = !st.noBorder; return st.noBorder ? 'no border' : 'a border'; },
      () => { st.sten = !st.sten; return st.sten ? 'stencil gaps' : 'no stencil gaps'; },
    ];
    if (st.layout !== 'comp' && BF.TALL_STYLES.includes(st.style)) moves.push(() => { st.tall = st.tall ? 0 : 60; return st.tall ? 'tall letters' : 'letters as drawn'; }, () => { st.wide = st.wide ? 0 : 40; return st.wide ? 'wide letters' : 'width as drawn'; }, () => { st.stag = st.stag ? 0 : pk([1, -1]); return st.stag ? 'staggered letters' : 'letters unstaggered'; });
    if (st.layout === 'lines') moves.push(() => { st.waves = st.waves ? 0 : 1; return st.waves ? 'waves' : 'no waves'; }, () => { st.echo = !st.echo; return st.echo ? 'echo' : 'no echo'; },
      () => { st.pop = !st.pop; return st.pop ? 'vowels stand out' : 'vowels plain'; },
      () => { st.turns = st.turns ? 0 : 1; st.seed = 1 + Math.floor(Math.random() * 999); return st.turns ? 'random turns' : 'no random turns'; });
    if (st.layout === 'lines' && capFrom(st.style)) moves.push(() => { st.cap = !st.cap; return st.cap ? 'big first letter' : 'no big first letter'; });
    if (st.layout !== 'comp') moves.push(() => { st.over = st.over ? 0 : pick([5, 10]); return st.over ? (st.over === 10 ? 'doubled' : 'overprint') : 'no overprint'; },
      () => { st.over = st.over === 2 ? 0 : 2; return st.over ? 'carved' : 'not carved'; },
      () => { st.lines = st.lines === 'accent' ? 'one' : 'accent'; st.seed = 1 + Math.floor(Math.random() * 999); return st.lines === 'accent' ? 'one accent' : 'one ink'; },
      () => { st.lines = st.lines === 'curves' ? 'one' : 'curves'; return st.lines === 'curves' ? 'curves in the second ink' : 'one ink'; });
    const picked = []; const pool = moves.slice(), was = JSON.stringify(st);
    // two moves, and more if they happened to cancel out
    while ((picked.length < 2 || JSON.stringify(st) === was) && pool.length) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]());
    fill(); render(true);
    if (!st.noBorder) { chosen = Math.floor(Math.random() * borders.length); render(false); }
    remember();
    app.toast('Remix: ' + picked.join(', '));
  }
  /* ---------- your prints: hearted and stamped looks, kept on this device ---------- */
  const PK = 'bf.prints';
  function prints() {
    let P = store.get(PK, null);
    if (!Array.isArray(P)) { // likes from before become hearted prints
      P = store.get('bf.make.likes', []).map((l, i) => ({ id: 'p' + Date.now().toString(36) + i, snap: l.snap, hearted: true, at: Date.now() - i, boards: [] }));
      store.set(PK, P);
    }
    return P;
  }
  const savePrints = (P) => store.set(PK, P);
  const findPrint = (x) => prints().find((p) => key(p.snap) === key(x));
  function upsert(x, patch) {
    const P = prints(), k = key(x);
    let p = P.find((q) => key(q.snap) === k);
    if (!p) { p = { id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), snap: JSON.parse(JSON.stringify(x)), at: Date.now(), boards: [] }; P.unshift(p); }
    Object.assign(p, patch);
    if (!p.hearted && !p.stamped && !(p.boards || []).length) P.splice(P.indexOf(p), 1);
    savePrints(P);
    return P.includes(p) ? p : null;
  }
  const heart = (x, on) => upsert(x || snap(), { hearted: on !== false });
  const isHearted = (x) => { const p = findPrint(x || snap()); return !!(p && p.hearted); };
  function removePrint(id) { savePrints(prints().filter((p) => p.id !== id)); }
  function boardsList() { return store.get('bf.boards', []); }
  function addBoard(name) { const B = boardsList(); if (name && !B.includes(name)) { B.push(name); store.set('bf.boards', B); } return B; }
  function toBoard(x, name, on) {
    const p = findPrint(x) || upsert(x, { hearted: true });
    const b = new Set(p.boards || []); if (on === false) b.delete(name); else { b.add(name); addBoard(name); }
    return upsert(x, { boards: [...b] });
  }
  function backup() { return { blockface: 'prints', version: 1, prints: prints(), boards: boardsList() }; }
  function restoreBackup(d) {
    if (!d || !Array.isArray(d.prints)) throw new Error('Not a BlockFace backup');
    const P = prints(), have = new Set(P.map((p) => key(p.snap)));
    let n = 0;
    for (const p of d.prints) if (p && p.snap && p.snap.st && !have.has(key(p.snap))) { P.push(p); n++; }
    savePrints(P); (d.boards || []).forEach(addBoard);
    return n;
  }
  const likes = () => prints().filter((p) => p.hearted).map((p) => ({ snap: p.snap, svg: '' }));
  function toggleLike() {
    const on = !isHearted();
    heart(snap(), on);
    renderLikes(); navState();
    app.toast(on ? 'Hearted: it is in Your prints' : 'Removed from your hearts');
  }
  /* a look drawn without touching what is on screen */
  const lookSVG = () => BF.sheet.sheetSVG(frame(chosen), 'view', true, { joins: st.joins, grain: true });
  function withState(fn) {
    const save = [st, word, borders, chosen];
    try { return fn(); } finally { [st, word, borders, chosen] = save; }
  }
  function snapSVG(x) {
    return withState(() => {
      st = Object.assign({}, x.st); word = build();
      borders = (x.borders || []).map((b) => Object.assign({}, b)); chosen = x.chosen || 0;
      if (!st.noBorder && word.all.length && !borders[chosen]) { makeBorders(); chosen = 0; }
      return word.all.length ? lookSVG() : '';
    });
  }
  /* deal n looks for these words; keep holds what stays: letters, inks, border */
  function deal(n, keep, text, rng) {
    keep = keep || {}; const R = rng || Math.random;
    const base = Object.assign({}, st, text != null ? { text } : {}), bb = borders.map((b) => Object.assign({}, b)), bc = chosen;
    const out = [];
    withState(() => {
      for (let i = 0; i < n * 2 && out.length < n; i++) {
        st = Object.assign({}, base); surpriseState(R);
        if (keep.letters) for (const k of ['style', 'tall', 'wide', 'stag', 'sten', 'layout', 'scale']) st[k] = base[k];
        if (keep.inks) for (const k of ['ink', 'ink2', 'bink']) st[k] = base[k];
        if (keep.border) st.noBorder = base.noBorder;
        word = build();
        if (!word.all.length) continue;
        if (keep.border && !base.noBorder && bb[bc]) { borders = bb.map((b) => Object.assign({}, b)); chosen = bc; }
        else { borders = []; chosen = 0; if (!st.noBorder) { makeBorders(); chosen = 1 + Math.floor(R() * (borders.length - 1)); } }
        const x = snap();
        if (out.some((o) => key(o.snap) === key(x))) continue;
        out.push({ snap: x, svg: lookSVG(), idea: idea() });
      }
    });
    return out;
  }
  /* change the look on screen, keeping its border */
  function set(patch) {
    Object.assign(st, patch);
    fill(); word = build();
    if (!st.noBorder && word.all.length && !borders[chosen]) { makeBorders(); chosen = 1; }
    render(false); remember();
  }
  function newBorder(wavy) {
    st.noBorder = false; fill(); word = build(); makeBorders();
    if (wavy) { const base = baseOpts(); for (let i = 0; i < 8; i++) { const r = BF.sheet.randomBorder(base, 4); if (/^g:/.test(r.edge)) { borders[1] = r; break; } } }
    chosen = wavy ? 1 : 1 + Math.floor(Math.random() * (borders.length - 1)); render(false); remember();
  }
  function current() {
    return { snap: snap(), svg: word && word.all.length ? lookSVG() : '', idea: idea(), info: $('mk-info').textContent, presses: word ? word.stamps.length + (st.noBorder ? 0 : frame(chosen).stamps.filter((s) => s.kind !== 'design').length) : 0 };
  }
  function load(x) { restore(x); remember(); }
  function renderLikes() {
    const L = likes();
    $('mk-likes-box').hidden = !L.length;
    $('mk-likes').innerHTML = L.slice(0, 24).map((l, i) => `<div class="mk-lk"><button class="gl" data-like="${i}" aria-label="Open liked design ${i + 1}">${snapSVG(l.snap) || esc(l.snap.st.text)}</button><button class="x" data-unlike="${i}" aria-label="Remove from likes">×</button></div>`).join('');
  }

  /* ---------- ideas: words to try, and things to say ---------- */
  const PHRASES = ['HELLO\nSUNSHINE', 'GOOD\nMOOD', 'SUNDAY', 'HAPPY\nDAYS', 'STAY WILD', 'OH YES', 'ECHO', 'BE KIND', 'ALL GOOD', 'THANK\nYOU', 'LOVE\nYOU', 'CHEERS', 'NO RUSH', 'SLOW\nDOWN', 'HOME\nSWEET\nHOME', 'GOOD\nLUCK', 'WELL\nDONE', 'HI THERE', 'BON\nVOYAGE', 'CIAO', 'OLÉ!', '¡HOLA!', 'CAFÉ', 'OPEN', 'FRESH', 'SOUP', 'JOY', 'YES\nPLEASE', 'HAPPY\nBIRTHDAY', 'XO', 'DREAM\nBIG', 'KEEP\nGOING', 'MERCI', 'SEE YOU\nSOON', 'make\nthings', 'good\nmorning', 'hello', 'wish you\nwere here', 'night\nowl', 'LET\'S GO!'];
  const TRIES = ['overprint', 'doubled', 'carved', 'one accent', 'random turns', 'big first letter', 'vowels stand out', 'curves in the second ink', 'two-tone', 'navy and coral', 'black and marigold', 'green and blue', 'swap inks', 'wavy border', 'new border', 'no border', 'tall letters', 'wide letters', 'staggered', 'stencil', 'combination', 'grotesque', 'bauhaus', 'lowercase', 'tilted', 'one letter', 'waves', 'echo', 'bigger', 'say "good mood"', 'remix', 'surprise me'];
  const some = (a, n) => { const c = a.slice(), out = []; while (out.length < n && c.length) out.push(c.splice(Math.floor(Math.random() * c.length), 1)[0]); return out; };
  function showIdeas() {
    $('mk-ideas').innerHTML = some(PHRASES, 7).map((w) => `<button type="button" data-word="${esc(w)}">${esc(w.replace(/\n/g, ' '))}</button>`).join('') + '<button type="button" class="more" data-more="words" aria-label="More words">↻</button>';
    $('mk-tries').innerHTML = some(TRIES, 7).map((w) => `<button type="button" data-say="${esc(w)}">${esc(w)}</button>`).join('') + '<button type="button" class="more" data-more="tries" aria-label="More things to say">↻</button>';
  }
  const INK_WORDS = { red: 'vermilion', vermilion: 'vermilion', orange: 'vermilion', coral: 'coral', pink: 'coral', salmon: 'coral', yellow: 'marigold', gold: 'marigold', marigold: 'marigold', mustard: 'marigold', green: 'green', blue: 'blue', navy: 'navy', 'dark blue': 'navy', indigo: 'navy', black: 'black' };
  /* read what was typed and change the print: words in quotes (or after "say") become the
     text; known words change the letters, colours, tricks, layout and border; "no" or
     "without" in front turns a thing off. Several at once is fine: "slab, navy and coral". */
  function tell(raw) {
    const said = [], off = (re) => new RegExp(`\\b(?:no|without|not|plain|remove)\\s+(?:the\\s+)?(?:${re})`).test(t);
    let t = ' ' + raw.toLowerCase().replace(/[’']/g, "'") + ' ';
    let border = null, after = null;
    const q = raw.match(/["“”‘«](.+?)["“”’»]/) || raw.match(/\b(?:say|write|text|words?)[:\s]+(.+)$/i);
    if (q) {
      const words = q[1].trim();
      st.text = words.replace(/\s*\/\s*/g, '\n'); said.push(`words: ${words}`);
      t = t.replace(q[0].toLowerCase(), ' ');
    }
    const has = (re) => new RegExp(`\\b(?:${re})\\b`).test(t);
    if (has('surprise|shuffle everything|anything|inspire')) { after = 'surprise'; }
    else if (has('remix|mix it up')) { after = 'remix'; }
    if (has('undo|go back')) { after = 'back'; }
    // letters
    for (const s of BF.STYLES) if (has(s.name.toLowerCase())) { st.style = s.id; said.push(s.name); }
    if (has('small letters|lower ?case')) { st.style = 'lowercase'; if (!said.includes('Lowercase')) said.push('Lowercase'); }
    if (has('tall(?:er)?(?: letters)?|stretch(?:ed)?')) { if (off('tall|stretch')) { st.tall = 0; said.push('height as drawn'); } else { const sw = !BF.TALL_STYLES.includes(st.style); if (sw) st.style = 'standard'; st.tall = has('tallest') ? 80 : 60; said.push(sw ? 'tall letters (in Standard: only Standard and Curved stretch)' : 'tall letters'); } }
    if (has('stencil(?:led)?(?: gaps)?|gaps')) { if (off('stencil|gaps')) { st.sten = false; said.push('no stencil gaps'); } else { st.sten = true; said.push('stencil gaps'); } }
    if (has('stagger(?:ed)?|stepped|step(?:ped)? (?:left|right)')) { if (off('stagger|stepped|step')) { st.stag = 0; said.push('letters unstaggered'); } else { const sw = !BF.TALL_STYLES.includes(st.style); if (sw) st.style = 'standard'; st.stag = has('left') ? -1 : 1; said.push(sw ? 'staggered letters (in Standard: only Standard and Curved stagger)' : 'staggered letters'); } }
    if (has('wide(?:r)?(?: letters)?|broad')) { if (off('wide|broad')) { st.wide = 0; said.push('width as drawn'); } else { const sw = !BF.TALL_STYLES.includes(st.style); if (sw) st.style = 'standard'; st.wide = 40; said.push(sw ? 'wide letters (in Standard: only Standard and Curved stretch)' : 'wide letters'); } }
    if (has('bigger|poster|huge|large')) { st.scale = 2; said.push('poster size'); }
    if (has('smaller|normal size|typebook size')) { st.scale = 1; said.push('TypeBook size'); }
    // layout
    if (has('tilted|composition|scattered|messy|jumble')) { st.layout = 'comp'; st.seed = 1 + Math.floor(Math.random() * 999); said.push('composition'); }
    else if (has('one letter|single letter|just the first')) { st.layout = 'poster'; said.push('one letter'); }
    else if (has('in lines|centred|centered|straight')) { st.layout = 'lines'; said.push('lines'); }
    // tricks
    if (has('carved?|carving|engraved?|relief|shadow(?:ed|s)?|drop shadow')) {
      if (off('carved?|carving|engraved?|relief|shadow')) { st.over = 0; said.push('not carved'); }
      else { st.over = 2; if (st.layout === 'comp') st.layout = 'lines'; said.push('carved'); }
    } else if (has('overprint(?:ed)?|riso(?:graph)?|offset|misprint(?:ed)?|double[d]?')) {
      if (off('overprint|riso|offset|misprint|double')) { st.over = 0; said.push('no overprint'); }
      else { st.over = has('double[d]?|misprint(?:ed)?') ? 10 : 5; if (st.layout === 'comp') st.layout = 'lines'; said.push(st.over === 10 ? 'doubled' : 'overprint'); }
    }
    if (has('big first(?: letter)?|drop ?cap|initial|big start')) {
      if (off('big first|drop ?cap|initial|big start')) { st.cap = false; said.push('no big first letter'); }
      else { if (!capFrom(st.style)) { st.style = 'grotesque'; st.tall = st.wide = 0; } st.layout = 'lines'; st.cap = true; said.push('big first letter'); }
    }
    if (has('vowels?(?: stand out| pop)?')) { if (off('vowels?')) { st.pop = false; said.push('vowels plain'); } else { st.pop = true; st.layout = 'lines'; said.push('vowels stand out'); } }
    if (has('(?:one|single|an?) accent|accent')) { if (off('(?:one |single |an? )?accent')) { st.lines = 'one'; said.push('no accent'); } else { st.lines = 'accent'; if (st.layout === 'comp') st.layout = 'lines'; st.seed = 1 + Math.floor(Math.random() * 999); said.push('one accent'); } }
    else if (has('two[- ]?tone|two colou?rs? letters')) { st.lines = 'two'; said.push('two-tone'); }
    else if (has('curves?|curvy|round bits')) { st.lines = off('curves?|curvy') ? 'one' : 'curves'; said.push(st.lines === 'curves' ? 'curves in the second ink' : 'one ink'); }
    else if (has('one (?:ink|colou?r)|single (?:ink|colou?r)|mono')) { st.lines = 'one'; st.over = 0; st.pop = false; st.cap = false; said.push('one ink'); }
    else if (has('alternate|take turns|stripes?')) { st.lines = 'alt'; said.push('lines take turns'); }
    if (has('echo')) { st.echo = !off('echo'); if (st.echo) st.layout = 'lines'; said.push(st.echo ? 'echo' : 'no echo'); }
    if (has('waves?|wavy lines?') && !has('wavy border|wave border')) { if (off('waves?|wavy')) { st.waves = 0; said.push('no waves'); } else { st.waves = has('two waves|more waves|double waves') ? 2 : 1; st.layout = 'lines'; said.push(st.waves === 2 ? 'two rows of waves' : 'waves'); } }
    if (has('random turns?|turned rings|quarter rings?|truchet')) { if (off('random turns?|turned rings|quarter rings?|truchet')) { st.turns = 0; said.push('no random turns'); } else { st.turns = has('two rows|more turns|lots') ? 2 : 1; st.layout = 'lines'; st.seed = 1 + Math.floor(Math.random() * 999); said.push('random turns'); } }
    // inks: the first colour named is the ink, the second the second ink
    const inks = [];
    const re = /\b(dark blue|red|vermilion|orange|coral|pink|salmon|yellow|gold|marigold|mustard|green|blue|navy|indigo|black)\b/g;
    let m; while ((m = re.exec(t))) { const k = INK_WORDS[m[1]]; if (!inks.includes(k)) inks.push(k); }
    const borderInk = /\b(dark blue|red|vermilion|orange|coral|pink|salmon|yellow|gold|marigold|mustard|green|blue|navy|indigo|black)\s+border\b/.exec(t);
    if (borderInk) { st.bink = INK_WORDS[borderInk[1]]; inks.splice(inks.indexOf(st.bink), 1); said.push(`${borderInk[1]} border`); }
    if (inks[0]) { st.ink = inks[0]; said.push(`${(app.INK_NAMES[st.ink] || [st.ink])[0].toLowerCase()} ink`); }
    if (inks[1]) { st.ink2 = inks[1]; said.push(`${(app.INK_NAMES[st.ink2] || [st.ink2])[0].toLowerCase()} second ink`); }
    if (has('swap(?: the)? (?:inks|colou?rs)|switch(?: the)? (?:inks|colou?rs)')) { [st.ink, st.ink2] = [st.ink2, st.ink]; said.push('inks swapped'); }
    if (has('new colou?rs|new inks|other colou?rs')) { const o = palettes().filter(([a, b]) => a !== st.ink || b !== st.ink2); const [a, b] = pick(o.length ? o : palettes()); st.ink = a; st.ink2 = b; said.push('new inks'); }
    // border
    if (/\b(?:no|without|remove(?: the)?) border\b/.test(t)) { st.noBorder = true; said.push('no border'); }
    else if (has('wavy border|wave border|groovy border|curvy border')) { border = 'wavy'; said.push('wavy border'); }
    else if (has('(?:new|another|different|shuffle(?: the)?|random) border|borders|frame|add(?: a)? border|border')) { border = 'new'; said.push('new border'); }
    if (after === 'surprise') { $('mk-text').value = st.text; fill(); return 'Idea: ' + surprise(); }
    if (after === 'remix') { fill(); remix(); return ''; }
    if (after === 'back') { $('mk-back').click(); return 'Back'; }
    if (!said.length) return null;
    fill(); render(true);
    if (border) {
      st.noBorder = false; $('mk-none').checked = false; render(true);
      if (border === 'wavy') {
        // a border whose edge motif is one of the wavy ones
        const base = baseOpts();
        for (let i = 0; i < 6; i++) { const r = BF.sheet.randomBorder(base, 4); if (/^g:/.test(r.edge)) { borders[1] = r; break; } }
      } else makeBorders();
      chosen = 1; render(false);
    }
    remember();
    return said.join(', ');
  }
  $('mk-say-f').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('mk-say').value.trim(); if (!v) return;
    const r = tell(v);
    if (r === null) app.toast(`Didn't catch that. Try: ${some(TRIES, 3).join(', ')}`);
    else { if (r) app.toast(r); $('mk-say').value = ''; }
  });
  $('mk-tries').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.more) return showIdeas();
    const r = tell(b.dataset.say); if (r) app.toast(r);
  });
  $('mk-ideas').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.more) return showIdeas();
    $('mk-text').value = b.dataset.word; chosen = Math.min(chosen, 5); render(true); remember();
  });

  function go() {
    const L = frame(chosen);
    const [sx, sy] = L.shift || [0, 0];
    const counts = {}; const totals = {};
    for (const s of L.stamps) totals[s.kind] = (totals[s.kind] || 0) + 1;
    const stamps = word.stamps.map((s) => ({ pieces: s.pieces, label: s.label }));
    app.opts.ink = 'pass'; const pv = $('pv-ink'); if (pv) pv.value = 'pass';
    for (const s of L.stamps) {
      if (s.kind === 'design') continue;
      counts[s.kind] = (counts[s.kind] || 0) + 1;
      const n = counts[s.kind], of = totals[s.kind];
      const label = s.kind === 'edge' ? `border stamp ${n} of ${of}` : s.kind === 'corner' ? `corner ${n} of ${of}` : s.kind === 'rule' ? `ruled line, bar ${n} of ${of}` : `stamp ${n}`;
      stamps.push({ label, pieces: s.pieces.map((p) => Object.assign({}, p, { x: Math.round((p.x + sx) * 100) / 100, y: Math.round((p.y + sy) * 100) / 100, group: p.group || 0 })) });
    }
    upsert(snap(), { stamped: Date.now(), at: Date.now() });
    const had = app.design.items.length;
    app.closeSheets();
    app.addStampings(stamps, 'all');
    app.select([]);
    if (had) app.toast('Your old board is replaced: Undo brings it back');
    BF.build.open();
  }

  let typing;
  $('mk-text').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { chosen = Math.min(chosen, 5); render(true); remember(); }, 350); });
  for (const id of ['mk-style', 'mk-scale', 'mk-tall', 'mk-wide', 'mk-stag', 'mk-sten', 'mk-ink', 'mk-ink2', 'mk-bink', 'mk-none', 'mk-layout', 'mk-lines', 'mk-echo', 'mk-waves', 'mk-turns', 'mk-joins', 'mk-over', 'mk-cap', 'mk-pop']) $(id).onchange = () => { render(true); remember(); };
  $('mk-again').onclick = () => { st.seed = (st.seed || 1) + 1; render(true); remember(); };
  $('mk-surprise').onclick = () => app.toast('Idea: ' + surprise());
  $('mk-today').onclick = today;
  $('mk-remix').onclick = remix;
  $('mk-edition').addEventListener('input', () => render(false));
  $('mk-back').onclick = () => { if (hi > 0) restore(hist[--hi]); };
  $('mk-fwd').onclick = () => { if (hi < hist.length - 1) restore(hist[++hi]); };
  $('mk-like').onclick = toggleLike;
  $('mk-likes').addEventListener('click', (e) => {
    const o = e.target.closest('[data-like]'), x = e.target.closest('[data-unlike]');
    if (x) { heart(likes()[+x.dataset.unlike].snap, false); renderLikes(); navState(); return; }
    if (o) { restore(likes()[+o.dataset.like].snap); remember(); }
  });
  $('mk-cons').onclick = () => { const L = frame(chosen); BF.modular.exportSheet(L.stamps.flatMap((x) => x.pieces), st.text.split(/\n/)[0]); };
  $('mk-shuffle').onclick = () => { makeBorders(); chosen = 1; render(false); remember(); };
  $('mk-borders').addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (b) { chosen = +b.dataset.b; render(false); remember(); } });
  $('mk-go').onclick = go;
  $('mk-style').innerHTML = BF.STYLES.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join(''); // the flow sets looks before this sheet is ever opened
  $('btn-make').onclick = () => open();
  BF.make = { deal, load, set, current, newBorder, snapSVG, prints, heart, isHearted, findPrint, removePrint, boards: boardsList, addBoard, toBoard, backup, restoreBackup, key, PALETTES, palettes, open, typeset, compose, poster, go, surprise, today, remix, toggleLike, tell, get st() { return st; }, back: () => $('mk-back').click(), get history() { return hist; }, get word() { return word; }, get chosen() { return chosen; } };
})();
