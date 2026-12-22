/* Step-by-step build guide in the style of a toy-brick instructions app:
   a parts list first, then one piece per step with a callout of the part,
   an "ink and stamp" step at the end of each pass, and a finished print. */
(function () {
  'use strict';
  const BF = window.BF, app = BF.app;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const colOf = (p) => (app.opts.passes || p.ink ? app.colorOf(p) : app.INKS[0]);
  const inkName = (list) => { const n = [...new Set(list.map((p) => p.ink).filter(Boolean))]; return n.length === 1 && app.INK_NAMES[n[0]] ? app.INK_NAMES[n[0]][0].toLowerCase() : ''; };
  const view = new BF.View3D($('b-3d'));
  let steps = [], at = 0, flat = true; // flat: the dot-grid plan; otherwise 3D

  function partSVG(p) {
    const o = BF.orient(BF.pieceById[p.piece], p.rot, p.flip);
    const m = Math.max(o.w, o.h) + 4, ox = (m - o.w) / 2, oy = (m - o.h) / 2;
    return `<svg viewBox="0 0 ${m} ${m}"><path fill="${colOf(p)}" d="${BF.pathD(o.pts.map(([x, y]) => [x + ox, y + oy]))}"/></svg>`;
  }

  function plan() {
    const items = app.design.items.slice();
    // letters in reading order, loose pieces last
    const groups = new Map();
    for (const p of items) { const g = p.group || 0; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
    // made in one go (a typed print): follow the order it was made in; otherwise left to right
    const labels = app.design.labels || {};
    const made = Object.keys(labels).length > 0;
    const order = [...groups.entries()].sort((a, b) => (a[0] === 0) - (b[0] === 0) || (made ? a[0] - b[0] : BF.designBounds(a[1]).x - BF.designBounds(b[1]).x));
    const out = [{ kind: 'parts', items }];
    const done = []; const ink = []; const printed = [];
    const multiGroup = order.length > 1;
    // every stamping (a group's pass), in group order; with named inks, all of one ink first,
    // so the plate changes ink as few times as possible
    if (app.opts.method === 'piece') return pressPlan(order, labels, multiGroup, out);
    const jobs = [];
    order.forEach(([g, list], gi) => {
      const passes = [...new Set(list.map((p) => (app.opts.passes ? p.pass : 1)))].sort();
      const label = labels[g] || (multiGroup ? (g ? `Part ${gi + 1}` : 'Loose pieces') : '');
      passes.forEach((k, pi) => jobs.push({ g, gi, list, k, pi, passes, label }));
    });
    const inkOf = (j) => { const n = [...new Set(j.list.filter((p) => (app.opts.passes ? p.pass : 1) === j.k).map((p) => p.ink || ''))]; return n.length === 1 ? n[0] : ''; };
    const inkSeq = [...new Set(jobs.map(inkOf))];
    if (inkSeq.length > 1 && !inkSeq.includes('')) jobs.sort((a, b) => inkSeq.indexOf(inkOf(a)) - inkSeq.indexOf(inkOf(b)));
    jobs.forEach(({ list, k, pi, passes, label }) => {
      {
        const inPass = list.filter((p) => (app.opts.passes ? p.pass : 1) === k).sort((a, b) => a.y - b.y || a.x - b.x);
        const onPlate = [];
        inPass.forEach((p) => {
          onPlate.push(p);
          out.push({ kind: 'piece', p, plate: onPlate.slice(), ink: ink.slice(), printed: printed.slice(), label, pass: k, passes: passes.length, area: list });
        });
        out.push({ kind: 'stamp', plate: onPlate.slice(), ink: ink.slice(), printed: printed.slice(), label, pass: k, passes: passes.length, last: pi === passes.length - 1, area: list, inkName: inkName(inPass) });
        for (const p of inPass) { ink.push({ pts: BF.placedPoints(p), col: colOf(p) }); printed.push(p); }
        done.push(...inPass);
      }
    });
    out.push({ kind: 'done', ink: ink.slice(), printed: printed.slice() });
    // flag where the ink changes, on the first piece of that stamping
    let lastInk = null;
    out.forEach((s, i) => {
      if (s.kind !== 'stamp' || !s.inkName) return;
      if (lastInk && s.inkName !== lastInk) {
        let j = i - 1; while (j > 0 && out[j - 1].kind === 'piece') j--;
        out[j].inkChange = { from: lastInk, to: s.inkName }; s.inkChange = out[j].inkChange;
      }
      lastInk = s.inkName;
    });
    return out;
  }

  /* piece by piece: every step is one press of one piece, all of one ink before the next */
  function pressPlan(order, labels, multiGroup, out) {
    const ink = [], printed = [];
    const presses = [];
    order.forEach(([g, list], gi) => {
      const label = labels[g] || (multiGroup ? (g ? `Part ${gi + 1}` : 'Loose pieces') : '');
      list.slice().sort((a, b) => a.y - b.y || a.x - b.x).forEach((p) => presses.push({ p, label, list }));
    });
    const inkSeq = [...new Set(presses.map((x) => x.p.ink || ''))];
    if (inkSeq.length > 1) presses.sort((a, b) => inkSeq.indexOf(a.p.ink || '') - inkSeq.indexOf(b.p.ink || ''));
    let last = null;
    presses.forEach(({ p, label, list }, i) => {
      const name = p.ink && app.INK_NAMES[p.ink] ? app.INK_NAMES[p.ink][0].toLowerCase() : '';
      const step = { kind: 'press', p, plate: [p], ink: ink.slice(), printed: printed.slice(), label, area: list, inkName: name, first: i === 0 || (presses[i - 1].label !== label) };
      if (last !== null && name && name !== last) step.inkChange = { from: last, to: name };
      if (name) last = name;
      out.push(step);
      ink.push({ pts: BF.placedPoints(p), col: colOf(p) }); printed.push(p);
    });
    out.push({ kind: 'done', ink: ink.slice(), printed: printed.slice() });
    return out;
  }

  function block(p, focus) {
    const col = colOf(p);
    return { pts: BF.placedPoints(p), top: col, side: col, focus, drop: focus };
  }

  const swatch = (name) => { const e = Object.values(app.INK_NAMES).find((v) => v[0].toLowerCase() === name); return `<i class="sw" style="background:${e ? e[1] : '#888'}"></i>`; };
  const inkBanner = (c) => `<span class="ink-change">${swatch(c.to)} <b>Change ink:</b> wipe the plate clean of ${esc(c.from)}, then ink in ${esc(c.to)}.</span>`;
  function drawPlan(s, bounds) {
    const all = app.design.items;
    const plate = s.kind === 'piece' || s.kind === 'stamp' || s.kind === 'press' ? s.plate : [];
    $('b-plan').innerHTML = BF.modular.planSVG({ bounds: { x: bounds.x - 6, y: bounds.y - 6, w: bounds.w + 12, h: bounds.h + 12 }, outline: s.kind === 'done' ? [] : all, printed: s.printed || [], plate, focus: s.kind === 'piece' || s.kind === 'press' ? s.p : null });
  }
  function show() {
    const s = steps[at];
    show2(s);
    if (flat) drawPlan(s, curBounds);
  }
  let curBounds = null;
  function show2(s) {
    let bounds = BF.designBounds(app.design.items) || { x: 0, y: 0, w: 60, h: 60 };
    // on a big print, zoom in on the part being built, with some of its surroundings
    if (s.area && Math.max(bounds.w, bounds.h) > 160) {
      const a = BF.designBounds(s.area), m = Math.max(30, 120 - Math.max(a.w, a.h)) / 2;
      bounds = { x: a.x - m, y: a.y - m, w: a.w + 2 * m, h: a.h + 2 * m };
    }
    curBounds = bounds;
    $('b-bar').style.width = (at / (steps.length - 1)) * 100 + '%';
    $('b-count').textContent = `${at} / ${steps.length - 1}`;
    $('b-prev').disabled = at === 0;
    $('b-next').textContent = at === steps.length - 1 ? 'Finish' : 'Next';
    const callout = $('b-callout'), msg = $('b-msg');
    if (s.kind === 'parts') {
      const counts = new Map();
      for (const p of s.items) { const k = app.opts.method === 'piece' ? String(p.piece) : p.piece + '/' + p.rot + '/' + p.flip + '/' + p.pass; counts.set(k, Object.assign({ n: (counts.get(k)?.n || 0) + 1 }, p)); }
      callout.innerHTML = `<div><strong>${app.opts.method === 'piece' ? 'Pieces and how many presses' : 'You need'}</strong><div class="parts">${[...counts.values()].map((p) => `<div class="bc">${partSVG(p)}<span class="qty">${p.n}×</span>#${p.piece}</div>`).join('')}</div></div>`;
      msg.innerHTML = `<span>${s.items.length} ${app.opts.method === 'piece' ? 'presses' : 'pieces'}. Press Next to start.</span>`;
      view.setScene({ blocks: s.items.map((p) => block(p, false)), ink: [] }, bounds);
    } else if (s.kind === 'piece' || s.kind === 'press') {
      const pc = BF.pieceById[s.p.piece];
      const turns = [];
      if (BF.norm(s.p.rot)) turns.push(`turned ${Math.round(BF.norm(s.p.rot) * 10) / 10}°`);
      if (s.p.flip) turns.push('flipped');
      callout.innerHTML = `<div class="bc">${partSVG(s.p)}<span class="qty">1×</span></div><div><strong>#${s.p.piece} ${esc(pc.name)}</strong><br><span class="note">${esc(pc.size)} mm${turns.length ? ' · ' + turns.join(', ') : ''}${s.passes > 1 ? ` · pass ${s.pass}` : ''}${s.label ? ' · ' + esc(s.label) : ''}</span></div>`;
      const pressMsg = s.kind === 'press' ? `<span>${s.inkName ? swatch(s.inkName) + ' ' : ''}Ink #${s.p.piece}${s.inkName ? ' in ' + s.inkName : ''} and press it on the outline.</span>` : '';
      msg.innerHTML = s.inkChange ? inkBanner(s.inkChange) : pressMsg;
      if (s.inkChange && navigator.vibrate) navigator.vibrate(60);
      view.setScene({ blocks: s.plate.map((p) => block(p, p === s.p)), ink: s.ink }, bounds);
    } else if (s.kind === 'stamp') {
      callout.innerHTML = '';
      msg.innerHTML = `<span>${s.inkName ? swatch(s.inkName) + ' ' : ''}Ink the plate${s.inkName ? ' in ' + s.inkName : ''} and stamp ${s.label ? esc(s.label) : 'it'}${s.passes > 1 ? ` (pass ${s.pass} of ${s.passes})` : ''}.${s.last ? '' : ' Lift the pieces off for the next pass, lining up with the print.'}</span>`;
      view.setScene({ blocks: s.plate.map((p) => block(p, false)), ink: s.ink }, bounds);
    } else {
      callout.innerHTML = '';
      msg.innerHTML = `<span>Done. This is your print${app.opts.mirror ? ' (shown as built: the paper shows it mirrored)' : ''}.</span>`;
      view.setScene({ blocks: [], ink: s.ink }, bounds);
    }
  }

  function open() {
    if (!app.design.items.length) { app.toast('Add some pieces or a letter first'); return; }
    steps = plan(); at = 0;
    $('toast').classList.remove('on');
    $('build').hidden = false;
    setFlat(flat);
    $('build').classList.toggle('stamping', big);
    wake(true);
    show();
  }
  function go(d) {
    if (d > 0 && at === steps.length - 1) return close();
    at = Math.max(0, Math.min(steps.length - 1, at + d)); show();
  }
  /* keep the screen on while you stamp */
  let lock = null;
  async function wake(on) {
    try {
      if (on && 'wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
      if (!on && lock) { await lock.release(); lock = null; }
    } catch (e) { lock = null; }
  }
  document.addEventListener('visibilitychange', () => { if (!$('build').hidden && document.visibilityState === 'visible') wake(true); });
  function close() { $('build').hidden = true; wake(false); }

  $('btn-build').onclick = open;
  $('b-close').onclick = close;
  $('b-next').onclick = () => go(1);
  $('b-prev').onclick = () => go(-1);
  function setFlat(on) {
    flat = on; $('b-view').textContent = flat ? '3D' : 'Plan';
    $('b-plan').hidden = !flat; $('b-3d').style.visibility = flat ? 'hidden' : '';
    view.flat(false);
  }
  $('b-view').onclick = () => { setFlat(!flat); show(); };
  $('b-sheet').onclick = () => BF.modular.exportSheet();
  /* stamping mode: big type; tap the right of the picture for the next step, the left for back */
  let big = (() => { try { return localStorage.getItem('bf.stamping') === '1'; } catch (e) { return false; } })();
  const setBig = (on) => { big = on; $('build').classList.toggle('stamping', on); $('b-big').setAttribute('aria-pressed', String(on)); try { localStorage.setItem('bf.stamping', on ? '1' : '0'); } catch (e) { /* */ } };
  $('b-big').onclick = () => setBig(!big);
  setBig(big);
  $('b-plan').addEventListener('click', (e) => {
    const r = $('b-plan').getBoundingClientRect();
    go(e.clientX - r.left < r.width * 0.3 ? -1 : 1);
  });
  document.addEventListener('keydown', (e) => {
    if ($('build').hidden) return;
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'Escape') close();
  });
  BF.build = { open, go, close, get steps() { return steps; }, get at() { return at; } };
})();
