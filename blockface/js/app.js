/* BlockFace builder: the editor. Depends on data.js (BF.PIECES, BF.STYLES, BF.TEMPLATES) and geometry.js. */
(function () {
  'use strict';
  const BF = window.BF;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  BF.pieceById = Object.fromEntries(BF.PIECES.map((p) => [p.id, p]));

  /* ---------- state ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };
  const opts = Object.assign({ unlimited: false, passes: false, snap: 5, mirror: true, pvPass: 0, ink: 'black', kits: 1, myInks: null }, store.get('bf.opts', {}));
  // how you stamp: 'piece' (each piece inked and pressed by hand, so the paper shows the board as laid out)
  // or 'block' (pieces set on one block and pressed together: a print is the mirror of the plate)
  if (!opts.method) { opts.method = 'piece'; opts.mirror = false; }
  BF.kits = opts.kits;
  let design = store.get('bf.current', null) || { name: '', items: [], refs: [], next: 1, nextGroup: 1 };
  design.refs = design.refs || []; design.nextGroup = design.nextGroup || 1;
  let sel = new Set();
  const undoStack = [];
  const view = { x: -20, y: -20, s: 6 }; // s = px per mm
  let analysis = { bad: new Set(), msg: '', ok: true };

  const items = () => design.items;
  const byUid = (u) => design.items.find((p) => p.uid === u);

  function snapshot() {
    undoStack.push(JSON.stringify(design));
    if (undoStack.length > 80) undoStack.shift();
  }
  function undo() {
    const s = undoStack.pop();
    if (!s) return toast('Nothing to undo');
    design = JSON.parse(s); sel.clear(); changed();
  }
  function persist() { store.set('bf.current', design); store.set('bf.opts', opts); }

  /* ---------- analysis: overlaps, repeated pieces, passes ---------- */
  function analyse() {
    const bad = new Set(); const notes = [];
    const groups = new Map();
    for (const p of items()) { const g = p.group || 0; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
    let overlapsAcross = 0;
    // piece by piece, every press is on its own: reuse and overlap are both fine
    if (opts.method === 'piece') { analysis = { bad, msg: '', ok: true }; return; }
    for (const list of groups.values()) {
      for (const [a, b] of BF.overlaps(list)) {
        const A = byUid(a), B = byUid(b);
        if (opts.passes && A.pass !== B.pass) { overlapsAcross++; continue; }
        bad.add(a); bad.add(b);
        notes.push(`#${A.piece} and #${B.piece} overlap`);
      }
      if (!opts.unlimited) {
        const seen = new Map();
        for (const p of list) {
          const k = p.piece + (opts.passes ? '/' + p.pass : '');
          if (!seen.has(k)) seen.set(k, []);
          const prev = seen.get(k); prev.push(p.uid);
          if (prev.length > opts.kits) { for (const u of prev) bad.add(u); notes.push(`#${p.piece} used ${prev.length > 2 ? prev.length + ' times' : 'twice'}${opts.passes ? ' in pass ' + p.pass : ''}${opts.kits > 1 ? ` (you have ${opts.kits} kits)` : ''}`); }
        }
      }
    }
    // the same piece in two letters is fine (you stamp letters one at a time), so only per-group checks above
    let msg = '';
    if (notes.length) {
      msg = [...new Set(notes)].slice(0, 2).join(' · ') + (opts.passes ? ' · put them in different passes' : ' · try Passes');
    } else if (overlapsAcross) msg = 'Overlaps are in different passes: fine to stamp';
    analysis = { bad, msg, ok: !notes.length };
  }

  /* ---------- board rendering ---------- */
  const board = $('board');
  board.innerHTML = `
    <defs>
      <pattern id="g10" width="10" height="10" patternUnits="userSpaceOnUse"><circle r=".6" class="gmin"/><circle cx="10" r=".6" class="gmin"/><circle cy="10" r=".6" class="gmin"/><circle cx="10" cy="10" r=".6" class="gmin"/></pattern>
      <pattern id="g50" width="50" height="50" patternUnits="userSpaceOnUse"><rect width="50" height="50" fill="url(#g10)"/><circle r=".95" class="gmaj"/><circle cx="50" r=".95" class="gmaj"/><circle cy="50" r=".95" class="gmaj"/><circle cx="50" cy="50" r=".95" class="gmaj"/></pattern>
    </defs>
    <g id="vp"><rect x="-2000" y="-2000" width="4000" height="4000" fill="url(#g50)" id="gridrect"/><g id="refs"></g><g id="pieces"></g><g id="marks"></g><g id="over"></g></g>`;
  const vp = $('vp'), gPieces = $('pieces'), gRefs = $('refs'), gOver = $('over'), gMarks = $('marks');

  function applyView() { vp.setAttribute('transform', `scale(${view.s}) translate(${-view.x} ${-view.y})`); }
  function toMM(clientX, clientY) {
    const r = board.getBoundingClientRect();
    return [(clientX - r.left) / view.s + view.x, (clientY - r.top) / view.s + view.y];
  }

  function pieceClass(p) {
    let c = 'pc';
    if (opts.passes) c += ' p' + p.pass;
    if (sel.has(p.uid)) c += ' sel';
    if (analysis.bad.has(p.uid)) c += ' bad';
    return c;
  }
  function renderBoard() {
    board.classList.toggle('passes', opts.passes);
    const order = items().slice().sort((a, b) => (sel.has(a.uid) ? 1 : 0) - (sel.has(b.uid) ? 1 : 0));
    gPieces.innerHTML = order.map((p) => {
      const b = BF.bounds(p);
      const label = view.s > 3 ? `<text class="plabel" x="${(b.x + b.w / 2).toFixed(1)}" y="${(b.y + b.h / 2).toFixed(1)}">${p.piece}</text>` : '';
      return `<path class="${pieceClass(p)}" data-uid="${p.uid}" d="${BF.pathD(BF.placedPoints(p))}"/>${label}`;
    }).join('');
    // crop marks and the size, as on a proof
    const db = BF.designBounds(items());
    if (db) {
      const o = 3, L = 6, x0 = db.x - o, y0 = db.y - o, x1 = db.x + db.w + o, y1 = db.y + db.h + o;
      gMarks.innerHTML = `<path class="mark" d="M${x0 - L} ${db.y}h${L}M${db.x} ${y0 - L}v${L}M${x1} ${db.y}h${L}M${db.x + db.w} ${y0 - L}v${L}M${x0 - L} ${db.y + db.h}h${L}M${db.x} ${y1}v${L}M${x1} ${db.y + db.h}h${L}M${db.x + db.w} ${y1}v${L}"/>` +
        (view.s > 2.2 ? `<text class="dim" x="${db.x + db.w / 2}" y="${y1 + 5}" text-anchor="middle">${fmt(db.w)} × ${fmt(db.h)} mm</text>` : '');
    } else gMarks.innerHTML = '';
    gRefs.innerHTML = design.refs.map((r) => `<path class="ref" d="${BF.pathD(r.pts.map(([x, y]) => [x + r.x, y + r.y]))}"/>`).join('');
  }

  /* ---------- tray ---------- */
  function pieceSVG(id, size) {
    const pc = BF.pieceById[id];
    const pad = 2, m = Math.max(pc.w, pc.h) + pad * 2;
    const ox = (m - pc.w) / 2, oy = (m - pc.h) / 2;
    return `<svg viewBox="0 0 ${m} ${m}" ${size ? `width="${size}" height="${size}"` : ''}><path fill="var(--ink)" d="${BF.pathD(pc.pts.map(([x, y]) => [x + ox, y + oy]))}"/></svg>`;
  }
  BF.pieceSVG = pieceSVG;
  const tray = $('tray-list');
  tray.innerHTML = BF.PIECES.map((p) => `<div class="tp" data-piece="${p.id}" role="button" tabindex="0" aria-label="Piece ${p.id}, ${esc(p.name)}"><b>${p.id}</b>${pieceSVG(p.id)}<span>${esc(p.size)}</span></div>`).join('');
  function renderTray() {
    const used = new Set(items().map((p) => p.piece));
    for (const el of tray.children) el.classList.toggle('used', !opts.unlimited && used.has(+el.dataset.piece));
  }

  /* ---------- readouts ---------- */
  function renderStatus() {
    const b = BF.designBounds(items());
    const passes = new Set(items().map((p) => p.pass));
    $('size').textContent = b ? `${fmt(b.w)} × ${fmt(b.h)} mm · ${items().length} piece${items().length === 1 ? '' : 's'}${opts.passes ? ` · ${passes.size} pass${passes.size === 1 ? '' : 'es'}` : ''}` : 'Empty grid: add pieces below or pick a letter';
    const w = $('warn');
    w.hidden = !analysis.msg; w.textContent = analysis.msg; w.classList.toggle('ok', analysis.ok);
    $('btn-auto').hidden = !opts.passes;
    $('selbar').hidden = !sel.size;
    if (sel.size) {
      const p = byUid([...sel][0]);
      $('act-pass').textContent = 'Pass ' + (p ? p.pass : 1);
      $('act-pass').hidden = !opts.passes;
      $('act-fine').hidden = sel.size !== 1;
    }
    // pieces used
    const counts = new Map();
    for (const p of items()) counts.set(p.piece, (counts.get(p.piece) || 0) + 1);
    $('used').innerHTML = [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([id, n]) =>
      `<li class="${n > 1 ? 'rep' : ''}"><span>#${id} ${esc(BF.pieceById[id].name)}</span><em>${n > 1 ? n + '×' : esc(BF.pieceById[id].size)}</em></li>`).join('') || '<li><em>None yet</em></li>';
  }
  const fmt = (v) => (Math.round(v * 10) / 10).toString();

  /* ---------- preview (printed result) ---------- */
  function previewSVG(forExport) {
    let list = items();
    if (opts.pvPass) list = list.filter((p) => p.pass === opts.pvPass);
    const b = BF.designBounds(list);
    if (!b) return null;
    const m = forExport ? 0 : 6;
    const W = b.w + m * 2, H = b.h + m * 2;
    const flip = opts.mirror ? `transform="translate(${W} 0) scale(-1 1)"` : '';
    const byPass = opts.ink === 'pass';
    const fillOf = (p) => (byPass ? colorOf(p) : '#1d1c19');
    const sorted = byPass ? inkOrder(list) : list;
    const body = sorted.map((p) => `<path fill="${fillOf(p)}"${byPass ? ' style="mix-blend-mode:multiply"' : ''} d="${BF.pathD(BF.placedPoints(p).map(([x, y]) => [x - b.x + m, y - b.y + m]))}"/>`).join('');
    // on screen the proof gets a faint ink texture: speckle and a softened edge, as a rubber stamp prints
    const tex = forExport ? '' : `<defs>${BF.grainFilter('inkf')}</defs>`;
    return { W, H, svg: `<svg xmlns="http://www.w3.org/2000/svg" ${forExport ? `width="${fmt(W)}mm" height="${fmt(H)}mm"` : ''} viewBox="0 0 ${fmt(W)} ${fmt(H)}">${tex}<g ${flip}><g ${forExport ? '' : 'filter="url(#inkf)" opacity=".94"'}>${body}</g></g></svg>` };
  }
  /* hand-inked texture: a slightly ragged edge, sparse pinholes, and patchy ink coverage */
  BF.grainFilter = (id, seed = 3) => `<filter id="${id}" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale=".35" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="${seed + 4}" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -20 14.2" result="m"/><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="${seed + 8}" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.4 1.62" result="tm"/><feComposite in="d" in2="m" operator="in" result="d2"/><feComposite in="d2" in2="tm" operator="in"/></filter>`;
  const INKS = ['#e0442b', '#1f6fb5', '#eaa21a'];
  /* named inks a piece can carry (a typed print chooses them); otherwise the pass picks the colour */
  const INK_NAMES = { black: ['Black', '#1d1c19'], vermilion: ['Vermilion', '#e0442b'], coral: ['Coral', '#ef7d6c'], marigold: ['Marigold', '#eaa21a'], green: ['Green', '#2f7d4a'], blue: ['Blue', '#1f6fb5'], navy: ['Navy', '#22357a'] };
  const colorOf = (p) => (p.ink && INK_NAMES[p.ink] ? INK_NAMES[p.ink][1] : INKS[(p.pass || 1) - 1]);
  // stamping order for drawing: by group (as stamped), then pass
  const inkOrder = (list) => list.slice().sort((a, c) => (a.group || 0) - (c.group || 0) || a.pass - c.pass);
  function renderPreview() {
    const r = previewSVG(false);
    const n = items().length, passes = new Set(items().map((p) => p.pass)).size;
    const b = BF.designBounds(items());
    $('edition').innerHTML = b ? `<span>Proof, ${fmt(b.w)} × ${fmt(b.h)} mm</span><span>${n} piece${n === 1 ? '' : 's'}${opts.passes && passes > 1 ? `, ${passes} passes` : ''}${opts.mirror ? ', mirrored' : ''}</span>` : '<span>The print appears here</span>';
    const inner = r ? r.svg.replace('<svg ', '<svg id="preview" ') : '<svg id="preview" viewBox="0 0 10 10"></svg>';
    const host = $('sheet-preview').hidden ? $('side') : $('preview-slot');
    const old = $('preview');
    if (old) old.outerHTML = inner;
    if (!$('preview')) host.querySelector('.pv-tools')?.insertAdjacentHTML('afterend', inner);
    if ($('edition').previousElementSibling !== $('preview')) $('preview').after($('edition'));
  }

  function changed(skipSave) {
    analyse(); renderBoard(); renderTray(); renderStatus(); renderPreview();
    if (!skipSave) persist();
  }

  /* ---------- editing actions ---------- */
  function addPiece(id, x, y, extra) {
    const pc = BF.pieceById[id];
    const p = Object.assign({ uid: design.next++, piece: id, x: BF.snapTo(x, opts.snap), y: BF.snapTo(y, opts.snap), rot: 0, flip: false, pass: 1, group: 0 }, extra || {});
    if (!opts.unlimited && opts.method !== 'piece' && !extra) {
      // a piece already on the board can only go in again in another pass
      const inPass = new Map();
      for (const q of items()) if (q.piece === id && (q.group || 0) === 0) inPass.set(q.pass, (inPass.get(q.pass) || 0) + 1);
      const usedPasses = new Set([...inPass.entries()].filter(([, n]) => n >= opts.kits).map(([k]) => k));
      if (usedPasses.has(1)) {
        if (!opts.passes) { toast(`Piece #${id} is already on the board. Turn on Unlimited, or Passes to reuse it in a later lift.`); return null; }
        let k = 1; while (usedPasses.has(k)) k++;
        if (k > 3) { toast(`Piece #${id} is already in all three passes`); return null; }
        p.pass = k;
      }
    }
    void pc;
    design.items.push(p);
    return p;
  }

  function centreOfView() {
    const r = board.getBoundingClientRect();
    return [view.x + r.width / view.s / 2, view.y + r.height / view.s / 2];
  }

  function rotateSel(dir, fine) {
    if (!sel.size) return;
    snapshot();
    const list = [...sel].map(byUid).filter(Boolean);
    if (list.length === 1 || fine) {
      for (const p of list) {
        const pc = BF.pieceById[p.piece];
        let nr;
        if (fine) {
          const angs = pc.angles; const cur = BF.norm(p.rot);
          let i = angs.findIndex((a) => Math.abs(a - cur) < 0.6);
          if (i < 0) i = 0;
          nr = angs[(i + (dir > 0 ? 1 : angs.length - 1)) % angs.length];
        } else nr = BF.norm(p.rot + 90 * dir);
        Object.assign(p, BF.rotated(p, nr, opts.snap));
      }
    } else {
      // rotate a group about its shared centre
      const b = BF.designBounds(list); const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      for (const p of list) {
        const pb = BF.bounds(p); const px = pb.x + pb.w / 2 - cx, py = pb.y + pb.h / 2 - cy;
        const nx = dir > 0 ? -py : py, ny = dir > 0 ? px : -px;
        const nr = BF.norm(p.rot + 90 * dir);
        const o = BF.orient(BF.pieceById[p.piece], nr, p.flip);
        Object.assign(p, { rot: nr, x: BF.snapTo(cx + nx - o.w / 2, 0.5), y: BF.snapTo(cy + ny - o.h / 2, 0.5) });
      }
    }
    changed();
  }
  function flipSel() {
    if (!sel.size) return;
    snapshot();
    const list = [...sel].map(byUid).filter(Boolean);
    const b = BF.designBounds(list);
    for (const p of list) {
      const pb = BF.bounds(p);
      // flipping the outline inside its box mirrors it; for a rotated piece the box mirror equals flip + negated angle
      p.flip = !p.flip; p.rot = BF.norm(-p.rot);
      const o = BF.orient(BF.pieceById[p.piece], p.rot, p.flip);
      p.x = list.length > 1 ? b.x + (b.x + b.w - (pb.x + pb.w)) : pb.x + (pb.w - o.w) / 2;
      p.y = pb.y + (pb.h - o.h) / 2;
    }
    changed();
  }
  function setPass(k) {
    if (!sel.size) return;
    snapshot();
    for (const u of sel) { const p = byUid(u); if (p) p.pass = k === 'next' ? (p.pass % 3) + 1 : k; }
    if (!opts.passes) { opts.passes = true; $('opt-passes').checked = true; }
    changed();
  }
  function deleteSel() {
    if (!sel.size) return;
    snapshot();
    const groupsTouched = new Set([...sel].map((u) => byUid(u)?.group).filter(Boolean));
    design.items = items().filter((p) => !sel.has(p.uid));
    for (const g of groupsTouched) if (!items().some((p) => p.group === g)) design.refs = design.refs.filter((r) => r.group !== g);
    sel.clear(); changed();
  }
  function duplicateSel() {
    if (!sel.size) return;
    snapshot();
    const fresh = new Set();
    const g = sel.size > 1 ? design.nextGroup++ : 0;
    for (const u of sel) {
      const p = byUid(u); if (!p) continue;
      const q = Object.assign({}, p, { uid: design.next++, x: p.x + 10, y: p.y + 10, group: g || (opts.unlimited ? p.group : 0) });
      design.items.push(q); fresh.add(q.uid);
    }
    sel = fresh;
    if (!opts.unlimited) toast('Copies need Unlimited or another kit: they are flagged until moved to another pass');
    changed();
  }
  function autoPasses() {
    snapshot();
    const groups = new Map();
    for (const p of items()) { const g = p.group || 0; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
    let worst = 1;
    for (const list of groups.values()) {
      const plan = BF.planPasses(list);
      for (const p of list) p.pass = Math.min(3, plan.passOf.get(p.uid));
      worst = Math.max(worst, plan.count);
    }
    changed();
    toast(worst > 3 ? `Needs ${worst} passes: more than three, so use a second kit` : `Planned ${worst} pass${worst > 1 ? 'es' : ''}`);
  }

  /* ---------- pointer interaction on the board ---------- */
  const pointers = new Map();
  let drag = null; // {kind:'move'|'pan'|'pinch', ...}

  board.addEventListener('pointerdown', (e) => {
    board.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      if (drag && drag.kind === 'move' && drag.moved) { /* finish move first */ }
      drag = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), mid: [(a.x + b.x) / 2, (a.y + b.y) / 2], view: Object.assign({}, view) };
      return;
    }
    const t = e.target.closest('[data-uid]');
    const [mx, my] = toMM(e.clientX, e.clientY);
    if (t) {
      const uid = +t.dataset.uid;
      if (e.shiftKey) { sel.has(uid) ? sel.delete(uid) : sel.add(uid); }
      else if (!sel.has(uid)) {
        const p = byUid(uid);
        // tapping a letter's piece selects the whole letter the first time
        sel = new Set(p.group && e.detail < 2 && !e.altKey ? items().filter((q) => q.group === p.group).map((q) => q.uid) : [uid]);
      }
      const anchor = byUid(uid);
      drag = { kind: 'move', start: [mx, my], anchor: uid, base: new Map([...sel].map((u) => { const p = byUid(u); return [u, [p.x, p.y]]; })), moved: false, refs: design.refs.filter((r) => anchor.group && r.group === anchor.group).map((r) => [r, r.x, r.y]) };
      renderBoard(); renderStatus();
    } else {
      drag = { kind: 'pan', start: [e.clientX, e.clientY], view: Object.assign({}, view), moved: false };
    }
  });
  board.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!drag) return;
    if (drag.kind === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      const r = board.getBoundingClientRect();
      const s = clamp(drag.view.s * d / drag.d, 1, 40);
      const wx = (drag.mid[0] - r.left) / drag.view.s + drag.view.x, wy = (drag.mid[1] - r.top) / drag.view.s + drag.view.y;
      view.s = s; view.x = wx - (mid[0] - r.left) / s; view.y = wy - (mid[1] - r.top) / s;
      applyView(); return;
    }
    if (drag.kind === 'pan') {
      const dx = e.clientX - drag.start[0], dy = e.clientY - drag.start[1];
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      view.x = drag.view.x - dx / view.s; view.y = drag.view.y - dy / view.s; applyView(); return;
    }
    if (drag.kind === 'move') {
      const [mx, my] = toMM(e.clientX, e.clientY);
      let dx = mx - drag.start[0], dy = my - drag.start[1];
      if (!drag.moved && Math.hypot(dx, dy) * view.s < 4) return;
      if (!drag.moved) { snapshot(); drag.moved = true; }
      // snap the grabbed piece; the rest of the selection keeps its offsets
      const [ax, ay] = drag.base.get(drag.anchor);
      dx = BF.snapTo(ax + dx, opts.snap) - ax; dy = BF.snapTo(ay + dy, opts.snap) - ay;
      for (const [u, [bx, by]] of drag.base) { const p = byUid(u); p.x = bx + dx; p.y = by + dy; }
      for (const [r, rx, ry] of drag.refs) { r.x = rx + dx; r.y = ry + dy; }
      analyse(); renderBoard(); renderStatus();
    }
  });
  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    if (!drag) return;
    if (drag.kind === 'pinch') { if (pointers.size === 0) drag = null; return; }
    if (drag.kind === 'pan' && !drag.moved && sel.size) { sel.clear(); renderBoard(); renderStatus(); }
    if (drag.kind === 'move' && drag.moved) changed();
    drag = null;
  };
  board.addEventListener('pointerup', endPointer);
  board.addEventListener('pointercancel', endPointer);
  board.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = board.getBoundingClientRect();
    const [wx, wy] = toMM(e.clientX, e.clientY);
    const s = clamp(view.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), 1, 40);
    view.s = s; view.x = wx - (e.clientX - r.left) / s; view.y = wy - (e.clientY - r.top) / s;
    applyView(); renderBoard();
  }, { passive: false });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function zoom(f) {
    const [cx, cy] = centreOfView();
    const r = board.getBoundingClientRect();
    view.s = clamp(view.s * f, 1, 40);
    view.x = cx - r.width / view.s / 2; view.y = cy - r.height / view.s / 2;
    applyView(); renderBoard();
  }
  function fit() {
    const r = board.getBoundingClientRect();
    const b = BF.designBounds(items()) || { x: 0, y: 0, w: 80, h: 80 };
    const pad = 20;
    view.s = clamp(Math.min(r.width / (b.w + pad * 2), (r.height - 60) / (b.h + pad * 2)), 1, 30);
    view.x = b.x + b.w / 2 - r.width / view.s / 2; view.y = b.y + b.h / 2 - r.height / view.s / 2;
    applyView(); renderBoard();
  }

  /* ---------- tray drag & tap ---------- */
  let tdrag = null;
  tray.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.tp'); if (!el) return;
    tdrag = { id: +el.dataset.piece, x0: e.clientX, y0: e.clientY, ghost: null, pid: e.pointerId, el };
  });
  window.addEventListener('pointermove', (e) => {
    if (!tdrag || e.pointerId !== tdrag.pid) return;
    const dx = e.clientX - tdrag.x0, dy = e.clientY - tdrag.y0;
    if (!tdrag.ghost) {
      const vertical = Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx);
      const desktop = e.pointerType === 'mouse' && Math.hypot(dx, dy) > 6;
      if (!vertical && !desktop) return;
      const pc = BF.pieceById[tdrag.id];
      const g = document.createElementNS(NS, 'path');
      g.setAttribute('class', 'ghost'); g.setAttribute('d', BF.pathD(pc.pts));
      gOver.appendChild(g); tdrag.ghost = g;
      try { tdrag.el.setPointerCapture(e.pointerId); } catch (_) { /* fine */ }
    }
    const [mx, my] = toMM(e.clientX, e.clientY);
    const pc = BF.pieceById[tdrag.id];
    tdrag.at = [BF.snapTo(mx - pc.w / 2, opts.snap), BF.snapTo(my - pc.h / 2, opts.snap)];
    tdrag.ghost.setAttribute('transform', `translate(${tdrag.at[0]} ${tdrag.at[1]})`);
  });
  window.addEventListener('pointerup', (e) => {
    if (!tdrag || e.pointerId !== tdrag.pid) return;
    const t = tdrag; tdrag = null;
    if (t.ghost) {
      t.ghost.remove();
      const r = board.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (inside) placeFromTray(t.id, t.at[0], t.at[1]);
    } else if (Math.hypot(e.clientX - t.x0, e.clientY - t.y0) < 8) {
      const [cx, cy] = centreOfView(); const pc = BF.pieceById[t.id];
      placeFromTray(t.id, cx - pc.w / 2, cy - pc.h / 2);
    }
  });
  window.addEventListener('pointercancel', (e) => { if (tdrag && e.pointerId === tdrag.pid) { tdrag.ghost?.remove(); tdrag = null; } });
  tray.addEventListener('keydown', (e) => {
    const el = e.target.closest('.tp');
    if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const [cx, cy] = centreOfView(); placeFromTray(+el.dataset.piece, cx - 10, cy - 10); }
  });
  function placeFromTray(id, x, y) {
    const before = JSON.stringify(design);
    const p = addPiece(id, x, y);
    if (!p) return;
    undoStack.push(before);
    sel = new Set([p.uid]); changed();
  }

  /* ---------- letters (templates) ---------- */
  let curStyle = store.get('bf.style', 'slab');
  const tplByStyle = (sid) => BF.TEMPLATES.filter((t) => t.style === sid);
  const feasCache = new Map();
  function tplItems(t, ox, oy, group) {
    return t.pieces.map((q, i) => ({ uid: -(i + 1), piece: q.piece, x: q.x + ox, y: q.y + oy, rot: q.rot, flip: !!q.flip, pass: 1, group }));
  }
  function tplFeas(t) {
    const k = t.style + t.char + (t.stretched || '') + 'w' + (t.widened || '');
    if (!feasCache.has(k)) feasCache.set(k, BF.feasibility(tplItems(t, 0, 0, 1)));
    return feasCache.get(k);
  }
  function tplSVG(t) {
    const list = tplItems(t, 0, 0, 1);
    const b = BF.designBounds(list) || { x: 0, y: 0, w: 10, h: 10 };
    const W = Math.max(b.w, t.w || 0) + 4, H = Math.max(b.h, t.h || 0) + 4;
    const plan = tplFeas(t).plan.passOf;
    const fill = (p) => ['var(--p1)', 'var(--p2)', 'var(--p3)', '#1d1c19', '#8a8478', '#e0442b', '#1f6fb5', '#eaa21a', '#1d1c19'][(plan.get(p.uid) || 1) - 1] || '#555';
    return `<svg viewBox="-2 -2 ${W} ${H}">${list.map((p) => `<path fill="${fill(p)}" fill-opacity=".88" d="${BF.pathD(BF.placedPoints(p))}"/>`).join('')}${(t.unmatched || []).map((u) => `<path class="ref" d="${BF.pathD(u)}"/>`).join('')}${t.d ? `<path class="ref" d="${esc(t.d)}"/>` : ''}</svg>`;
  }
  function tagFor(t) {
    const f = tplFeas(t);
    if (t.unmatched && t.unmatched.length) return ['check', 'Check by hand'];
    if (opts.method === 'piece') { const n = (t.pieces || []).length; return ['one', `${n} press${n === 1 ? '' : 'es'}`]; }
    if (f.kind === 'one') return ['one', 'One stamp'];
    if (f.kind === 'passes') return ['passes', `${f.passes} passes`];
    return ['sets', opts.kits > 1 ? `${f.passes} passes` : `${f.passes} passes or 2 kits`];
  }
  function renderLetters() {
    const st = BF.STYLES.find((s) => s.id === curStyle) || BF.STYLES[0];
    $('style-tabs').innerHTML = BF.STYLES.map((s) => `<button role="tab" data-style="${s.id}" aria-selected="${s.id === st.id}">${esc(s.name)}</button>`).join('');
    $('style-note').textContent = `${st.name}: type height ${st.height ? st.height + ' mm' : '40 to 70 mm'}. Tap letters to spell a word; each one lands to the right of the last. Colours show the planned passes.` + (+$('lt-scale').value > 1 ? ` Poster size refills the letter with pieces at ${$('lt-scale').value}× (${st.height ? st.height * $('lt-scale').value + ' mm tall' : 'two or three times as tall'}), reusing pieces over several passes.` : '');
    $('lt-tall-l').hidden = $('lt-wide-l').hidden = !BF.TALL_STYLES.includes(st.id);
    if (+$('lt-wide').value && BF.TALL_STYLES.includes(st.id)) $('style-note').textContent += ` Wide letters are cut the other way, through flat strokes only, and lengthened with bars; letters built from slants (M, V, W, X …) keep their width.`;
    if (+$('lt-tall').value && BF.TALL_STYLES.includes(st.id)) $('style-note').textContent += ` Tall letters are cut across where only upright strokes cross and lengthened with bars, after the stretched letters of Will Mower's Alpha-Set poster. Letters marked "as drawn" have no clean place to cut.`;
    let sep = false;
    $('gallery').innerHTML = shownTpls(st.id).map((t) => {
      const [k, label] = tagFor(t);
      // the TypeBook's letters first, then the characters built for the app
      const head = t.extra && !sep ? ((sep = true), '<p class="gl-sep">Punctuation and accents, built from the same pieces</p>') : '';
      return head + `<button class="gl" data-char="${esc(t.char)}" aria-label="${esc(st.name)} ${esc(t.char)}">${tplSVG(t)}<span class="ch">${esc(t.char)}</span><span class="tag ${k}">${t.short ? 'as drawn' : label}</span></button>`;
    }).join('');
    const bad = BF.TEMPLATES.filter((t) => t.unmatched && t.unmatched.length);
    $('unmatched').innerHTML = bad.length
      ? '<p>Parts of these outlines did not match any of the 24 pieces. They show as dashed outlines: fill them in by hand.</p><p>' +
        BF.STYLES.map((s) => { const l = bad.filter((t) => t.style === s.id).map((t) => esc(t.char)); return l.length ? `<strong>${esc(s.name)}:</strong> ${l.join(' ')}` : ''; }).filter(Boolean).join('<br>') + '</p>'
      : '<p>Every letter matched.</p>';
  }
  $('lt-scale').onchange = () => renderLetters();
  $('lt-tall').value = String(store.get('bf.tall', 0));
  $('lt-tall').onchange = () => { store.set('bf.tall', +$('lt-tall').value); renderLetters(); };
  $('lt-wide').value = String(store.get('bf.wide', 0));
  $('lt-wide').onchange = () => { store.set('bf.wide', +$('lt-wide').value); renderLetters(); };
  // the letters as the gallery shows them: stretched when a height is chosen and the style allows it
  function shownTpls(sid) {
    const D = +$('lt-tall').value, W = +$('lt-wide').value;
    return (D || W) && BF.TALL_STYLES.includes(sid) ? BF.tall(sid, D, W) : tplByStyle(sid);
  }
  $('style-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-style]'); if (!b) return;
    curStyle = b.dataset.style; store.set('bf.style', curStyle); renderLetters();
  });
  $('gallery').addEventListener('click', (e) => {
    const b = e.target.closest('[data-char]'); if (!b) return;
    const t = shownTpls(curStyle).find((x) => x.char === b.dataset.char);
    const k = +$('lt-scale').value;
    if (k > 1) return bigLetter(t, k);
    placeTemplate(t);
    closeSheets();
  });
  /* Poster letters: the TypeBook letter scaled up, refilled with real pieces. Strokes
     become 20 or 30 mm wide, so the solver may reuse pieces over several passes. */
  /* Poster letters: the TypeBook letter scaled 2× or 3× and laid out on the 10 mm grid,
     then built from straight bars. Each run of cells along a stroke becomes the longest
     bars that fit (40, 30, 20 or 10 mm), upright in upright strokes, flat in flat ones. */
  function bigLetter(t, k) { closeSheets(); placeTemplate(bigTemplate(t, k)); }
  function bigTemplate(t, k, ky = k) {
    const list = tplItems(t, 0, 0, 1);
    const b = BF.designBounds(list);
    const C = 10, cols = Math.ceil(b.w * k / C), rows = Math.ceil(b.h * ky / C);
    const fine = BF.solver.targetFrom(cols * C, rows * C, (ctx) => {
      ctx.fillStyle = '#000';
      for (const p of list) {
        ctx.beginPath();
        BF.placedPoints(p).forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, (x - b.x) * k, (y - b.y) * ky));
        ctx.closePath(); ctx.fill();
      }
    });
    const f = C / BF.solver.RES, on = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let n = 0;
      for (let y = 0; y < f; y++) for (let x = 0; x < f; x++) n += fine.data[(r * f + y) * fine.W + c * f + x] || 0;
      on[r * cols + c] = n * 2 >= f * f ? 1 : 0;
    }
    const at = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && on[r * cols + c];
    const run = (c, r, dc, dr) => { let n = 0; while (at(c + dc * (n + 1), r + dr * (n + 1))) n++; return n; };
    // which way each cell's stroke runs
    const vert = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (at(c, r))
      vert[r * cols + c] = run(c, r, 0, 1) + run(c, r, 0, -1) > run(c, r, 1, 0) + run(c, r, -1, 0) ? 1 : 0;
    const split = (L) => { const out = []; while (L > 0) { const s = L === 5 ? 3 : Math.min(4, L); out.push(s); L -= s; } return out; };
    const BAR = { 1: 15, 2: 18, 3: 1, 4: 8 };
    const pieces = [];
    for (const v of [1, 0]) {
      const outer = v ? cols : rows, inner = v ? rows : cols;
      for (let o = 0; o < outer; o++) {
        let i = 0;
        while (i < inner) {
          const cell = (j) => (v ? j * cols + o : o * cols + j);
          if (!on[cell(i)] || vert[cell(i)] !== v) { i++; continue; }
          let L = 0; while (i + L < inner && on[cell(i + L)] && vert[cell(i + L)] === v) L++;
          let pos = i;
          for (const s of split(L)) {
            const id = BAR[s];
            pieces.push(v ? { piece: id, x: o * C, y: pos * C, rot: 0, flip: false } : { piece: id, x: pos * C, y: o * C, rot: s === 1 ? 0 : 90, flip: false });
            pos += s;
          }
          i += L;
        }
      }
    }
    // how much of the scaled outline the bars cover
    let tot = 0, hit = 0;
    for (let y = 0; y < fine.H; y++) for (let x = 0; x < fine.W; x++) if (fine.data[y * fine.W + x]) { tot++; if (on[Math.floor(y / f) * cols + Math.floor(x / f)]) hit++; }
    return { style: 'big' + k, char: t.char + '×' + k, label: `${t.char} at ${k}×`, pieces, coverage: tot ? hit / tot : 0, unmatched: [] };
  }
  BF.bigTemplate = bigTemplate;
  BF.bigLetter = bigLetter;
  function placeTemplate(t) {
    snapshot();
    const b = BF.designBounds(items());
    const ox = b ? BF.snapTo(b.x + b.w + 10, 10) : 0;
    const oy = b ? BF.snapTo(b.y, 10) : 0;
    const g = design.nextGroup;
    const list = tplItems(t, ox, oy, g);
    const plan = BF.planPasses(list);
    // more than three passes: stamp in rounds of three, each round its own group
    const rounds = Math.ceil(plan.count / 3);
    design.nextGroup += rounds;
    const fresh = new Set();
    for (const p of list) {
      const k = plan.passOf.get(p.uid);
      p.pass = ((k - 1) % 3) + 1; p.group = g + Math.floor((k - 1) / 3);
      p.uid = design.next++; fresh.add(p.uid); design.items.push(p);
    }
    for (const u of t.unmatched || []) design.refs.push({ group: g, x: ox, y: oy, pts: u });
    if (plan.count > 1 && !opts.passes) { opts.passes = true; $('opt-passes').checked = true; }
    sel = fresh;
    changed(); fit();
    toast(`${t.label || t.char} placed: ${list.length} pieces${plan.count > 1 ? `, ${plan.count} passes` : ''}${rounds > 1 ? ` in ${rounds} rounds` : ''}${t.coverage ? ` · ${Math.round(t.coverage * 100)}% of the outline` : ''}`);
  }
  BF.placeTemplate = placeTemplate;

  /* ---------- library: sections ---------- */
  let curLib = store.get('bf.lib', 'letters');
  function showLib(id) {
    curLib = id; store.set('bf.lib', id);
    for (const b of document.querySelectorAll('#lib-tabs [data-lib]')) b.setAttribute('aria-selected', b.dataset.lib === id);
    for (const sec of document.querySelectorAll('.lib')) sec.hidden = sec.id !== 'lib-' + id;
    if (id === 'letters') renderLetters();
    if (id === 'draw') renderDraw();
    if (id === 'wavy') renderWavy();
    if (id === 'pattern') renderPattern();
  }
  $('lib-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-lib]'); if (b) showLib(b.dataset.lib); });

  /* ---------- wavy & groovy ---------- */
  let wavyList = [];
  function renderWavy() {
    wavyList = BF.groovy.all({ big: $('gv-size').value === 'l', waves: +$('gv-waves').value, repeats: +$('gv-len').value });
    $('gv-gallery').innerHTML = wavyList.map((t, i) => {
      const [k, label] = tagFor(t);
      return `<button class="gl" data-gv="${i}" aria-label="${esc(t.label)}">${tplSVG(t)}<span class="ch sm">${esc(t.label)}</span><span class="tag ${k}">${label} · ${Math.round(t.w)} × ${Math.round(t.h)} mm</span></button>`;
    }).join('');
  }
  for (const id of ['gv-size', 'gv-waves', 'gv-len']) $(id).onchange = renderWavy;
  $('gv-gallery').addEventListener('click', (e) => {
    const b = e.target.closest('[data-gv]'); if (!b) return;
    placeTemplate(wavyList[+b.dataset.gv]); closeSheets();
  });

  /* ---------- patterns & borders: repeat a motif ---------- */
  const opt = (vals, sel) => vals.map((v) => `<option${v === sel ? ' selected' : ''}>${v}</option>`).join('');
  $('pt-n').innerHTML = opt([2, 3, 4, 5, 6, 8, 10, 12, 16, 24], 6);
  $('pt-rows').innerHTML = opt([2, 3, 4, 5, 6, 8], 3);
  let ptResult = null;
  function motif() {
    const list = sel.size ? items().filter((p) => sel.has(p.uid)) : items().slice();
    return { list, fromSel: sel.size > 0 };
  }
  /* Returns the copies as [{angle, mirror, cx, cy}] target centres, in mm. */
  function patternCopies(b, o) {
    const out = [];
    const sq = Math.max(b.w, b.h) + o.gap;
    const half5 = (v) => Math.ceil(v * 2 - 0.1) / 2;
    const turn = o.twist === 'r90', sx = half5((turn ? sq : b.w + o.gap)), sy = half5((turn ? sq : b.h + o.gap));
    const tw = (i) => ({ angle: o.twist === 'r90' ? 90 * i : o.twist === 'r180' && i % 2 ? 180 : 0, mirror: o.twist === 'mirror' && i % 2 === 1 });
    if (o.mode === 'row' || o.mode === 'col')
      for (let i = 0; i < o.n; i++) out.push(Object.assign(tw(i), o.mode === 'row' ? { cx: i * sx, cy: 0 } : { cx: 0, cy: i * sy }));
    else if (o.mode === 'grid')
      for (let j = 0; j < o.rows; j++) for (let i = 0; i < o.n; i++)
        out.push(Object.assign(tw(i + j), { cx: i * sx + (o.twist === 'brick' && j % 2 ? sx / 2 : 0), cy: j * sy }));
    else if (o.mode === 'ring') {
      const R = Math.max((Math.max(b.w, b.h) + o.gap) / (2 * Math.sin(Math.PI / o.n)), b.h / 2 + 5);
      for (let k = 0; k < o.n; k++) {
        const a = (360 / o.n) * k, r = (a * Math.PI) / 180;
        const t = tw(k);
        out.push({ angle: a + t.angle, mirror: t.mirror, cx: R * Math.sin(r), cy: -R * Math.cos(r) });
      }
    } else if (o.mode === 'frame') {
      const s = half5(sq), A = o.n, B = o.rows;
      for (let i = 0; i < A; i++) out.push({ angle: 0, cx: i * s, cy: 0 });
      for (let j = 0; j < B; j++) out.push({ angle: 90, cx: A * s, cy: j * s });
      for (let i = A; i > 0; i--) out.push({ angle: 180, cx: i * s, cy: B * s });
      for (let j = B; j > 0; j--) out.push({ angle: 270, cx: 0, cy: j * s });
    }
    return out;
  }
  function buildPattern() {
    const { list, fromSel } = motif();
    const mode = $('pt-mode').value;
    $('pt-rows-l').hidden = !(mode === 'grid' || mode === 'frame');
    $('pt-n-l').textContent = mode === 'frame' ? 'Across' : mode === 'grid' ? 'Columns' : 'Copies';
    $('pt-src').textContent = !list.length ? 'Put a motif on the board first: a piece, a letter or a wavy form. Select part of the board to repeat only that.'
      : `Repeating ${fromSel ? 'the selected' : 'everything on the board:'} ${list.length} piece${list.length > 1 ? 's' : ''}. Each copy is one stamping of the motif, so the kit only needs the pieces in it.`;
    if (!list.length) { ptResult = null; $('pt-view').innerHTML = ''; $('pt-info').textContent = ''; $('pt-place').disabled = true; return; }
    const b = BF.designBounds(list);
    const o = { mode, n: +$('pt-n').value, rows: +$('pt-rows').value, gap: +$('pt-gap').value, twist: $('pt-twist').value };
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const single = new Set(list.map((p) => (opts.passes ? p.pass : 1))).size === 1;
    const two = $('pt-two').checked && single;
    const out = [];
    patternCopies(b, o).forEach((c, ci) => {
      for (const p of list) {
        const q = BF.transformed(p, { mirror: c.mirror, angle: c.angle, cx, cy, dx: c.cx - cx, dy: c.cy - cy });
        q.copy = ci; q.srcGroup = p.group || 0;
        if (two) q.pass = (ci % 2) + 1; else if (!opts.passes) q.pass = 1;
        out.push(q);
      }
    });
    // keep the first copy where the motif was
    const pb = BF.designBounds(out);
    const first = BF.designBounds(out.filter((q) => q.copy === 0));
    const dx = mode === 'ring' || mode === 'frame' ? b.x - pb.x : b.x - first.x, dy = mode === 'ring' || mode === 'frame' ? b.y - pb.y : b.y - first.y;
    for (const q of out) { q.x = Math.round((q.x + dx) * 100) / 100; q.y = Math.round((q.y + dy) * 100) / 100; }
    const copies = out.length / list.length;
    ptResult = { out, list, two };
    const fb = BF.designBounds(out);
    const ink = (q) => (two || opts.passes ? ['var(--p1)', 'var(--p2)', 'var(--p3)'][(q.pass || 1) - 1] : 'var(--ink)');
    $('pt-view').setAttribute('viewBox', `${fb.x - 4} ${fb.y - 4} ${fb.w + 8} ${fb.h + 8}`);
    $('pt-view').innerHTML = out.map((q) => `<path fill="${ink(q)}" fill-opacity=".88" d="${BF.pathD(BF.placedPoints(q))}"/>`).join('');
    $('pt-info').textContent = `${copies} copies · ${fmt(fb.w)} × ${fmt(fb.h)} mm · ${out.length} stampings in all.` + (two ? ' Two inks: stamp the odd copies, change ink, then the even ones.' : $('pt-two').checked ? ' Two inks needs a one-pass motif.' : '');
    $('pt-place').disabled = false;
  }
  function renderPattern() { buildPattern(); }
  for (const id of ['pt-mode', 'pt-n', 'pt-rows', 'pt-gap', 'pt-twist', 'pt-two']) $(id).onchange = buildPattern;
  $('pt-place').onclick = () => {
    if (!ptResult) return;
    snapshot();
    const { out, list, two } = ptResult;
    const gone = new Set(list.map((p) => p.uid));
    const oldGroups = new Set(list.map((p) => p.group).filter(Boolean));
    design.items = items().filter((p) => !gone.has(p.uid));
    design.refs = design.refs.filter((r) => !oldGroups.has(r.group));
    const gmap = new Map(); const fresh = new Set();
    for (const q of out) {
      const key = q.copy + '/' + q.srcGroup;
      if (!gmap.has(key)) gmap.set(key, design.nextGroup++);
      const p = { uid: design.next++, piece: q.piece, x: q.x, y: q.y, rot: q.rot, flip: q.flip, pass: q.pass || 1, group: gmap.get(key) };
      design.items.push(p); fresh.add(p.uid);
    }
    if (two && !opts.passes) { opts.passes = true; $('opt-passes').checked = true; }
    sel = fresh; closeSheets(); changed(); fit();
    toast(`Pattern placed: ${out.length / list.length} copies`);
  };
  BF.pattern = { build: buildPattern, get result() { return ptResult; } };

  /* ---------- solver results: preview + place ---------- */
  let solveSeq = 0;
  function resultSVG(target, r) {
    const R = BF.solver.RES;
    let cells = '';
    for (let y = 0; y < target.H; y++) for (let x = 0; x < target.W; x++) if (target.data[y * target.W + x]) cells += `M${x * R} ${y * R}h${R}v${R}h${-R}z`;
    const list = r ? r.pieces.map((q, i) => ({ uid: -(i + 1), ...q, flip: !!q.flip, pass: 1, group: 1 })) : [];
    const plan = BF.planPasses(list).passOf;
    const cols = ['var(--p1)', 'var(--p2)', 'var(--p3)', '#1d1c19', '#8a8478', '#e0442b', '#1f6fb5', '#eaa21a', '#1d1c19'];
    return { vb: `-2 -2 ${target.W * R + 4} ${target.H * R + 4}`, body: `<path class="tgt" d="${cells}"/>` + list.map((p) => `<path fill="${cols[(plan.get(p.uid) || 1) - 1] || '#555'}" fill-opacity=".85" stroke="#fff" stroke-width=".4" d="${BF.pathD(BF.placedPoints(p))}"/>`).join('') };
  }
  function describe(r) {
    const list = r.pieces.map((q, i) => ({ uid: i + 1, ...q, flip: !!q.flip }));
    const f = BF.feasibility(list);
    return `${r.pieces.length} pieces cover ${Math.round(r.coverage * 100)}% of the shape · ${f.kind === 'one' ? 'one stamp' : f.passes + ' passes'}. Pink shows what is left uncovered.`;
  }
  function runSolver(target, oneKit, done, square) {
    const seq = ++solveSeq;
    setTimeout(() => {
      if (seq !== solveSeq) return;
      const r = BF.solver.fillShape(target, { oneKit, square });
      if (seq === solveSeq) done(r);
    }, 30);
  }


  /* ---------- draw your own ---------- */
  let draw = store.get('bf.draw', null);
  if (!draw || !Array.isArray(draw.on)) draw = { n: 8, on: [] };
  let drawResult = null;
  function renderDraw() {
    const n = draw.n; $('dr-size').value = String(n);
    const on = new Set(draw.on);
    const g = $('dr-grid'); g.setAttribute('viewBox', `0 0 ${n * 10} ${n * 10}`);
    let h = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h += `<rect class="c${on.has(y * n + x) ? ' on' : ''}" data-i="${y * n + x}" x="${x * 10}" y="${y * 10}" width="10" height="10"/>`;
    if (drawResult) {
      const plan = BF.planPasses(drawResult.pieces.map((q, i) => ({ uid: -(i + 1), ...q, flip: !!q.flip }))).passOf;
      const cols = ['var(--p1)', 'var(--p2)', 'var(--p3)', '#1d1c19', '#8a8478', '#e0442b', '#1f6fb5', '#eaa21a', '#1d1c19'];
      h += '<g pointer-events="none">' + drawResult.pieces.map((q, i) => `<path fill="${cols[(plan.get(-(i + 1)) || 1) - 1] || '#555'}" fill-opacity=".85" stroke="#fff" stroke-width=".4" d="${BF.pathD(BF.placedPoints({ ...q, flip: !!q.flip }))}"/>`).join('') + '</g>';
    }
    g.innerHTML = h;
    $('dr-place').disabled = !drawResult || !drawResult.pieces.length;
  }
  let painting = null;
  $('dr-grid').addEventListener('pointerdown', (e) => {
    const c = e.target.closest('[data-i]'); if (!c) return;
    $('dr-grid').setPointerCapture(e.pointerId);
    const i = +c.dataset.i; const on = new Set(draw.on);
    painting = !on.has(i); paint(i);
  });
  $('dr-grid').addEventListener('pointermove', (e) => {
    if (painting === null) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const c = el && el.closest && el.closest('#dr-grid [data-i]'); if (c) paint(+c.dataset.i);
  });
  const stopPaint = () => { if (painting !== null) { painting = null; store.set('bf.draw', draw); } };
  $('dr-grid').addEventListener('pointerup', stopPaint); $('dr-grid').addEventListener('pointercancel', stopPaint);
  function paint(i) {
    const on = new Set(draw.on);
    if (painting === on.has(i)) return;
    painting ? on.add(i) : on.delete(i);
    draw.on = [...on]; drawResult = null; $('dr-info').textContent = '';
    renderDraw();
  }
  $('dr-size').onchange = () => {
    const n = +$('dr-size').value, old = draw.n;
    draw.on = draw.on.map((i) => [i % old, Math.floor(i / old)]).filter(([x, y]) => x < n && y < n).map(([x, y]) => y * n + x);
    draw.n = n; drawResult = null; store.set('bf.draw', draw); renderDraw();
  };
  $('dr-clear').onclick = () => { draw.on = []; drawResult = null; store.set('bf.draw', draw); renderDraw(); };
  $('dr-go').onclick = () => {
    if (!draw.on.length) { $('dr-info').textContent = 'Paint some squares first.'; return; }
    const n = draw.n, on = new Uint8Array(n * n); for (const i of draw.on) on[i] = 1;
    const t = BF.solver.targetFromCells(n, n, on, 10);
    $('dr-info').textContent = 'Working out which pieces fit…';
    runSolver(t, $('dr-one').checked, (r) => {
      drawResult = { style: 'tmp' + solveSeq, char: 'drawing', label: 'Your shape', w: n * 10, h: n * 10, pieces: r.pieces, unmatched: [] };
      $('dr-info').textContent = r.pieces.length ? describe(r) : 'Nothing fits yet: paint bigger areas (pieces are at least 10 × 10 mm).';
      renderDraw();
    }, true);
  };
  $('dr-place').onclick = () => { if (drawResult) { placeTemplate(drawResult); closeSheets(); } };

  /* ---------- sheets ---------- */
  function openSheet(id) { closeSheets(); $(id).hidden = false; }
  function closeSheets() {
    document.querySelectorAll('.sheet').forEach((s) => (s.hidden = true));
    // move the preview back to the side panel
    const pv = $('preview'); const tools = document.querySelector('.pv-tools');
    if (tools && tools.parentElement !== $('side')) { $('side').insertBefore(tools, $('side').children[1]); }
    if (pv && pv.parentElement !== $('side')) tools.after(pv);
    $('preview').after($('edition'));
  }
  document.addEventListener('click', (e) => {
    if (e.target.matches('[data-close]') || e.target.classList.contains('sheet')) closeSheets();
  });
  $('btn-letters').onclick = () => { showLib(curLib); openSheet('sheet-letters'); };
  $('btn-preview').onclick = () => {
    openSheet('sheet-preview');
    const slot = $('preview-slot');
    slot.appendChild(document.querySelector('.pv-tools'));
    slot.appendChild($('preview'));
    slot.appendChild($('edition'));
  };
  $('btn-preview2').onclick = () => $('btn-preview').click();
  $('btn-menu').onclick = () => { $('design-name').value = design.name || ''; renderSaved(); openSheet('sheet-menu'); };

  /* ---------- save / load ---------- */
  function renderSaved() {
    const all = store.get('bf.designs', {});
    const names = Object.keys(all).sort();
    $('saved').innerHTML = names.length ? names.map((n) => `<div class="it"><span>${esc(n)} <small class="note">${all[n].items.length} pieces</small></span><button data-load="${esc(n)}">Open</button><button data-del="${esc(n)}" class="danger">Delete</button></div>`).join('') : '<p class="note">Saved designs appear here. They stay in this browser.</p>';
  }
  $('btn-save').onclick = () => {
    const n = $('design-name').value.trim() || 'Design ' + new Date().toLocaleDateString();
    design.name = n;
    const all = store.get('bf.designs', {}); all[n] = JSON.parse(JSON.stringify(design)); store.set('bf.designs', all);
    persist(); renderSaved(); toast(`Saved “${n}”`);
  };
  $('saved').addEventListener('click', (e) => {
    const l = e.target.closest('[data-load]'), d = e.target.closest('[data-del]');
    const all = store.get('bf.designs', {});
    if (l) { snapshot(); design = JSON.parse(JSON.stringify(all[l.dataset.load])); design.refs = design.refs || []; sel.clear(); changed(); closeSheets(); fit(); }
    if (d) { delete all[d.dataset.del]; store.set('bf.designs', all); renderSaved(); }
  });
  $('btn-clear').onclick = () => { if (!items().length) return; snapshot(); design.items = []; design.refs = []; design.labels = {}; sel.clear(); changed(); closeSheets(); toast('Board cleared. Undo brings it back.'); };

  function validDesign(d) {
    if (!d || !Array.isArray(d.items)) return null;
    const out = { name: String(d.name || ''), items: [], refs: [], next: 1, nextGroup: 1 };
    for (const p of d.items) {
      const id = +p.piece; if (!BF.pieceById[id]) continue;
      out.items.push({ uid: out.next++, piece: id, x: +p.x || 0, y: +p.y || 0, rot: BF.norm(+p.rot || 0), flip: !!p.flip, pass: [1, 2, 3].includes(+p.pass) ? +p.pass : 1, group: +p.group || 0 });
      if (INK_NAMES[p.ink]) out.items[out.items.length - 1].ink = p.ink;
    }
    for (const r of d.refs || []) if (Array.isArray(r.pts)) out.refs.push({ group: +r.group || 0, x: +r.x || 0, y: +r.y || 0, pts: r.pts.map(([x, y]) => [+x, +y]) });
    out.nextGroup = Math.max(1, ...out.items.map((p) => p.group + 1));
    if (d.labels && typeof d.labels === 'object') { out.labels = {}; for (const [k, v] of Object.entries(d.labels)) out.labels[+k] = String(v).slice(0, 60); }
    return out;
  }
  $('im-json').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = validDesign(JSON.parse(await f.text()));
      if (!d) throw new Error('bad');
      snapshot(); design = d; sel.clear(); changed(); closeSheets(); fit(); toast(`Imported ${d.items.length} pieces`);
    } catch (err) { toast('That file is not a BlockFace design'); }
    e.target.value = '';
  };

  /* ---------- export ---------- */
  function exportName(ext) { return (design.name || 'blockface').replace(/[^\w-]+/g, '_') + '.' + ext; }
  function showExport(title, blob, ext, text, imgURL) {
    const url = URL.createObjectURL(blob);
    $('ex-title').textContent = title;
    $('ex-body').innerHTML = `${imgURL ? `<img alt="Export preview" src="${imgURL}">` : ''}
      <div class="row wrap"><a id="ex-dl" href="${url}" download="${exportName(ext)}"><button>Download ${ext.toUpperCase()}</button></a>${text ? '<button id="ex-copy">Copy</button>' : ''}</div>
      ${text ? `<textarea readonly id="ex-text">${esc(text)}</textarea>` : '<p class="note">On a phone, press and hold the image to save it.</p>'}`;
    if (text) $('ex-copy').onclick = () => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy was blocked: select the text instead'));
    openSheet('sheet-export');
    BF.lastExport = { title, ext, size: blob.size, text };
  }
  $('ex-svg').onclick = () => {
    const r = previewSVG(true); if (!r) return toast('Nothing to export yet');
    const text = '<?xml version="1.0" encoding="UTF-8"?>\n' + r.svg;
    const blob = new Blob([text], { type: 'image/svg+xml' });
    showExport(`SVG · ${fmt(r.W)} × ${fmt(r.H)} mm`, blob, 'svg', text, URL.createObjectURL(blob));
  };
  $('ex-json').onclick = () => {
    const text = JSON.stringify({ app: 'blockface', version: 1, name: design.name, items: items().map(({ piece, x, y, rot, flip, pass, group, ink }) => ({ piece, x, y, rot, flip, pass, group, ink })), refs: design.refs, labels: design.labels }, null, 1);
    showExport('Design JSON', new Blob([text], { type: 'application/json' }), 'json', text);
  };
  $('ex-cons').onclick = () => BF.modular.exportSheet();
  $('ex-png').onclick = async () => {
    const r = previewSVG(true); if (!r) return toast('Nothing to export yet');
    const blob = await pngBlob(r, 300);
    showExport(`PNG · ${fmt(r.W)} × ${fmt(r.H)} mm at 300 dpi`, blob, 'png', null, URL.createObjectURL(blob));
  };
  async function pngBlob(r, dpi) {
    const ppm = dpi / 25.4;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(r.W * ppm)); c.height = Math.max(1, Math.round(r.H * ppm));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(ppm, ppm);
    if (opts.mirror) { ctx.translate(r.W, 0); ctx.scale(-1, 1); }
    ctx.fillStyle = '#000';
    let list = items(); if (opts.pvPass) list = list.filter((p) => p.pass === opts.pvPass);
    const b = BF.designBounds(list);
    if (opts.ink === 'pass') { ctx.globalCompositeOperation = 'multiply'; list = inkOrder(list); }
    for (const p of list) {
      if (opts.ink === 'pass') ctx.fillStyle = colorOf(p);
      ctx.beginPath();
      BF.placedPoints(p).forEach(([x, y], i) => (i ? ctx.lineTo(x - b.x, y - b.y) : ctx.moveTo(x - b.x, y - b.y)));
      ctx.closePath(); ctx.fill();
    }
    const raw = await new Promise((res) => c.toBlob(res, 'image/png'));
    return withPhys(new Uint8Array(await raw.arrayBuffer()), Math.round(ppm * 1000));
  }
  /* add a pHYs chunk so the PNG prints at true size */
  const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function withPhys(png, ppmetre) {
    const chunk = new Uint8Array(21); const dv = new DataView(chunk.buffer);
    dv.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4); dv.setUint32(8, ppmetre); dv.setUint32(12, ppmetre); chunk[16] = 1;
    dv.setUint32(17, crc32(chunk.subarray(4, 17)));
    const at = 8 + 25; // after signature + IHDR
    const out = new Uint8Array(png.length + 21);
    out.set(png.subarray(0, at)); out.set(chunk, at); out.set(png.subarray(at), at + 21);
    return new Blob([out], { type: 'image/png' });
  }
  BF.pngBlob = pngBlob; BF.withPhys = withPhys;

  /* ---------- toolbar + options ---------- */
  $('act-rot').onclick = () => rotateSel(1);
  $('act-fine').onclick = () => rotateSel(1, true);
  $('act-flip').onclick = flipSel;
  $('act-pass').onclick = () => setPass('next');
  $('act-del').onclick = deleteSel;
  $('act-dup').onclick = duplicateSel;
  $('act-pat').onclick = () => { showLib('pattern'); openSheet('sheet-letters'); };
  $('btn-undo').onclick = undo;
  $('btn-auto').onclick = autoPasses;
  $('z-in').onclick = () => zoom(1.3);
  $('z-out').onclick = () => zoom(1 / 1.3);
  $('z-fit').onclick = fit;
  const bindOpt = (id, key, conv) => {
    const el = $(id);
    if (el.type === 'checkbox') el.checked = !!opts[key]; else el.value = String(opts[key]);
    el.onchange = () => { opts[key] = el.type === 'checkbox' ? el.checked : conv(el.value); changed(); };
  };
  bindOpt('opt-unlimited', 'unlimited');
  bindOpt('opt-passes', 'passes');
  bindOpt('opt-mirror', 'mirror');
  bindOpt('pv-pass', 'pvPass', Number);
  bindOpt('pv-ink', 'ink', String);
  bindOpt('opt-snap', 'snap', Number);
  /* your kit: how many kits, and which ink pads you own */
  const ownedInks = () => (Array.isArray(opts.myInks) && opts.myInks.length ? opts.myInks.filter((k) => INK_NAMES[k]) : Object.keys(INK_NAMES));
  $('opt-kits').value = String(opts.kits);
  const showMethod = () => { $('opt-method').value = opts.method; $('opt-kits').closest('label').hidden = opts.method === 'piece'; $('opt-mirror').checked = opts.mirror; };
  showMethod();
  $('opt-method').onchange = () => {
    opts.method = $('opt-method').value; opts.mirror = opts.method === 'block';
    showMethod(); persist(); changed(); if (!$('sheet-letters').hidden) renderLetters();
    toast(opts.method === 'piece' ? 'Piece by piece: the proof shows the paper as you lay it out' : 'Whole block: the proof is mirrored, as the block prints');
  };
  $('opt-kits').onchange = () => { opts.kits = BF.kits = +$('opt-kits').value; feasCache.clear(); persist(); changed(); if (!$('sheet-letters').hidden) renderLetters(); toast(opts.kits > 1 ? 'Two kits: a piece can be used twice in one pass' : 'One kit'); };
  $('opt-inks').innerHTML = Object.entries(INK_NAMES).map(([k, v]) => `<label class="switch ink-chk"><input type="checkbox" value="${k}"${ownedInks().includes(k) ? ' checked' : ''}><i style="background:${v[1]}"></i>${v[0]}</label>`).join('');
  $('opt-inks').addEventListener('change', () => {
    const on = [...$('opt-inks').querySelectorAll('input:checked')].map((x) => x.value);
    opts.myInks = on.length ? on : null; persist();
    if (!on.length) toast('No inks ticked: all inks are offered');
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input,textarea,select') || !$('build').hidden || !$('pb').hidden) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    if (k === 'r') rotateSel(e.shiftKey ? -1 : 1, e.altKey);
    else if (k === 'a' && sel.size) rotateSel(1, true);
    else if (k === 'f') flipSel();
    else if (k === 'p') setPass('next');
    else if (['1', '2', '3'].includes(k)) setPass(+k);
    else if (k === 'd') duplicateSel();
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); deleteSel(); }
    else if (k === 'escape') { closeSheets(); sel.clear(); renderBoard(); renderStatus(); }
    else if (k.startsWith('arrow') && sel.size) {
      e.preventDefault(); snapshot();
      const st = e.shiftKey ? 10 : opts.snap;
      const [dx, dy] = { arrowleft: [-st, 0], arrowright: [st, 0], arrowup: [0, -st], arrowdown: [0, st] }[k];
      for (const u of sel) { const p = byUid(u); p.x += dx; p.y += dy; }
      changed();
    }
  });

  let toastT;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

  /* ---------- API for build.js and tests ---------- */
  BF.app = {
    get design() { return design; }, get opts() { return opts; }, get sel() { return sel; }, get view() { return view; },
    analysis: () => analysis, changed, addPiece, rotateSel, flipSel, setPass, autoPasses, undo, fit, toast, previewSVG, validDesign,
    tplItems, tplByStyle,
    select(uids) { sel = new Set(uids); renderBoard(); renderStatus(); },
    showExport, closeSheets, INKS, INK_NAMES, ownedInks: () => ownedInks(), colorOf, inkOrder,
    /* the motif for patterns: the selection, or everything on the board */
    motif() { const list = sel.size ? items().filter((p) => sel.has(p.uid)) : items().slice(); return list.map((p) => Object.assign({}, p)); },
    /* add pattern stampings: [{pieces:[...]}], each stamping its own group (per source group) */
    addStampings(stamps, replaceUids) {
      snapshot();
      if (replaceUids === 'all') { design.items = []; design.refs = []; design.labels = {}; }
      else if (replaceUids) { const gone = new Set(replaceUids); design.items = items().filter((p) => !gone.has(p.uid)); }
      const fresh = new Set();
      design.labels = design.labels || {};
      for (const st of stamps) {
        const gmap = new Map();
        for (const key of [...new Set(st.pieces.map((q) => q.group || 0))].sort((a, b) => a - b)) {
          gmap.set(key, design.nextGroup++); if (st.label) design.labels[gmap.get(key)] = key ? `${st.label}, round ${key + 1}` : st.label;
        }
        for (const q of st.pieces) {
          const key = q.group || 0;
          const p = { uid: design.next++, piece: q.piece, x: q.x, y: q.y, rot: q.rot, flip: !!q.flip, pass: q.pass || 1, group: gmap.get(key) };
          if (INK_NAMES[q.ink]) p.ink = q.ink;
          design.items.push(p); fresh.add(p.uid);
        }
      }
      if (stamps.some((st) => st.pieces.some((q) => (q.pass || 1) > 1)) && !opts.passes) { opts.passes = true; $('opt-passes').checked = true; }
      sel = fresh; changed(); fit();
    },
    load(d) { design = validDesign(d); sel.clear(); changed(); fit(); },
  };

  /* ---------- start ---------- */
  if (!items().length && !store.get('bf.visited', false)) {
    // first visit: open mid-use with a Slab "B" to play with
    const t = BF.TEMPLATES.find((x) => x.style === 'slab' && x.char === 'B');
    if (t) { placeTemplate(t); undoStack.length = 0; sel.clear(); $('toast').classList.remove('on'); }
    store.set('bf.visited', true);
  }
  changed(true);
  requestAnimationFrame(fit);
  window.addEventListener('resize', () => { applyView(); });
})();
