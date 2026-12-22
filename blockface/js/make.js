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

  let st = Object.assign({ text: 'HELLO', style: 'slab', scale: 1, ink: 1, border: 0, noBorder: false }, store.get('bf.make', {}));
  let word = null, borders = [], chosen = 0;

  /* ---------- typesetting ---------- */
  function typeset(text, sid, k, ink) {
    const tpls = app.tplByStyle(sid);
    const find = (ch) => tpls.find((t) => t.char === ch) || tpls.find((t) => t.char === ch.toUpperCase()) || tpls.find((t) => t.char === ch.toLowerCase());
    const punct = (ch) => { const s = (BF.SHAPES || []).find((x) => x.cat === 'punct' && x.ch === ch); return s && { style: 'shape', char: s.id, pieces: s.pieces }; };
    const glyph = (ch) => { const t = find(ch) || punct(ch); return t && k > 1 && t.style !== 'shape' ? BF.bigTemplate(t, k) : t; };
    const box = (t) => BF.designBounds(app.tplItems(t, 0, 0, 0));
    // metrics from the style itself
    const lower = /^[a-z]/.test(tpls[0] ? tpls[0].char : '');
    const hOf = (chs) => median(chs.split('').map((c) => find(c)).filter(Boolean).map((t) => box(t).h)) * (k > 1 ? k : 1);
    const capH = lower ? hOf('bdfhklt') : hOf('EFHILT');
    const xH = lower ? hOf('acemnorsuvwxz') : capH;
    const desc = lower ? Math.max(0, hOf('gpqy') - xH) : 0;
    const gap = 10 * k, space = Math.max(20, Math.round((capH * 0.45) / 10) * 10), lead = capH + desc + 20 * k;
    const stamps = [], missing = [];
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l, i, a) => l || a.length === 1);
    const placedLines = [];
    lines.forEach((line, li) => {
      const base = li * lead + capH; // baseline of this line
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
        const dx = x - b.x, dy = top - b.y;
        for (const p of list) { p.x = Math.round((p.x + dx) * 100) / 100; p.y = Math.round((p.y + dy) * 100) / 100; }
        const plan = BF.planPasses(list);
        for (const p of list) {
          const kk = plan.passOf.get(p.uid);
          p.pass = plan.count === 1 ? ink : ((kk - 1) % 3) + 1;
          p.group = Math.floor((kk - 1) / 3); // rounds of three passes
          p.ink = ink;
        }
        ls.push({ ch: (find(ch) || {}).char || ch, list, rounds: Math.ceil(plan.count / 3) });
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
      const b = word.bounds || { x: 0, y: 0, w: 10, h: 10 }, m = 15;
      const items = word.all.map((p) => Object.assign({}, p, { x: p.x - b.x + m, y: p.y - b.y + m }));
      return { W: b.w + 2 * m, H: b.h + 2 * m, stamps: [{ pieces: items, kind: 'design' }], shift: [b.x - m, b.y - m], notes: [] };
    }
    return BF.sheet.layout(Object.assign({}, borders[i], { designItems: word.all }));
  }

  /* ---------- UI ---------- */
  function fits(W, H) {
    const p = PAPERS.find(([, a, b]) => (W <= a && H <= b) || (W <= b && H <= a));
    return p ? p[0] : null;
  }
  function render(rebuild) {
    st.text = $('mk-text').value; st.style = $('mk-style').value; st.scale = +$('mk-scale').value; st.ink = +$('mk-ink').value; st.noBorder = $('mk-none').checked;
    store.set('bf.make', st);
    if (rebuild) { word = typeset(st.text, st.style, st.scale, st.ink); if (!st.noBorder && word.all.length) makeBorders(); }
    if (!word.all.length) {
      $('mk-borders').innerHTML = ''; $('mk-view').innerHTML = ''; $('mk-go').disabled = true;
      $('mk-info').textContent = 'Type some letters to start.';
      return;
    }
    $('mk-borders').hidden = $('mk-shuffle').hidden = st.noBorder;
    if (!st.noBorder) {
      $('mk-borders').innerHTML = borders.map((_, i) => {
        const L = frame(i);
        return `<button class="gl mk-b" data-b="${i}" aria-pressed="${i === chosen}" aria-label="Border ${i + 1}">${BF.sheet.sheetSVG(L, 'view', true)}</button>`;
      }).join('');
    }
    const L = frame(chosen);
    $('mk-view').setAttribute('viewBox', `0 0 ${fmt(L.W)} ${fmt(L.H)}`);
    $('mk-view').innerHTML = BF.sheet.sheetSVG(L, 'view', true).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    const letters = word.stamps.length, border = L.stamps.filter((s) => s.kind !== 'design').length;
    const paper = fits(L.W, L.H);
    $('mk-info').innerHTML = `<strong>${fmt(L.W)} × ${fmt(L.H)} mm</strong>${paper ? `, fits on ${paper}` : ', bigger than A2: try fewer letters a line'}. ${letters} letter${letters === 1 ? '' : 's'}${border ? ` and ${border} border stampings` : ''}.` +
      (word.missing.length ? ` <span class="warn-t">No ${esc(word.missing.join(' '))} in this style, so left out.</span>` : '');
    $('mk-go').disabled = false;
  }
  function open() {
    $('mk-style').innerHTML = BF.STYLES.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
    $('mk-text').value = st.text; $('mk-style').value = st.style; $('mk-scale').value = String(st.scale); $('mk-ink').value = String(st.ink); $('mk-none').checked = !!st.noBorder;
    app.closeSheets(); $('sheet-make').hidden = false;
    chosen = 0; render(true);
  }
  function go() {
    const L = frame(chosen);
    const [sx, sy] = L.shift || [0, 0];
    const counts = {}; const totals = {};
    for (const s of L.stamps) totals[s.kind] = (totals[s.kind] || 0) + 1;
    const stamps = word.stamps.map((s) => ({ pieces: s.pieces, label: s.label }));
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
  $('mk-text').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { chosen = Math.min(chosen, 5); render(true); }, 350); });
  for (const id of ['mk-style', 'mk-scale', 'mk-ink', 'mk-none']) $(id).onchange = () => render(true);
  $('mk-shuffle').onclick = () => { makeBorders(); chosen = 1; render(false); };
  $('mk-borders').addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (b) { chosen = +b.dataset.b; render(false); } });
  $('mk-go').onclick = go;
  $('btn-make').onclick = open;
  BF.make = { open, typeset, go, get word() { return word; }, get chosen() { return chosen; } };
})();
