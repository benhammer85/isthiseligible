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
  let st = Object.assign({ text: 'HELLO', style: 'slab', scale: 1, tall: 0, wide: 0, layout: 'lines', ink: 'vermilion', ink2: 'blue', bink: 'vermilion', lines: 'one', echo: false, waves: 0, joins: true, seed: 1, border: 0, noBorder: false }, store.get('bf.make', {}));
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
    const A = sorted.filter((_, i) => i % 2 === 0), B = sorted.filter((_, i) => i % 2 === 1);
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
  function glyphs(sid, k, tall = 0, wide = 0) {
    const tpls = tall || wide ? BF.tall(sid, tall, wide) : app.tplByStyle(sid);
    const find = (ch) => tpls.find((t) => t.char === ch) || tpls.find((t) => t.char === ch.toUpperCase()) || tpls.find((t) => t.char === ch.toLowerCase());
    const punct = (ch) => { const s = (BF.SHAPES || []).find((x) => x.cat === 'punct' && x.ch === ch); return s && { style: 'shape', char: s.id, pieces: s.pieces }; };
    const glyph = (ch, kk = k) => {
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
  function typeset(text, sid, k, o) {
    o = Object.assign({ ink: 'vermilion', ink2: 'blue', lines: 'one', echo: false, waves: 0 }, typeof o === 'object' ? o : { ink: NUM[(o || 1) - 1] });
    const { tpls, find, glyph } = glyphs(sid, k, tallOf(sid, o), wideOf(sid, o));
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
    lines.forEach((line, li) => {
      // an echo line sits close under the line it repeats
      const base = li * lead - (o.echo && li === lines.length - 1 && li > 0 ? (desc + 10 * k) : 0) + capH;
      let x = 0; const ls = [];
      for (const ch of line) {
        if (ch === ' ') { x += space; continue; }
        const t = glyph(ch);
        if (!t) { if (!missing.includes(ch)) missing.push(ch); continue; }
        const list = app.tplItems(t, 0, 0, 0);
        const b = BF.designBounds(list);
        let top;
        if (lower && /[gpqy]/.test(ch)) top = base - xH;
        else if (lower && ch === 'j') top = base + desc - b.h;
        else top = base - b.h;
        if (t.style === 'shape') top = base - b.h; // punctuation sits on the line
        if (t.asc != null) top = base - t.asc;    // built characters know their own baseline
        const dx = x - b.x, dy = top - b.y;
        for (const p of list) { p.x = Math.round((p.x + dx) * 100) / 100; p.y = Math.round((p.y + dy) * 100) / 100; }
        const rounds = o.lines === 'two' && list.length > 1 ? inkUp2(list, inks[li], o.ink2) : inkUp(list, inks[li]);
        ls.push({ ch: (find(ch) || {}).char || ch, list, rounds });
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
        stamps.push({ pieces: g.list, label: `the ${g.ch}`, kind: 'letter', ch: g.ch, rounds: g.rounds });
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
    return { stamps, all, missing, bounds: all.length ? BF.designBounds(all) : null };
  }

  /* ---------- single-letter poster: one letter alone on a lot of paper; the words go in the pencil line ---------- */
  function poster(text, sid, k, o) {
    const first = text.replace(/\s/g, '')[0] || '';
    return typeset(first, sid, k, Object.assign({}, o, { lines: o.lines === 'two' ? 'two' : 'one', echo: false, waves: 0 }));
  }
  const build = () => (st.layout === 'comp' ? compose(st.text, st.style, st.scale, st) : st.layout === 'poster' ? poster(st.text, st.style, st.scale, st) : typeset(st.text, st.style, st.scale, st));

  /* ---------- composition: big letters, tilted and overlapping, one small one in a second ink ---------- */
  function compose(text, sid, k, o) {
    const { find, glyph } = glyphs(sid, k); // tall letters scatter into sticks: a composition keeps them as drawn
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
    st.text = $('mk-text').value; st.style = $('mk-style').value; st.scale = +$('mk-scale').value; st.tall = +$('mk-tall').value; st.wide = +$('mk-wide').value; st.noBorder = $('mk-none').checked;
    st.layout = $('mk-layout').value; st.ink = $('mk-ink').value; st.ink2 = $('mk-ink2').value; st.bink = $('mk-bink').value;
    st.lines = $('mk-lines').value; st.echo = $('mk-echo').checked; st.waves = +$('mk-waves').value; st.joins = $('mk-joins').checked;
    st.edition = $('mk-edition').value;
    store.set('bf.make', st);
    const comp = st.layout === 'comp';
    const poster = st.layout === 'poster';
    for (const id of ['mk-echo-l', 'mk-waves-l']) $(id).hidden = comp || poster;
    $('mk-tall-l').hidden = $('mk-wide-l').hidden = comp || !BF.TALL_STYLES.includes(st.style); // Standard and Curved stretch cleanly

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
    const letters = word.stamps.filter((x) => x.kind === 'letter').length, waves = word.stamps.length - letters, border = L.stamps.filter((s) => s.kind !== 'design').length;
    const paper = fits(L.W, L.H);
    $('mk-info').innerHTML = `<strong>${fmt(L.W)} × ${fmt(L.H)} mm</strong>${paper ? `, fits on ${paper}` : ', bigger than A2: try fewer letters a line'}. ${letters} letter${letters === 1 ? '' : 's'}${waves ? `, ${waves} wave curves` : ''}${border ? ` and ${border} border stampings` : ''}.` +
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
    $('mk-text').value = st.text; $('mk-style').value = st.style; $('mk-scale').value = String(st.scale); $('mk-tall').value = String(st.tall || 0); $('mk-wide').value = String(st.wide || 0); $('mk-none').checked = !!st.noBorder;
    $('mk-ink').value = st.ink; $('mk-ink2').value = st.ink2; $('mk-bink').value = st.bink; $('mk-layout').value = st.layout;
    $('mk-lines').value = st.lines; $('mk-echo').checked = !!st.echo; $('mk-waves').value = String(st.waves); $('mk-joins').checked = st.joins !== false;
    $('mk-edition').value = st.edition || '';
  }
  function open() {
    $('mk-style').innerHTML = BF.STYLES.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
    inkOptions();
    fill();
    app.closeSheets(); $('sheet-make').hidden = false;
    chosen = 0; render(true); remember();
    renderLikes();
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
    const liked = likes().some((l) => key(l.snap) === key(snap()));
    $('mk-like').setAttribute('aria-pressed', String(liked)); $('mk-like').textContent = liked ? '♥ Liked' : '♡ Like';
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
    const R = rng || Math.random, pk = (a) => a[Math.floor(R() * a.length)];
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
      ink: a, ink2: b, bink: pk([a, b, a]),
      lines: a === b ? 'one' : pk(['one', 'one', 'alt', 'last', 'two']), echo: layout === 'lines' && R() < 0.2,
      waves: layout === 'lines' && R() < 0.25 ? pk([1, 2]) : 0, noBorder: layout === 'poster' || R() < 0.4,
      seed: 1 + Math.floor(R() * 999),
    });
    fill(); render(true);
    if (!st.noBorder) { chosen = Math.floor(R() * borders.length); render(false); }
    remember();
  }
  /* today's idea: the same surprise all day (from the date), on your words */
  function today() {
    const d = new Date(), seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
    surprise(rand(seed));
    app.toast(`Today's idea, ${d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}`);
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
    ];
    if (st.layout !== 'comp' && BF.TALL_STYLES.includes(st.style)) moves.push(() => { st.tall = st.tall ? 0 : 60; return st.tall ? 'tall letters' : 'letters as drawn'; }, () => { st.wide = st.wide ? 0 : 40; return st.wide ? 'wide letters' : 'width as drawn'; });
    if (st.layout === 'lines') moves.push(() => { st.waves = st.waves ? 0 : 1; return st.waves ? 'waves' : 'no waves'; }, () => { st.echo = !st.echo; return st.echo ? 'echo' : 'no echo'; });
    const picked = []; const pool = moves.slice();
    while (picked.length < 2 && pool.length) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]());
    fill(); render(true);
    if (!st.noBorder) { chosen = Math.floor(Math.random() * borders.length); render(false); }
    remember();
    app.toast('Remix: ' + picked.join(', '));
  }
  const likes = () => store.get('bf.make.likes', []);
  function toggleLike() {
    const L = likes(), x = snap(), k = key(x), i = L.findIndex((l) => key(l.snap) === k);
    if (i >= 0) L.splice(i, 1);
    else { L.unshift({ snap: x, svg: BF.sheet.sheetSVG(frame(chosen), 'view', true, {}) }); if (L.length > 24) L.pop(); }
    store.set('bf.make.likes', L);
    if (i < 0 && store.get('bf.make.likes', []).length !== L.length) { L.forEach((l) => { l.svg = ''; }); store.set('bf.make.likes', L); }
    renderLikes(); navState();
    app.toast(i >= 0 ? 'Removed from your likes' : 'Saved to your likes, below');
  }
  function renderLikes() {
    const L = likes();
    $('mk-likes-box').hidden = !L.length;
    $('mk-likes').innerHTML = L.map((l, i) => `<div class="mk-lk"><button class="gl" data-like="${i}" aria-label="Open liked design ${i + 1}">${l.svg || esc(l.snap.st.text)}</button><button class="x" data-unlike="${i}" aria-label="Remove from likes">×</button></div>`).join('');
  }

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
    const had = app.design.items.length;
    app.closeSheets();
    app.addStampings(stamps, 'all');
    app.select([]);
    if (had) app.toast('Your old board is replaced: Undo brings it back');
    BF.build.open();
  }

  let typing;
  $('mk-text').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { chosen = Math.min(chosen, 5); render(true); remember(); }, 350); });
  for (const id of ['mk-style', 'mk-scale', 'mk-tall', 'mk-wide', 'mk-ink', 'mk-ink2', 'mk-bink', 'mk-none', 'mk-layout', 'mk-lines', 'mk-echo', 'mk-waves', 'mk-joins']) $(id).onchange = () => { render(true); remember(); };
  $('mk-again').onclick = () => { st.seed = (st.seed || 1) + 1; render(true); remember(); };
  $('mk-surprise').onclick = () => surprise();
  $('mk-today').onclick = today;
  $('mk-remix').onclick = remix;
  $('mk-edition').addEventListener('input', () => render(false));
  $('mk-back').onclick = () => { if (hi > 0) restore(hist[--hi]); };
  $('mk-fwd').onclick = () => { if (hi < hist.length - 1) restore(hist[++hi]); };
  $('mk-like').onclick = toggleLike;
  $('mk-likes').addEventListener('click', (e) => {
    const o = e.target.closest('[data-like]'), x = e.target.closest('[data-unlike]');
    if (x) { const L = likes(); L.splice(+x.dataset.unlike, 1); store.set('bf.make.likes', L); renderLikes(); navState(); return; }
    if (o) { restore(likes()[+o.dataset.like].snap); remember(); }
  });
  $('mk-cons').onclick = () => { const L = frame(chosen); BF.modular.exportSheet(L.stamps.flatMap((x) => x.pieces), st.text.split(/\n/)[0]); };
  $('mk-shuffle').onclick = () => { makeBorders(); chosen = 1; render(false); remember(); };
  $('mk-borders').addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (b) { chosen = +b.dataset.b; render(false); remember(); } });
  $('mk-go').onclick = go;
  $('btn-make').onclick = open;
  BF.make = { open, typeset, compose, poster, go, surprise, today, remix, toggleLike, back: () => $('mk-back').click(), get history() { return hist; }, get word() { return word; }, get chosen() { return chosen; } };
})();
