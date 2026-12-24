/* The simple way through: Your prints (home), then a new print in three steps.
   Words → Look (twelve versions to choose from, with hearts and Keep locks, after
   Coolors) → Stamp (the build guide). Everything else stays under Board ▾ and Menu. */
(function () {
  'use strict';
  const BF = window.BF, app = BF.app, mk = BF.make;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IDEAS = ['HELLO', 'GOOD\nMOOD', 'THANK\nYOU', 'HAPPY\nBIRTHDAY', 'LOVE', 'SUNDAY', 'yes!', 'HOME\nSWEET\nHOME', 'DEEP\nEND', 'CHEERS', 'BE KIND', 'make\nthings', 'OPEN', 'MERCI', 'XO', 'good\nmorning'];
  const N = 12;
  const svgCache = new Map();
  const thumb = (x) => { const k = mk.key(x); if (!svgCache.has(k)) svgCache.set(k, mk.snapSVG(x)); return svgCache.get(k); };
  const words = (t) => esc(String(t || '').replace(/\s*\n\s*/g, ' ').trim() || '(no words)');
  const ago = (t) => {
    if (!t) return '';
    const d = Math.floor((Date.now() - t) / 864e5);
    return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 7 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  /* ---------- home ---------- */
  let tab = 'all', board = null;
  function showHome() {
    closeNP(); closeTools(); app.closeSheets();
    $('home').hidden = false; $('main').hidden = true; $('btn-home').setAttribute('aria-pressed', 'true');
    renderHome();
  }
  function hideHome() {
    if ($('home').hidden) return;
    $('home').hidden = true; $('main').hidden = false; $('btn-home').setAttribute('aria-pressed', 'false');
    requestAnimationFrame(() => app.fit());
  }
  function card(p, extra) {
    return `<div class="lk" data-open="${esc(p.id || '')}" data-i="${extra && extra.i != null ? extra.i : ''}" role="button" tabindex="0" aria-label="Open ${words(p.snap.st.text)}">
      <div class="lk-pic">${extra && extra.svg != null ? extra.svg : thumb(p.snap)}</div>
      <button class="heart" data-heart aria-pressed="${!!p.hearted}" aria-label="${p.hearted ? 'Remove heart' : 'Heart this look'}">${p.hearted ? '♥' : '♡'}</button>
      ${extra && extra.nocap ? '' : `<span class="lk-cap"><b>${words(p.snap.st.text)}</b>${p.stamped ? `Stamped ${ago(p.stamped)}` : p.hearted ? `Hearted ${ago(p.at)}` : ''}${(p.boards || []).length ? ` · ${esc(p.boards.join(', '))}` : ''}</span>`}
    </div>`;
  }
  function renderHome() {
    const P = mk.prints(), B = mk.boards();
    document.querySelectorAll('[data-hm]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.hm === tab)));
    const hc = P.filter((p) => p.hearted).length;
    $('hm-hc').textContent = hc ? `(${hc})` : '';
    $('hm-boards').hidden = tab !== 'boards';
    if (tab === 'boards') {
      if (board && !B.includes(board)) board = null;
      if (!board && B.length) board = B[0];
      $('hm-boards').innerHTML = B.map((b) => `<button data-board="${esc(b)}" aria-pressed="${b === board}">${esc(b)}</button>`).join('') + '<button data-board-new class="more">+ New board</button>';
    }
    const list = tab === 'hearts' ? P.filter((p) => p.hearted) : tab === 'stamped' ? P.filter((p) => p.stamped) : tab === 'boards' ? P.filter((p) => board && (p.boards || []).includes(board)) : P;
    $('hm-grid').innerHTML = list.map((p) => card(p)).join('');
    const empty = !list.length;
    $('hm-empty').hidden = !empty;
    $('hm-empty').textContent = tab === 'boards' ? (B.length ? 'Nothing on this board yet. Open a print and add it from there.' : 'Boards are your own groups, like Christmas cards. Make one with + New board.')
      : tab === 'stamped' ? 'Prints you stamp land here.' : 'Nothing here yet. Start a new print, and tap ♡ on any look you like.';
  }
  $('home').addEventListener('click', (e) => {
    const t = e.target.closest('[data-hm]');
    if (t) { tab = t.dataset.hm; renderHome(); return; }
    const bn = e.target.closest('[data-board-new]');
    if (bn) { const n = (prompt('Name the board, like "Christmas cards"') || '').trim(); if (n) { mk.addBoard(n); board = n; renderHome(); } return; }
    const b = e.target.closest('[data-board]');
    if (b) { board = b.dataset.board; renderHome(); return; }
    const c = e.target.closest('.lk[data-open]');
    if (!c) return;
    const p = mk.prints().find((q) => q.id === c.dataset.open);
    if (!p) return;
    if (e.target.closest('[data-heart]')) { mk.heart(p.snap, !p.hearted); app.toast(p.hearted ? 'Heart removed' : 'Hearted'); renderHome(); return; }
    openPick(p.snap, 'home');
  });
  $('home').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.lk')) { e.preventDefault(); e.target.click(); } });

  /* ---------- new print ---------- */
  let step = 'words', from = 'new', looks = [], prev = null, stamping = false;
  const keep = { letters: false, inks: false, border: false };
  function openNP(s) {
    closeTools(); app.closeSheets();
    $('np').hidden = false; go(s || 'words');
  }
  function closeNP() { $('np').hidden = true; }
  function go(s) {
    step = s;
    for (const el of document.querySelectorAll('[data-np]')) el.hidden = el.dataset.np !== s;
    const at = { words: 0, look: 1, pick: 1 }[s];
    document.querySelectorAll('.np-steps li').forEach((li, i) => { li.classList.toggle('on', i === at); li.classList.toggle('done', i < at); });
    $('np-title').textContent = s === 'words' ? 'New print' : s === 'look' ? 'Pick a look' : from === 'home' ? 'Your print' : 'This look';
    $('np-back').hidden = s === 'words';
    $('np-prev12').hidden = s !== 'look';
    $('np-heart').hidden = s !== 'pick';
    $('np-next').textContent = s === 'words' ? 'Next: pick a look →' : s === 'look' ? '↻ Shuffle' : 'Stamp this →';
    $('np-next').classList.toggle('stamp', s === 'pick');
    $('np').querySelector('.np-body').scrollTop = 0;
  }
  function startWords() {
    from = 'new';
    const t = mk.st.text;
    $('np-text').value = t;
    const some = IDEAS.slice().sort(() => Math.random() - 0.5).slice(0, 8);
    $('np-ideas').innerHTML = some.map((w) => `<button type="button" data-w="${esc(w)}">${words(w)}</button>`).join('');
    openNP('words');
    setTimeout(() => { $('np-text').focus(); $('np-text').select(); }, 50);
  }
  function shuffle(first) {
    const text = $('np-text').value.trim() ? $('np-text').value : 'HELLO';
    if (!first && looks.length) prev = looks;
    if (first) prev = null;
    looks = mk.deal(N, keep, text);
    $('np-prev12').disabled = !prev;
    renderLooks();
  }
  function renderLooks() {
    $('np-grid').innerHTML = looks.map((l, i) => {
      const p = mk.findPrint(l.snap);
      return card({ id: '', snap: l.snap, hearted: !!(p && p.hearted) }, { i, svg: l.svg, nocap: true });
    }).join('');
    $('np').querySelector('.np-body').scrollTop = 0;
  }
  $('np-grid').addEventListener('click', (e) => {
    const c = e.target.closest('.lk'); if (!c) return;
    const l = looks[+c.dataset.i]; if (!l) return;
    if (e.target.closest('[data-heart]')) {
      const on = !mk.isHearted(l.snap); mk.heart(l.snap, on);
      const h = c.querySelector('[data-heart]'); h.setAttribute('aria-pressed', String(on)); h.textContent = on ? '♥' : '♡';
      h.classList.remove('pop'); void h.offsetWidth; if (on) h.classList.add('pop');
      app.toast(on ? 'Hearted: it is in Your prints' : 'Heart removed');
      return;
    }
    openPick(l.snap, 'new');
  });
  $('np-grid').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.lk')) { e.preventDefault(); e.target.click(); } });

  /* ---------- one look ---------- */
  function openPick(x, src) {
    from = src; mk.load(x);
    if (src === 'home') $('np-text').value = x.st.text;
    openNP('pick'); renderPick();
  }
  function letterSVG(sid, ch) {
    const r = mk.typeset(ch, sid, 1, { ink: 'black' });
    if (!r.all.length) return '';
    const b = r.bounds, m = 3;
    return `<svg viewBox="${b.x - m} ${b.y - m} ${b.w + 2 * m} ${b.h + 2 * m}" aria-hidden="true"><g fill="currentColor">${r.all.map((p) => `<path d="${BF.pathD(BF.placedPoints(p))}"/>`).join('')}</g></svg>`;
  }
  const TRICKS = [
    ['carved', 'Carved', (s) => s.over === 2, (on) => ({ over: on ? 2 : 0 })],
    ['accent', 'One accent', (s) => s.lines === 'accent', (on) => ({ lines: on ? 'accent' : 'one' })],
    ['over', 'Overprint', (s) => s.over === 5, (on) => ({ over: on ? 5 : 0 })],
    ['double', 'Doubled', (s) => s.over === 10, (on) => ({ over: on ? 10 : 0 })],
    ['two', 'Two-tone', (s) => s.lines === 'two', (on) => ({ lines: on ? 'two' : 'one' })],
    ['curves', 'Curves', (s) => s.lines === 'curves', (on) => ({ lines: on ? 'curves' : 'one' })],
    ['vowels', 'Vowels', (s) => s.pop, (on) => ({ pop: on }), true],
    ['cap', 'Big first', (s) => s.cap, (on) => ({ cap: on }), true],
    ['waves', 'Waves', (s) => !!s.waves, (on) => ({ waves: on ? 1 : 0 }), true],
    ['turns', 'Random turns', (s) => !!s.turns, (on) => ({ turns: on ? 1 : 0 }), true],
    ['echo', 'Echo', (s) => s.echo, (on) => ({ echo: on }), true],
    ['sten', 'Stencil', (s) => !!s.sten, (on) => ({ sten: on })],
    ['stag', 'Staggered', (s) => !!s.stag, (on, s) => Object.assign({ stag: on ? 1 : 0 }, on && !BF.TALL_STYLES.includes(s.style) ? { style: 'standard' } : {}), true],
  ];
  function renderPick() {
    const c = mk.current(), s = mk.st;
    $('np-view').innerHTML = c.svg || '<p class="note">Type some letters first.</p>';
    const lines = s.text.split('\n').length;
    $('np-idea').textContent = c.idea.replace(/^./, (x) => x.toUpperCase()) + '.';
    $('np-info').textContent = `${c.info.replace(/\s+No .*$/, '')} About ${c.presses} presses${lines > 1 ? `, ${lines} lines` : ''}.`;
    const hearted = mk.isHearted(c.snap);
    $('np-heart').setAttribute('aria-pressed', String(hearted)); $('np-heart').textContent = hearted ? '♥ Hearted' : '♡ Heart';
    const p = mk.findPrint(c.snap);
    $('np-remove').hidden = !p;
    const B = mk.boards();
    $('np-board').innerHTML = '<option value="">Choose…</option>' + B.map((b) => `<option value="${esc(b)}">${(p && (p.boards || []).includes(b)) ? '✓ ' : ''}${esc(b)}</option>`).join('') + '<option value="+">+ New board…</option>';
    // fine-tune
    const ch = (s.text.replace(/\s/g, '')[0] || 'A');
    $('ft-letters').innerHTML = BF.STYLES.map((x) => `<button class="ftb" data-style="${x.id}" aria-pressed="${s.style === x.id}">${letterSVG(x.id, /[a-z]/.test(ch) && x.id !== 'lowercase' ? ch.toUpperCase() : ch) || letterSVG(x.id, 'A')}<span>${esc(x.name)}</span></button>`).join('');
    const own = app.ownedInks(), inks = Object.entries(app.INK_NAMES).filter(([k]) => own.includes(k) || k === s.ink || k === s.ink2);
    const dots = (which) => inks.map(([k, v]) => `<button class="dot" data-${which}="${k}" style="--c:${v[1]}" aria-pressed="${s[which] === k}" aria-label="${esc(v[0])}" title="${esc(v[0])}"></button>`).join('');
    $('ft-ink').innerHTML = dots('ink'); $('ft-ink2').innerHTML = dots('ink2');
    const comp = s.layout === 'comp';
    $('ft-tricks').innerHTML = `<button class="ftb" data-trick="none" aria-pressed="${!TRICKS.some((t) => t[2](s))}"><i>Aa</i><span>Plain</span></button>` +
      TRICKS.map(([id, name, on, , linesOnly]) => `<button class="ftb" data-trick="${id}" aria-pressed="${!!on(s) && !(comp && linesOnly)}"><i class="tk-${id}">${id === 'accent' ? 'O' : id === 'waves' ? '∿' : id === 'turns' ? '◜◞' : id === 'vowels' ? 'aE' : id === 'cap' ? 'Aa' : id === 'echo' ? 'A<br>A' : id === 'stag' ? '⟋' : 'A'}</i><span>${name}</span></button>`).join('');
    $('ft-layout').innerHTML = [['lines', 'Lines'], ['comp', 'Tilted'], ['poster', 'One letter']].map(([k, n]) => `<button data-layout="${k}" aria-pressed="${s.layout === k}">${n}</button>`).join('') +
      `<button data-scale="${s.scale > 1 ? 1 : 2}" aria-pressed="${s.scale > 1}">Poster size</button>`;
    $('ft-border').innerHTML = `<button data-border="none" aria-pressed="${!!s.noBorder}">No border</button><button data-border="new">${s.noBorder ? 'Add a border' : '↻ Another border'}</button><button data-border="wavy">Wavy border</button>` +
      (s.noBorder ? '' : inks.map(([k, v]) => `<button class="dot" data-bink="${k}" style="--c:${v[1]}" aria-pressed="${s.bink === k}" aria-label="Border in ${esc(v[0])}" title="Border in ${esc(v[0])}"></button>`).join(''));
  }
  $('np-tune').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset, s = mk.st;
    if (d.style) mk.set({ style: d.style });
    else if (d.ink) mk.set({ ink: d.ink });
    else if (d.ink2) mk.set({ ink2: d.ink2 });
    else if (d.bink) mk.set({ bink: d.bink });
    else if (d.layout) mk.set({ layout: d.layout });
    else if (d.scale) mk.set({ scale: +d.scale });
    else if (d.border === 'none') mk.set({ noBorder: true });
    else if (d.border) mk.newBorder(d.border === 'wavy');
    else if (d.trick === 'none') mk.set({ over: 0, lines: 'one', pop: false, cap: false, waves: 0, turns: 0, echo: false, stag: 0, sten: false });
    else if (d.trick) {
      const t = TRICKS.find((x) => x[0] === d.trick), on = !t[2](s);
      const patch = t[3](on, s);
      if (on && s.layout === 'comp') patch.layout = 'lines';
      if (on && t[4] && s.layout === 'poster') patch.layout = 'lines';
      mk.set(patch);
    } else if (b.id === 'ft-all') { closeNP(); hideHome(); mk.open(true); return; }
    else return;
    renderPick();
  });
  $('np-board').onchange = () => {
    let v = $('np-board').value; if (!v) return;
    if (v === '+') { v = (prompt('Name the board, like "Christmas cards"') || '').trim(); if (!v) { renderPick(); return; } }
    const x = mk.current().snap, p = mk.findPrint(x), on = !(p && (p.boards || []).includes(v));
    mk.toBoard(x, v, on);
    app.toast(on ? `Added to ${v}` : `Taken off ${v}`);
    renderPick();
  };
  $('np-remove').onclick = () => {
    const p = mk.findPrint(mk.current().snap); if (!p) return;
    if (!confirm('Remove this print from Your prints?')) return;
    mk.removePrint(p.id); app.toast('Removed'); showHome();
  };
  $('np-heart').onclick = () => {
    const x = mk.current().snap, on = !mk.isHearted(x);
    mk.heart(x, on); app.toast(on ? 'Hearted: it is in Your prints' : 'Heart removed'); renderPick();
  };

  /* ---------- buttons along the bottom and top ---------- */
  $('np-next').onclick = () => {
    if (step === 'words') { if (!$('np-text').value.trim()) { app.toast('Type some words first'); $('np-text').focus(); return; } go('look'); shuffle(true); }
    else if (step === 'look') shuffle(false);
    else { stamping = true; closeNP(); hideHome(); mk.go(); }
  };
  $('np-prev12').onclick = () => { if (prev) { [looks, prev] = [prev, looks]; renderLooks(); } };
  $('np-back').onclick = () => {
    if (step === 'look') go('words');
    else if (step === 'pick') { if (from === 'home') showHome(); else { go('look'); if (!looks.length) shuffle(true); else renderLooks(); } }
  };
  $('np-x').onclick = () => { closeNP(); showHome(); };
  $('np-ideas').addEventListener('click', (e) => { const b = e.target.closest('[data-w]'); if (b) { $('np-text').value = b.dataset.w; $('np-text').focus(); } });
  $('np-text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('np-next').click(); });
  document.querySelectorAll('[data-keep]').forEach((b) => b.onclick = () => {
    const k = b.dataset.keep; keep[k] = !keep[k]; b.setAttribute('aria-pressed', String(keep[k]));
    if (keep[k] && looks.length) {
      // keep it from the look you last opened, or else the first one
      const src = looks.find((l) => mk.key(l.snap) === mk.key(mk.current().snap)) || looks[0];
      mk.load(src.snap);
    }
    app.toast(keep[k] ? `Shuffle keeps these ${k === 'letters' ? 'letters' : k === 'inks' ? 'inks' : 'borders'}` : `Shuffle changes ${k} again`);
  });

  /* Board ▾ */
  function closeTools() { $('tools').hidden = true; $('btn-tools').setAttribute('aria-expanded', 'false'); }
  $('btn-tools').onclick = (e) => {
    e.stopPropagation();
    const open = $('tools').hidden;
    $('tools').hidden = !open; $('btn-tools').setAttribute('aria-expanded', String(open));
    if (open) { const r = $('btn-tools').getBoundingClientRect(); $('tools').style.top = (r.bottom + 6) + 'px'; $('tools').style.right = Math.max(8, innerWidth - r.right) + 'px'; }
  };
  // any board tool leaves the home screen for the board (it runs its own handler as well)
  $('tools').addEventListener('click', (e) => { if (e.target.closest('button')) { closeTools(); closeNP(); hideHome(); } });
  document.addEventListener('click', (e) => { if (!$('tools').hidden && !e.target.closest('#tools')) closeTools(); });
  $('btn-board').onclick = () => app.closeSheets();
  $('btn-home').onclick = showHome;
  $('btn-new').onclick = startWords;
  $('hm-new').onclick = startWords;
  // after stamping a print from here, Done comes back to Your prints
  $('b-close').addEventListener('click', () => { if (stamping) { stamping = false; showHome(); } });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('tools').hidden) closeTools();
    else if (!$('np').hidden) $('np-x').click();
  });

  /* backup and restore, in Menu */
  $('pr-backup').onclick = () => {
    const blob = new Blob([JSON.stringify(mk.backup(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `blockface-prints-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    app.toast(`Backed up ${mk.prints().length} prints`);
  };
  $('pr-restore').onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then((t) => { const n = mk.restoreBackup(JSON.parse(t)); app.toast(`Restored ${n} print${n === 1 ? '' : 's'}`); showHome(); })
      .catch(() => app.toast('That file is not a BlockFace backup'));
    e.target.value = '';
  };

  BF.flow = { showHome, hideHome, startWords, openPick, shuffle, get looks() { return looks; }, get step() { return step; }, keep };
  showHome();
})();
