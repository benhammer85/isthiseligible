/* Step-by-step build guide in the style of a toy-brick instructions app:
   a parts list first, then one piece per step with a callout of the part,
   an "ink and stamp" step at the end of each pass, and a finished print. */
(function () {
  'use strict';
  const BF = window.BF, app = BF.app;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PASS = ['#e01e2c', '#1d5fd6', '#e59a00'];
  const view = new BF.View3D($('b-3d'));
  let steps = [], at = 0, flat = false;

  function partSVG(p) {
    const o = BF.orient(BF.pieceById[p.piece], p.rot, p.flip);
    const m = Math.max(o.w, o.h) + 4, ox = (m - o.w) / 2, oy = (m - o.h) / 2;
    return `<svg viewBox="0 0 ${m} ${m}"><path fill="${PASS[(p.pass || 1) - 1]}" d="${BF.pathD(o.pts.map(([x, y]) => [x + ox, y + oy]))}"/></svg>`;
  }

  function plan() {
    const items = app.design.items.slice();
    // letters in reading order, loose pieces last
    const groups = new Map();
    for (const p of items) { const g = p.group || 0; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
    const order = [...groups.entries()].sort((a, b) => (a[0] === 0) - (b[0] === 0) || BF.designBounds(a[1]).x - BF.designBounds(b[1]).x);
    const out = [{ kind: 'parts', items }];
    const done = []; const ink = [];
    const multiGroup = order.length > 1;
    order.forEach(([g, list], gi) => {
      const passes = [...new Set(list.map((p) => (app.opts.passes ? p.pass : 1)))].sort();
      const label = multiGroup ? (g ? `Letter ${gi + 1}` : 'Loose pieces') : '';
      passes.forEach((k, pi) => {
        const inPass = list.filter((p) => (app.opts.passes ? p.pass : 1) === k).sort((a, b) => a.y - b.y || a.x - b.x);
        const onPlate = [];
        inPass.forEach((p) => {
          onPlate.push(p);
          out.push({ kind: 'piece', p, plate: onPlate.slice(), ink: ink.slice(), label, pass: k, passes: passes.length });
        });
        out.push({ kind: 'stamp', plate: onPlate.slice(), ink: ink.slice(), label, pass: k, passes: passes.length, last: pi === passes.length - 1 });
        for (const p of inPass) ink.push(BF.placedPoints(p));
        done.push(...inPass);
      });
    });
    out.push({ kind: 'done', ink: ink.slice() });
    return out;
  }

  function block(p, focus) {
    const col = PASS[((app.opts.passes ? p.pass : 1) || 1) - 1];
    return { pts: BF.placedPoints(p), top: col, side: col, focus, drop: focus };
  }

  function show() {
    const s = steps[at];
    const bounds = BF.designBounds(app.design.items) || { x: 0, y: 0, w: 60, h: 60 };
    $('b-bar').style.width = (at / (steps.length - 1)) * 100 + '%';
    $('b-count').textContent = `${at} / ${steps.length - 1}`;
    $('b-prev').disabled = at === 0;
    $('b-next').textContent = at === steps.length - 1 ? 'Finish' : 'Next';
    const callout = $('b-callout'), msg = $('b-msg');
    if (s.kind === 'parts') {
      const counts = new Map();
      for (const p of s.items) { const k = p.piece + '/' + p.rot + '/' + p.flip + '/' + p.pass; counts.set(k, Object.assign({ n: (counts.get(k)?.n || 0) + 1 }, p)); }
      callout.innerHTML = `<div><strong>You need</strong><div class="parts">${[...counts.values()].map((p) => `<div class="bc">${partSVG(p)}<span class="qty">${p.n}×</span>#${p.piece}</div>`).join('')}</div></div>`;
      msg.innerHTML = `<span>${s.items.length} pieces. Press Next to start.</span>`;
      view.setScene({ blocks: s.items.map((p) => block(p, false)), ink: [] }, bounds);
    } else if (s.kind === 'piece') {
      const pc = BF.pieceById[s.p.piece];
      const turns = [];
      if (BF.norm(s.p.rot)) turns.push(`turned ${Math.round(BF.norm(s.p.rot) * 10) / 10}°`);
      if (s.p.flip) turns.push('flipped');
      callout.innerHTML = `<div class="bc">${partSVG(s.p)}<span class="qty">1×</span></div><div><strong>#${s.p.piece} ${esc(pc.name)}</strong><br><span class="note">${esc(pc.size)} mm${turns.length ? ' · ' + turns.join(', ') : ''}${s.passes > 1 ? ` · pass ${s.pass}` : ''}${s.label ? ' · ' + esc(s.label) : ''}</span></div>`;
      msg.innerHTML = '';
      view.setScene({ blocks: s.plate.map((p) => block(p, p === s.p)), ink: s.ink }, bounds);
    } else if (s.kind === 'stamp') {
      callout.innerHTML = '';
      msg.innerHTML = `<span>Ink the plate and stamp${s.passes > 1 ? ` pass ${s.pass}` : ''}${s.label ? ' of ' + esc(s.label.toLowerCase()) : ''}.${s.last ? '' : ' Lift the pieces off for the next pass, lining up with the print.'}</span>`;
      view.setScene({ blocks: s.plate.map((p) => block(p, false)), ink: s.ink }, bounds);
    } else {
      callout.innerHTML = '';
      msg.innerHTML = '<span>Done. This is your print (shown as built: the paper shows it mirrored).</span>';
      view.setScene({ blocks: [], ink: s.ink }, bounds);
    }
  }

  function open() {
    if (!app.design.items.length) { app.toast('Add some pieces or a letter first'); return; }
    steps = plan(); at = 0;
    $('toast').classList.remove('on');
    $('build').hidden = false;
    view.flat(flat);
    show();
  }
  function go(d) {
    if (d > 0 && at === steps.length - 1) return close();
    at = Math.max(0, Math.min(steps.length - 1, at + d)); show();
  }
  function close() { $('build').hidden = true; }

  $('btn-build').onclick = open;
  $('b-close').onclick = close;
  $('b-next').onclick = () => go(1);
  $('b-prev').onclick = () => go(-1);
  $('b-view').onclick = () => { flat = !flat; $('b-view').textContent = flat ? '3D' : '2D'; view.flat(flat); };
  document.addEventListener('keydown', (e) => {
    if ($('build').hidden) return;
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'Escape') close();
  });
  BF.build = { open, go, close, get steps() { return steps; }, get at() { return at; } };
})();
