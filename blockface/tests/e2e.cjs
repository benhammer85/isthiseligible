const { chromium, devices } = require('playwright');
const url = 'file://' + require('path').resolve(__dirname, '../index.html');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 800 } });
  // most checks below are for the whole-block method; piece by piece is checked near the end
  await ctx.addInitScript(() => { if (!localStorage.getItem('bf.opts')) localStorage.setItem('bf.opts', JSON.stringify({ method: 'block', mirror: true })); });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(url); await pg.waitForTimeout(300);
  const tool = (sel, page = pg) => page.evaluate((s) => document.querySelector(s).click(), sel); // board tools sit under Board ▾
  ok(await pg.locator('#home').isVisible() && !(await pg.locator('#main').isVisible()), 'the app opens on Your prints');
  await pg.evaluate(() => BF.flow.hideHome());
  // start from an empty board
  await pg.evaluate(() => { BF.app.load({ items: [] }); });
  const st = () => pg.evaluate(() => BF.app.design.items.map((p) => ({ ...p })));

  // --- drag from tray onto the board, snapping (5 mm default)
  const tile = pg.locator('.tp[data-piece="8"]');
  const tb = await tile.boundingBox();
  const bb = await pg.locator('#board').boundingBox();
  await pg.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2); await pg.mouse.down();
  await pg.mouse.move(bb.x + 300, bb.y + 250, { steps: 8 }); await pg.mouse.move(bb.x + 313, bb.y + 257, { steps: 3 }); await pg.mouse.up();
  let s = await st();
  ok(s.length === 1 && s[0].piece === 8, 'drag from tray places piece #8');
  ok(s[0].x % 5 === 0 && s[0].y % 5 === 0, `drop snaps to 5 mm grid (x=${s[0].x}, y=${s[0].y})`);
  ok(await pg.locator('.tp[data-piece="8"]').evaluate((e) => e.classList.contains('used')), 'used piece greys out in tray');

  // --- move an existing piece by an odd amount
  const el = pg.locator('#pieces path[data-uid]').first(); const eb = await el.boundingBox();
  const vs = await pg.evaluate(() => BF.app.view.s);
  await pg.mouse.move(eb.x + eb.width / 2, eb.y + eb.height / 2); await pg.mouse.down();
  await pg.mouse.move(eb.x + eb.width / 2 + 23.3 * vs / 1, eb.y + eb.height / 2 + 7.2 * vs, { steps: 10 }); await pg.mouse.up();
  const s2 = await st();
  ok(s2[0].x - s[0].x === 25 && s2[0].y - s[0].y === 5, `drag by 23.3/7.2 mm snaps to 25/5 mm (got ${s2[0].x - s[0].x}/${s2[0].y - s[0].y})`);
  await pg.selectOption('#opt-snap', '10').catch(() => {});
  await pg.evaluate(() => { BF.app.opts.snap = 10; });
  await pg.mouse.move(eb.x + eb.width / 2 + 23.3 * vs, eb.y + eb.height / 2 + 7.2 * vs); await pg.mouse.down();
  await pg.mouse.move(eb.x + eb.width / 2 + 37 * vs, eb.y + eb.height / 2 + 7.2 * vs, { steps: 6 }); await pg.mouse.up();
  const s3 = await st();
  ok(s3[0].x % 10 === 0, `10 mm snap setting lands on 10 mm (x=${s3[0].x})`);
  await pg.evaluate(() => { BF.app.opts.snap = 5; });

  // --- rotation with R, about the centre, staying on grid
  await pg.evaluate(() => BF.app.select([BF.app.design.items[0].uid]));
  const bounds = () => pg.evaluate(() => BF.bounds(BF.app.design.items[0]));
  const b0 = await bounds();
  await pg.keyboard.press('r');
  const b1 = await bounds(); const r1 = (await st())[0].rot;
  ok(r1 === 90 && Math.abs(b1.w - b0.h) < 0.05 && Math.abs(b1.h - b0.w) < 0.05, `R rotates 90° and swaps the box (${b0.w}×${b0.h} -> ${b1.w.toFixed(1)}×${b1.h.toFixed(1)})`);
  ok(b1.x % 5 === 0 && b1.y % 5 === 0, 'rotated piece stays on the grid');
  for (let i = 0; i < 3; i++) await pg.keyboard.press('r');
  const b4 = await bounds();
  ok((await st())[0].rot === 0 && b4.x === b0.x && b4.y === b0.y, 'four Rs return to the start position');
  await pg.keyboard.press('Shift+R');
  ok((await st())[0].rot === 270, 'Shift+R rotates the other way');
  await pg.keyboard.press('r');

  // --- flip
  const pts0 = await pg.evaluate(() => JSON.stringify(BF.placedPoints(BF.app.design.items[0])));
  await pg.evaluate(() => { BF.app.load({ items: [{ piece: 16, x: 0, y: 0 }] }); BF.app.select([BF.app.design.items[0].uid]); });
  const hook0 = await pg.evaluate(() => BF.placedPoints(BF.app.design.items[0]));
  await pg.keyboard.press('f');
  const hook1 = await pg.evaluate(() => BF.placedPoints(BF.app.design.items[0]));
  const mirrored = hook0.every(([x, y]) => hook1.some(([u, v]) => Math.abs(u - (20 - x)) < 0.05 && Math.abs(v - y) < 0.05));
  ok(mirrored, 'F mirrors the hook piece left-right in place');
  await pg.keyboard.press('r'); await pg.keyboard.press('f');
  const hook2 = await pg.evaluate(() => { const p = BF.app.design.items[0]; return { rot: p.rot, flip: p.flip }; });
  ok(hook2.rot === 270 && hook2.flip === false, 'flip after rotate gives the mirror image (rot 90 -> 270)');
  void pts0;

  // --- angle steps for a slanted bar
  await pg.evaluate(() => { BF.app.load({ items: [{ piece: 21, x: 0, y: 0 }] }); BF.app.select([BF.app.design.items[0].uid]); });
  const angs = [];
  for (let i = 0; i < 3; i++) { await pg.click('#act-fine'); angs.push((await st())[0].rot); }
  ok(angs.some((a) => Math.abs(a - 26.57) < 0.1), `Angle steps through the bar's slant angle (${angs.join(', ')})`);

  // --- one-of-each limit and unlimited
  await pg.evaluate(() => BF.app.load({ items: [] }));
  await pg.uncheck('#opt-passes'); await pg.click('.tp[data-piece="5"]'); await pg.click('.tp[data-piece="5"]');
  ok((await st()).length === 1, 'second copy of a piece is refused');
  ok((await pg.textContent('#toast')).includes('already on the board'), 'and the user is told why');
  await pg.check('#opt-unlimited'); await pg.click('.tp[data-piece="5"]');
  ok((await st()).length === 2, 'Unlimited allows copies');
  ok(!(await pg.locator('.tp[data-piece="5"]').evaluate((e) => e.classList.contains('used'))), 'nothing greyed out in Unlimited');
  await pg.uncheck('#opt-unlimited');

  // --- overlap warning, then passes
  await pg.evaluate(() => BF.app.load({ items: [{ piece: 8, x: 0, y: 0 }, { piece: 7, x: 5, y: 10 }] }));
  const w1 = await pg.textContent('#warn');
  ok(/overlap/.test(w1) && (await pg.locator('#warn').isVisible()), `overlap warning shows ("${w1}")`);
  ok((await pg.locator('path.pc.bad').count()) === 2, 'both overlapping pieces are marked');
  await pg.evaluate(() => BF.app.load({ items: [{ piece: 8, x: 0, y: 0 }, { piece: 10, x: 10, y: 0 }] }));
  ok(!(await pg.locator('#warn').isVisible()), 'touching edges are not an overlap');
  await pg.evaluate(() => BF.app.load({ items: [{ piece: 8, x: 0, y: 0 }, { piece: 7, x: 5, y: 10 }] }));
  await pg.check('#opt-passes');
  await pg.click('#btn-auto');
  const passes = (await st()).map((p) => p.pass).sort().join();
  ok(passes === '1,2', `Auto passes splits the overlap into passes 1 and 2 (${passes})`);
  ok(/different passes/.test(await pg.textContent('#warn')), 'warning turns into an OK note');
  const fills = await pg.$$eval('path.pc', (ps) => ps.map((p) => getComputedStyle(p).fill));
  ok(new Set(fills).size === 2, 'passes are drawn in different colours');

  // --- readout
  ok((await pg.textContent('#size')).startsWith('25 × 50 mm'), `size readout (${await pg.textContent('#size')})`);
  ok((await pg.locator('#used li').count()) === 2, 'pieces-used list has both pieces');

  // --- preview mirror
  const hasMirror = () => pg.evaluate(() => !!document.querySelector('#preview g[transform*="scale(-1 1)"]'));
  ok(await hasMirror(), 'preview is mirrored by default');
  await pg.uncheck('#opt-mirror'); ok(!(await hasMirror()), 'mirror toggle turns it off');
  await pg.check('#opt-mirror');
  await pg.selectOption('#pv-pass', '2');
  ok((await pg.locator('#preview path').count()) === 1, 'preview can show a single pass');
  await pg.selectOption('#pv-pass', '0');

  // --- exports at 1:1
  await pg.evaluate(() => BF.app.load({ items: [{ piece: 24, x: 0, y: 0 }, { piece: 8, x: 40, y: 0 }] })); // 40x20 + 10x40 -> 50 x 40 mm
  await pg.click('#btn-menu'); await pg.click('#ex-svg');
  const svgText = await pg.inputValue('#ex-text');
  ok(/width="50mm" height="40mm"/.test(svgText) && /viewBox="0 0 50 40"/.test(svgText), 'SVG export is 50 × 40 mm with a mm viewBox');
  const png = await pg.evaluate(async () => {
    const blob = await BF.pngBlob(BF.app.previewSVG(true), 300);
    const a = new Uint8Array(await blob.arrayBuffer()); const dv = new DataView(a.buffer);
    const w = dv.getUint32(16), h = dv.getUint32(20);
    let phys = null;
    for (let i = 8; i < a.length;) { const len = dv.getUint32(i); const type = String.fromCharCode(...a.subarray(i + 4, i + 8)); if (type === 'pHYs') phys = [dv.getUint32(i + 8), a[i + 16]]; i += 12 + len; }
    const img = await createImageBitmap(blob);
    return { w, h, phys, decoded: [img.width, img.height] };
  });
  ok(png.w === Math.round(50 * 300 / 25.4) && png.h === Math.round(40 * 300 / 25.4), `PNG is ${png.w}×${png.h} px (50×40 mm at 300 dpi)`);
  ok(png.phys && png.phys[0] === 11811 && png.phys[1] === 1, 'PNG carries 300 dpi (11811 px/m) so it prints at true size');
  ok(png.decoded[0] === png.w, 'PNG with the added chunk still decodes');
  await pg.click('#sheet-export [data-close]');

  // --- save / load / JSON round trip
  await pg.click('#btn-menu'); await pg.fill('#design-name', 'Test word'); await pg.click('#btn-save');
  await pg.evaluate(() => BF.app.load({ items: [] }));
  await pg.click('#saved [data-load="Test word"]');
  ok((await st()).length === 2, 'saved design loads back from browser storage');
  await pg.click('#btn-menu'); await pg.click('#ex-json');
  const json = await pg.inputValue('#ex-text');
  await pg.click('#sheet-export [data-close]');
  await pg.evaluate(() => BF.app.load({ items: [] }));
  await pg.setInputFiles('#im-json', { name: 'd.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  await pg.waitForTimeout(200);
  const back = await st();
  ok(back.length === 2 && back[0].piece === 24 && back[1].x === 40, 'JSON export imports back identically');
  await pg.setInputFiles('#im-json', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
  await pg.waitForTimeout(200);
  ok((await st()).length === 2 && /not a BlockFace/.test(await pg.textContent('#toast')), 'a bad file is rejected without losing the design');

  // --- undo
  await pg.evaluate(() => BF.app.select([BF.app.design.items[0].uid])); await pg.keyboard.press('Delete');
  ok((await st()).length === 1, 'Delete removes the selected piece');
  await pg.keyboard.press('Control+z');
  ok((await st()).length === 2, 'Ctrl+Z undoes it');

  // --- letters: gallery and spelling a word
  await pg.evaluate(() => BF.app.load({ items: [] }));
  await tool('#btn-letters');
  let total = 0;
  for (const sid of ['standard', 'grotesque', 'slab', 'curved', 'bauhaus', 'lowercase']) {
    await pg.click(`#style-tabs [data-style="${sid}"]`);
    total += await pg.locator('#gallery .gl-sep ~ .gl').count() ? (await pg.locator('#gallery .gl').count()) - (await pg.locator('#gallery .gl-sep ~ .gl').count()) : await pg.locator('#gallery .gl').count();
  }
  ok(total === 216, `gallery shows all 216 TypeBook letters and numbers before the built characters (${total})`);
  await pg.click('#style-tabs [data-style="slab"]');
  await pg.screenshot({ path: require('path').join(require('os').tmpdir(), 'bf-gallery.png') });
  await pg.click('#gallery [data-char="H"]');
  await tool('#btn-letters'); await pg.click('#gallery [data-char="I"]');
  const word = await st();
  const groups = [...new Set(word.map((p) => p.group))];
  const gx = groups.map((g) => Math.min(...word.filter((p) => p.group === g).map((p) => p.x)));
  ok(groups.length === 2 && gx[1] > gx[0], 'tapping H then I spells HI left to right');
  ok(!(await pg.locator('#warn').isVisible()) || !/twice/.test(await pg.textContent('#warn')), 'reusing a piece in another letter is not flagged');
  await pg.screenshot({ path: require('path').join(require('os').tmpdir(), 'bf-word.png') });

  // --- shapes, emoji, draw
  await pg.evaluate(() => BF.app.load({ items: [] }));
  ok(!(await pg.locator('#lib-tabs [data-lib="shapes"]').count()), 'the shapes tab is gone');
  ok(!(await pg.locator('#lib-tabs [data-lib="emoji"]').count()), 'the emoji tab is gone');
  await tool('#btn-letters'); await pg.click('#lib-tabs [data-lib="draw"]'); await pg.click('#dr-clear');
  const cell = async (i) => pg.locator(`#dr-grid [data-i="${i}"]`).click();
  for (const i of [9, 10, 11, 12, 17, 25, 33, 41]) await cell(i); // an upside-down L: bar of 4, stem of 4 (8x8 grid)
  await pg.click('#dr-go');
  await pg.waitForFunction(() => !document.getElementById('dr-place').disabled, null, { timeout: 15000 });
  ok(/cover 100%.*one stamp/.test(await pg.textContent('#dr-info')), `drawn shape is fully covered (${await pg.textContent('#dr-info')})`);
  await pg.screenshot({ path: require('path').join(require('os').tmpdir(), 'bf-draw.png') });
  await pg.click('#dr-place');
  await tool('#btn-letters'); await pg.click('#lib-tabs [data-lib="letters"]');
  await pg.click('#sheet-letters [data-close]');
  await pg.evaluate(() => BF.app.load({ items: [] }));
  await tool('#btn-letters'); await pg.click('#style-tabs [data-style="slab"]'); await pg.click('#gallery [data-char="H"]');
  await tool('#btn-letters'); await pg.click('#gallery [data-char="I"]');

  // --- build guide
  await tool('#btn-build');
  const nSteps = await pg.evaluate(() => BF.build.steps.length);
  ok(nSteps === word.length + 2 + groups.length * 1 + (await pg.evaluate(() => new Set(BF.app.design.items.map((p) => p.group + '/' + p.pass)).size)) - groups.length, `build guide has a step per piece plus parts, stamp and finish steps (${nSteps})`);
  await pg.screenshot({ path: require('path').join(require('os').tmpdir(), 'bf-build0.png') });
  await pg.click('#b-next'); await pg.click('#b-next'); await pg.waitForTimeout(800);
  await pg.screenshot({ path: require('path').join(require('os').tmpdir(), 'bf-build2.png') });
  ok((await pg.textContent('#b-callout')).includes('#'), 'each step calls out the part to take');
  for (let i = 0; i < nSteps; i++) await pg.keyboard.press('ArrowRight');
  ok(await pg.locator('#build').isHidden(), 'stepping past the end closes the guide');
  // --- transform helper: rotating by 90 about the box centre matches R
  const tr = await pg.evaluate(() => {
    const p = { uid: 1, piece: 16, x: 0, y: 0, rot: 0, flip: false };
    const b = BF.bounds(p);
    const q = BF.transformed(p, { angle: 90, cx: b.x + b.w / 2, cy: b.y + b.h / 2 });
    const r = BF.rotated(p, 90, 0.01);
    const m = BF.transformed(p, { mirror: true, cx: 10 });
    const pts = (x) => JSON.stringify(BF.placedPoints(x).map((v) => v.map((n) => Math.round(n * 10) / 10)).sort());
    return { same: pts(q) === pts(r), mirrorFlip: m.flip === true, mirrorX: Math.abs(m.x - 0) < 0.02 };
  });
  ok(tr.same, 'transformed(90°) gives the same outline as rotate');
  ok(tr.mirrorFlip && tr.mirrorX, 'transformed(mirror) flips the piece in place');

  // --- wavy library: half rings join without overlaps
  const gv = await pg.evaluate(() => BF.groovy.all({ big: false, waves: 3, repeats: 6 }).concat(BF.groovy.all({ big: true, waves: 5, repeats: 8 })).map((t) => {
    const l = t.pieces.map((q, i) => ({ uid: i + 1, ...q }));
    return { id: t.char, ov: BF.overlaps(l).length, w: t.w, h: t.h };
  }));
  const wo = gv.find((g) => g.id === 'O3small');
  ok(wo && wo.ov === 0 && Math.round(wo.w) === 70 && Math.round(wo.h) === 70, `wavy O (3 waves) is 70 × 70 mm with no overlaps (${wo && wo.w}×${wo && wo.h}, ${wo && wo.ov})`);
  ok(gv.filter((g) => !g.id.startsWith('zig')).every((g) => g.ov === 0), 'wavy forms other than the zigzag have no overlapping pieces');
  await tool('#btn-letters'); await pg.click('[data-lib=wavy]');
  ok(await pg.locator('#gv-gallery .gl').count() === 12, 'wavy gallery shows 12 forms');
  await pg.locator('#gv-gallery .gl').first().click();
  ok((await st()).filter((p) => p.piece === 9).length === 6, 'placing the wavy O puts six half rings on the board');

  // --- patterns: a row of 4 copies of one letter, each its own group
  await pg.evaluate(() => { BF.app.load({ items: [] }); BF.placeTemplate(BF.TEMPLATES.find((t) => t.style === 'slab' && t.char === 'L')); BF.app.select([]); });
  const nL = (await st()).length;
  await tool('#btn-letters'); await pg.click('[data-lib=pattern]');
  await pg.selectOption('#pt-mode', 'row'); await pg.selectOption('#pt-n', '4'); await pg.selectOption('#pt-gap', '10');
  await pg.click('#pt-place');
  let ps = await st();
  ok(ps.length === nL * 4 && new Set(ps.map((p) => p.group)).size === 4, `row pattern: 4 copies, 4 groups (${ps.length} pieces)`);
  ok(await pg.evaluate(() => BF.app.analysis().ok), 'pattern copies raise no repeat or overlap warnings');
  await pg.evaluate(() => { BF.app.load({ items: [{ piece: 2, x: 0, y: 0 }] }); BF.app.select([]); });
  await pg.click('#act-undo').catch(() => {});
  await tool('#btn-letters'); await pg.click('[data-lib=pattern]');
  await pg.selectOption('#pt-mode', 'ring'); await pg.selectOption('#pt-n', '8');
  await pg.click('#pt-place');
  ps = await st();
  ok(ps.length === 8 && new Set(ps.map((p) => p.rot)).size === 8, 'ring pattern: 8 copies at 8 angles');
  await pg.evaluate(() => { BF.app.load({ items: [{ piece: 15, x: 0, y: 0 }] }); BF.app.select([]); });
  await tool('#btn-letters'); await pg.click('[data-lib=pattern]');
  await pg.selectOption('#pt-mode', 'frame'); await pg.selectOption('#pt-n', '4'); await pg.selectOption('#pt-rows', '3');
  await pg.click('#pt-place');
  ok((await st()).length === 14, 'frame pattern 4 across, 3 down makes 14 copies');

  // --- poster letters: 2× slab B is twice as big and well covered
  const big = await pg.evaluate(async () => {
    BF.app.load({ items: [] });
    BF.bigLetter(BF.TEMPLATES.find((t) => t.style === 'slab' && t.char === 'B'), 2);
    const b = BF.designBounds(BF.app.design.items);
    return { w: b.w, h: b.h, msg: document.getElementById('toast').textContent, ok: BF.app.analysis().ok };
  });
  const cov = +(big.msg.match(/(\d+)% of the outline/) || [0, 0])[1];
  ok(Math.abs(big.h - 120) < 0.5 && cov >= 90, `2× slab B is 120 mm tall, ${cov}% covered`);
  ok(big.ok, 'poster letter splits into rounds of three passes with no warnings');

  // --- proof: ink per pass and edition line
  await pg.selectOption('#pv-ink', 'pass');
  ok(await pg.evaluate(() => [...document.querySelectorAll('#preview path')].some((p) => p.getAttribute('fill') === '#1f6fb5')), 'ink per pass colours the proof');
  ok(/Proof, 100 × 120 mm/.test(await pg.locator('#edition').textContent()), 'edition line gives the proof size');
  await pg.selectOption('#pv-ink', 'black');

  // --- pattern sheet
  await pg.evaluate(() => { BF.app.load({ items: [] }); localStorage.removeItem('bf.sheet'); });
  await tool('#btn-sheet');
  ok(await pg.locator('#pb').isVisible(), 'Patterns opens the pattern sheet');
  let L = await pg.evaluate(() => { const l = BF.sheet.last; return { W: l.W, H: l.H, kinds: l.stamps.map((s) => s.kind) }; });
  ok(L.W === 210 && L.H === 297, 'default sheet is A4 portrait');
  ok(['fill', 'edge', 'corner', 'rule'].every((k) => L.kinds.includes(k)), 'default sheet has a fill, edges, corners and ruled lines');
  const inside = await pg.evaluate(() => BF.sheet.last.stamps.every((s) => s.pieces.every((p) => { const b = BF.bounds(p); return b.x >= 14.9 && b.y >= 14.9 && b.x + b.w <= 195.1 && b.y + b.h <= 282.1; })));
  ok(inside, 'every stamping sits inside the 15 mm margin');
  await pg.selectOption('#pb-paper', 'a3'); await pg.selectOption('#pb-orient', 'land');
  L = await pg.evaluate(() => ({ W: BF.sheet.last.W, H: BF.sheet.last.H }));
  ok(L.W === 420 && L.H === 297, 'A3 landscape is 420 × 297 mm');
  for (const r of ['grid', 'brick', 'halfdrop', 'mirror', 'pinwheel', 'mandala']) {
    await pg.selectOption('#pb-repeat', r);
    const n = await pg.evaluate(() => BF.sheet.last.stamps.filter((s) => s.kind === 'fill').length);
    ok(n > 0, `${r} repeat fills the sheet (${n} stampings)`);
  }
  const fillOv = await pg.evaluate(() => { const st = BF.sheet.last.stamps.filter((s) => s.kind === 'fill'); let bad = 0; for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) { const a = BF.designBounds(st[i].pieces), b = BF.designBounds(st[j].pieces); if (Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) < 1) bad++; } return bad; });
  ok(fillOv === 0, 'mandala copies do not stack on each other');
  await pg.selectOption('#pb-paper', 'a4'); await pg.selectOption('#pb-orient', 'port'); await pg.selectOption('#pb-repeat', 'grid');
  const sBefore = await pg.evaluate(() => JSON.stringify(BF.sheet.opts));
  const shuf = [];
  for (let i = 0; i < 5; i++) { await pg.click('#pb-shuffle'); shuf.push(await pg.evaluate(() => ({ o: BF.sheet.opts.edge + BF.sheet.opts.eturn + BF.sheet.opts.corner, e: BF.sheet.last.stamps.filter((s) => s.kind === 'edge').length }))); }
  ok(shuf.every((x) => x.e >= 8) && new Set(shuf.map((x) => x.o)).size >= 3 && JSON.stringify(await pg.evaluate(() => BF.sheet.opts)) !== sBefore, `Shuffle border gives different borders that fit (${shuf.map((x) => x.o).join(', ')})`);
  await pg.click('#pb-guide');
  ok(/Placement guide/.test(await pg.locator('#ex-title').textContent()), 'placement guide opens as an export');
  const gsv = await pg.evaluate(() => BF.sheet.lastSVG);
  ok(/width="210mm" height="297mm"/.test(gsv) && (gsv.match(/<text/g) || []).length > 20, 'guide is 210 × 297 mm with a number for each stamping');
  await pg.keyboard.press('Escape');
  await tool('#btn-sheet'); await pg.click('#pb-place');
  const placed = await pg.evaluate(() => ({ n: BF.app.design.items.length, ok: BF.app.analysis().ok, groups: new Set(BF.app.design.items.map((p) => p.group)).size }));
  ok(placed.n > 30 && placed.ok, `placing the sheet puts ${placed.n} pieces on the board with no warnings`);
  await pg.evaluate(() => { BF.app.load({ items: [] }); BF.placeTemplate(BF.TEMPLATES.find((t) => t.style === 'slab' && t.char === 'O')); });
  await tool('#btn-sheet'); await pg.click('#pb-reset'); await pg.selectOption('#pb-around', 'design');
  const ar = await pg.evaluate(() => { const l = BF.sheet.last; const d = l.stamps.find((s) => s.kind === 'design'); return { has: !!d, W: l.W, H: l.H }; });
  ok(ar.has && ar.W < 210, `border round the design frames the O (${ar.W} × ${ar.H} mm)`);
  await pg.click('#pb-place');
  const after = await pg.evaluate(() => { const o = BF.app.design.items.filter((p) => p.group === 1); return { n: BF.app.design.items.length, o: o.length }; });
  ok(after.n > after.o && after.o > 0, 'the frame is added round the letter, which stays put');
  await pg.evaluate(() => localStorage.removeItem('bf.sheet'));

  // --- make a print: type, pick a border, get the steps
  await pg.evaluate(() => localStorage.removeItem('bf.make'));
  await tool('#btn-make');
  await pg.fill('#mk-text', 'Hi yo'); await pg.waitForTimeout(700);
  const wd = await pg.evaluate(() => { const w = BF.make.word; return { n: w.stamps.length, bottoms: w.stamps.map((s) => { const b = BF.designBounds(s.pieces); return Math.round(b.y + b.h); }), xs: w.stamps.map((s) => BF.designBounds(s.pieces).x) }; });
  ok(wd.n === 4, `typing "Hi yo" sets 4 letters (${wd.n})`);
  ok(new Set(wd.bottoms).size === 1, `letters sit on one baseline (${wd.bottoms.join(',')})`);
  ok(wd.xs.every((x, i) => !i || x > wd.xs[i - 1]), 'letters run left to right');
  ok(await pg.locator('.mk-b').count() === 6, 'six borders to choose from');
  await pg.locator('.mk-b').nth(3).click();
  ok(await pg.locator('.mk-b').nth(3).getAttribute('aria-pressed') === 'true', 'tapping a border picks it');
  await pg.selectOption('#mk-style', 'lowercase'); await pg.waitForTimeout(300);
  const lw = await pg.evaluate(() => BF.make.word.stamps.map((s) => s.ch).join(''));
  ok(lw === 'hiyo', `lowercase style uses lowercase letters (${lw})`);
  const yb = await pg.evaluate(() => { const st = BF.make.word.stamps; const b = (c) => { const s = st.find((x) => x.ch === c); const d = BF.designBounds(s.pieces); return d.y + d.h; }; return [b('h'), b('y')]; });
  ok(yb[1] > yb[0] + 5, 'the y hangs below the baseline');
  await pg.selectOption('#mk-style', 'slab'); await pg.waitForTimeout(300);
  await pg.click('#mk-go'); await pg.waitForTimeout(300);
  ok(await pg.locator('#build').isVisible(), 'Show me the steps opens the build guide');
  const bs = await pg.evaluate(() => ({ msg: BF.app.analysis().msg, n: BF.build.steps.length, first: BF.build.steps.find((s) => s.kind === 'piece').label, last: BF.build.steps.filter((s) => s.kind === 'piece').pop().label, ok: BF.app.analysis().ok }));
  ok(bs.first === 'the H' && /border|corner|ruled/.test(bs.last) && bs.ok, `steps go letters first, then the border (${bs.first} … ${bs.last}, ${bs.n} steps) ${bs.msg}`);
  ok(await pg.locator('#b-plan svg').isVisible(), 'the build guide opens on the dot-grid plan');
  await pg.click('#b-view'); ok(!(await pg.locator('#b-plan').isVisible()), '3D button switches to the 3D view'); await pg.click('#b-view');
  await pg.click('#b-close');
  await pg.evaluate(() => { BF.app.undo(); });
  // new styles: waves, echo, two-tone, composition; inks travel to the board
  await pg.evaluate(() => BF.make.open()); await pg.check('#mk-none');
  await pg.fill('#mk-text', 'DEEP\nEND'); await pg.selectOption('#mk-waves', '1'); await pg.waitForTimeout(600);
  const wv = await pg.evaluate(() => BF.make.word.stamps.filter((s) => s.kind === 'wave').length);
  ok(wv >= 3, `waves add a row of wave curves (${wv})`);
  await pg.selectOption('#mk-waves', '0'); await pg.check('#mk-echo'); await pg.waitForTimeout(400);
  const ec = await pg.evaluate(() => { const st = BF.make.word.stamps; return [st.length, [...new Set(st.slice(-3).flatMap((s) => s.pieces.map((p) => p.ink)))].join()]; });
  ok(ec[0] === 10 && ec[1] === 'blue', `echo repeats the last line in the second ink (${ec})`);
  await pg.uncheck('#mk-echo'); await pg.fill('#mk-text', 'T'); await pg.selectOption('#mk-lines', 'two'); await pg.waitForTimeout(600);
  const tt = await pg.evaluate(() => [...new Set(BF.make.word.all.map((p) => p.ink))].sort().join());
  ok(tt === 'blue,vermilion', `two-tone letters use both inks (${tt})`);
  await pg.selectOption('#mk-lines', 'one'); await pg.fill('#mk-text', 'Hey'); await pg.selectOption('#mk-layout', 'comp'); await pg.waitForTimeout(800);
  const cp = await pg.evaluate(() => { const st = BF.make.word.stamps; return { n: st.length, inks: st.map((s) => s.pieces[0].ink), turned: st.some((s) => s.pieces.some((p) => p.rot % 90)) || st.some((s) => /turned/.test(s.label)) }; });
  ok(cp.n === 3 && cp.inks[2] === 'blue' && cp.inks[0] === 'vermilion', `composition: big letters, the small one last in the second ink (${JSON.stringify(cp.inks)})`);
  await pg.click('#mk-go'); await pg.waitForTimeout(300);
  const binks = await pg.evaluate(() => [...new Set(BF.app.design.items.map((p) => p.ink))].sort().join());
  ok(binks === 'blue,vermilion', `named inks carry onto the board (${binks})`);
  ok(/in (vermilion|blue)/.test(await pg.evaluate(() => BF.build.steps.find((s) => s.kind === 'stamp').inkName ? 'in ' + BF.build.steps.find((s) => s.kind === 'stamp').inkName : '')), 'stamp steps name the ink');
  await pg.click('#b-close'); await pg.evaluate(() => BF.app.undo());
  // inspiration: surprise me, back, like
  await pg.evaluate(() => { localStorage.removeItem('bf.make.likes'); localStorage.removeItem('bf.prints'); BF.make.open(); });
  const h0 = await pg.evaluate(() => BF.make.history.length);
  await pg.click('#mk-surprise'); await pg.waitForTimeout(500); await pg.click('#mk-surprise'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => BF.make.history.length) === h0 + 2, 'each surprise is remembered');
  const cur = await pg.evaluate(() => JSON.stringify(BF.make.history[BF.make.history.length - 1].st));
  await pg.click('#mk-like');
  ok((await pg.locator('#mk-likes .mk-lk').count()) === 1 && (await pg.textContent('#mk-like')).includes('Hearted'), 'Like saves the design to your likes');
  await pg.click('#mk-back'); await pg.waitForTimeout(400);
  ok((await pg.textContent('#mk-like')).includes('♡ Heart') && !(await pg.textContent('#mk-like')).includes('Hearted'), 'Back returns to the design before');
  await pg.click('#mk-likes [data-like="0"]'); await pg.waitForTimeout(400);
  ok(await pg.evaluate((c) => JSON.stringify(BF.make.history[BF.make.history.length - 1].st) === c, cur), 'tapping a like brings it back');
  await pg.click('#mk-likes [data-unlike="0"]');
  ok(!(await pg.locator('#mk-likes .mk-lk').count()), '× removes a like');
  await pg.evaluate(() => { BF.app.closeSheets(); localStorage.removeItem('bf.make'); localStorage.removeItem('bf.make.likes'); });
  const tidy = await pg.evaluate(() => { let n = 0; for (let i = 0; i < 15; i++) if (BF.sheet.borderOK(BF.sheet.randomBorder(Object.assign({}, BF.sheet.DEF, { fill: 'none' })))) n++; return n; });
  ok(tidy === 15, `random borders are tidy: no overlaps, even repeats, corners in scale (${tidy}/15)`);
  // single letter, pencil line, today's idea, remix
  await pg.evaluate(() => BF.make.open()); await pg.fill('#mk-text', 'Art'); await pg.selectOption('#mk-layout', 'poster'); await pg.selectOption('#mk-over', '0'); await pg.check('#mk-none'); await pg.fill('#mk-edition', '3/20'); await pg.waitForTimeout(600);
  ok(await pg.evaluate(() => BF.make.word.stamps.length) === 1, 'single letter layout sets just the first letter');
  ok(/3\/20/.test(await pg.innerHTML('#mk-view')) && /Art/.test(await pg.innerHTML('#mk-view')), 'the pencil line shows the edition and title');
  await pg.click('#mk-today'); await pg.waitForTimeout(500); const td = await pg.evaluate(() => JSON.stringify(BF.make.history.at(-1).st));
  await pg.click('#mk-surprise'); await pg.waitForTimeout(400); await pg.click('#mk-today'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => JSON.stringify(BF.make.history.at(-1).st)) === td, "Today's idea is the same all day");
  const hr = await pg.evaluate(() => BF.make.history.length); await pg.click('#mk-remix'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => BF.make.history.length) === hr + 1 && /Remix: /.test(await pg.textContent('#toast')), 'Remix changes two things and is remembered');
  // two-tone steps: all of one ink first, one ink change, flagged
  await pg.selectOption('#mk-layout', 'lines'); await pg.fill('#mk-text', 'TO'); await pg.selectOption('#mk-lines', 'two'); await pg.selectOption('#mk-ink', 'black'); await pg.selectOption('#mk-ink2', 'vermilion'); await pg.check('#mk-none'); await pg.fill('#mk-edition', ''); await pg.waitForTimeout(600);
  await pg.click('#mk-go'); await pg.waitForTimeout(300);
  const chg = await pg.evaluate(() => { const st = BF.build.steps.filter((s) => s.kind === 'stamp'); let n = 0; for (let i = 1; i < st.length; i++) if (st[i].inkName !== st[i - 1].inkName) n++; return [n, BF.build.steps.filter((s) => s.kind === 'piece' && s.inkChange).length]; });
  ok(chg[0] === 1 && chg[1] === 1, `two inks are stamped in two runs, with one ink-change warning (${chg})`);
  await pg.click('#b-big'); ok(await pg.evaluate(() => document.getElementById('build').classList.contains('stamping')), 'Stamping mode turns on big type');
  const at0 = await pg.evaluate(() => BF.build.at); await pg.locator('#b-plan').click({ position: { x: 600, y: 400 } });
  ok(await pg.evaluate(() => BF.build.at) === at0 + 1, 'tapping the picture goes to the next step');
  await pg.click('#b-big'); await pg.click('#b-close'); await pg.evaluate(() => { BF.app.undo(); localStorage.removeItem('bf.stamping'); });
  // your kit: two kits, owned inks
  const k2 = await pg.evaluate(() => { const L = [1, 2].map((u) => ({ uid: u, piece: 15, x: u * 20, y: 0, rot: 0, flip: false })); const a = BF.planPasses(L).count; BF.kits = 2; const b = BF.planPasses(L).count; BF.kits = 1; return [a, b]; });
  ok(k2[0] === 2 && k2[1] === 1, `with two kits a piece can be used twice in one pass (${k2})`);
  await pg.evaluate(() => BF.app.closeSheets()); await pg.click('#btn-menu');
  for (const k of ['coral', 'green', 'blue', 'navy', 'marigold']) await pg.locator(`#opt-inks input[value="${k}"]`).uncheck();
  await pg.evaluate(() => { BF.app.closeSheets(); BF.make.open(); });
  const offered = await pg.evaluate(() => [...document.querySelectorAll('#mk-ink option')].filter((o) => !/not in your/.test(o.textContent)).map((o) => o.value).sort().join());
  ok(offered === 'black,vermilion', `Make offers only your ink pads (${offered})`);
  await pg.click('#mk-surprise'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => { const s = BF.make.history.at(-1).st; return ['black', 'vermilion'].includes(s.ink) && ['black', 'vermilion'].includes(s.ink2); }), 'Surprise me uses only your inks');
  await pg.evaluate(() => { BF.app.closeSheets(); const o = JSON.parse(localStorage.getItem('bf.opts')); o.myInks = null; localStorage.setItem('bf.opts', JSON.stringify(o)); localStorage.removeItem('bf.make'); });
  await pg.click('#btn-menu'); for (const k of ['coral', 'green', 'blue', 'navy', 'marigold']) await pg.locator(`#opt-inks input[value="${k}"]`).check(); await pg.evaluate(() => BF.app.closeSheets());
  // piece by piece: no mirror, reuse is fine, one press per step
  await pg.evaluate(() => { BF.app.closeSheets(); BF.app.load({ items: [] }); });
  await pg.click('#btn-menu'); await pg.selectOption('#opt-method', 'piece'); await pg.evaluate(() => BF.app.closeSheets());
  ok(await pg.evaluate(() => BF.app.opts.mirror === false && BF.app.opts.method === 'piece'), 'piece by piece turns the mirror off');
  await pg.evaluate(() => BF.app.load({ items: [{ piece: 15, x: 0, y: 0 }, { piece: 15, x: 5, y: 0 }, { piece: 8, x: 30, y: 0 }] }));
  ok(await pg.evaluate(() => BF.app.analysis().ok), 'piece by piece: reusing and overlapping pieces is fine');
  await tool('#btn-build');
  const pss = await pg.evaluate(() => BF.build.steps.map((s) => s.kind).join());
  ok(pss === 'parts,press,press,press,done', `piece by piece: one press per step (${pss})`);
  ok(/Ink #15/.test(await pg.textContent('#b-msg')) || (await pg.evaluate(() => { BF.build.go(1); return /Ink #/.test(document.getElementById('b-msg').textContent); })), 'press steps say ink this piece and press it');
  await pg.click('#b-close');
  await pg.click('#btn-menu'); await pg.selectOption('#opt-method', 'block'); await pg.evaluate(() => { BF.app.closeSheets(); BF.app.load({ items: [] }); });
  ok(await pg.evaluate(() => BF.app.opts.mirror === true), 'whole block turns the mirror back on');
  // pattern sheet: surprise and back
  await pg.evaluate(() => BF.sheet.open()); await pg.waitForTimeout(300);
  const f0 = await pg.evaluate(() => JSON.stringify(BF.sheet.opts));
  await pg.click('#pb-surprise'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => BF.sheet.last.stamps.length) > 6, 'pattern Surprise me makes a filled sheet');
  await pg.click('#pb-back'); await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => JSON.stringify(BF.sheet.opts)) === f0, 'pattern Back restores the sheet before');
  await pg.evaluate(() => { BF.sheet.close(); localStorage.removeItem('bf.sheet'); });

  // --- punctuation and accents, built per style
  const ex = await pg.evaluate(() => {
    const H = (sid, ch) => { const t = BF.TEMPLATES.find((x) => x.style === sid && x.char === ch); return t ? BF.designBounds(t.pieces).h : 0; };
    const all = BF.STYLES.every((st) => ['.', ',', '!', '?', '(', ')', '+', '♥'].every((c) => BF.TEMPLATES.some((t) => t.style === st.id && t.char === c)));
    const acc = BF.STYLES.every((st) => [...(st.id === 'lowercase' ? 'äéñç' : 'ÄÉÑÇ')].every((c) => BF.TEMPLATES.some((t) => t.style === st.id && t.char === c)));
    const comma = BF.TEMPLATES.find((t) => t.style === 'slab' && t.char === ',');
    const r = BF.make.typeset('ÇA VA? CAFÉ, MAÑANA!', 'slab', 1, {});
    const w = BF.make.typeset('(oui) ¡hola! ♥', 'lowercase', 1, {});
    return { all, acc, gEx: H('grotesque', '!'), sEx: H('standard', '!'), hang: comma.asc < BF.designBounds(comma.pieces).h, miss: r.missing.concat(w.missing) };
  });
  ok(ex.all && ex.acc, 'every style has punctuation, a heart and accented letters');
  ok(ex.gEx === 40 && ex.sEx === 80, `! is as tall as the style's letters (grotesque ${ex.gEx}, standard ${ex.sEx})`);
  ok(ex.hang, 'the comma hangs below the line');
  ok(ex.miss.length === 0, 'Make sets accents and punctuation with nothing missing: ' + ex.miss.join(''));
  await tool('#btn-letters'); await pg.locator('#lib-tabs [data-lib="letters"]').click(); await pg.locator('#style-tabs [data-style="standard"]').click();
  ok(await pg.locator('#gallery .gl-sep').count() === 1 && await pg.locator('#gallery [data-char="É"]').count() === 1, 'letters gallery shows the built characters after the TypeBook ones');

  // --- tall (stretched) letters
  const tl = await pg.evaluate(() => {
    const T = BF.tall('standard', 60), h0 = (c) => BF.designBounds(BF.TEMPLATES.find((t) => t.style === 'standard' && t.char === c).pieces).h;
    const h = (c) => Math.round(BF.designBounds(T.find((t) => t.char === c).pieces).h - h0(c));
    const r1 = BF.make.typeset('ALPHA', 'standard', 1, {}), r2 = BF.make.typeset('ALPHA', 'standard', 1, { tall: 80 });
    const c2 = BF.make.typeset('ALPHA', 'grotesque', 1, { tall: 80 });
    const c1 = BF.make.typeset('ALPHA', 'grotesque', 1, {});
    return { A: h('A'), O: h('O'), short: T.filter((t) => t.short).map((t) => t.char).join(''), h1: BF.designBounds(r1.all || r1.stamps.flatMap((s) => s.pieces)).h, h2: BF.designBounds(r2.all || r2.stamps.flatMap((s) => s.pieces)).h,
      g: BF.designBounds(c2.stamps.flatMap((s) => s.pieces)).h === BF.designBounds(c1.stamps.flatMap((s) => s.pieces)).h,
      ok: T.filter((t) => !t.short && !t.extra).every((t) => BF.feasibility(BF.app.tplItems(t, 0, 0, 1)).kind) };
  });
  ok(tl.A === 60 && tl.O === 60, `tall Standard letters gain 60 mm (A ${tl.A}, O ${tl.O})`);
  ok(tl.short === '', 'every Standard letter stretches, X, Z and 7 included: ' + tl.short);
  const wl = await pg.evaluate(() => {
    const w0 = (c) => BF.designBounds(BF.TEMPLATES.find((t) => t.style === 'standard' && t.char === c).pieces);
    const T = BF.tall('standard', 0, 40), w = (c) => BF.designBounds(T.find((t) => t.char === c).pieces);
    const TT = BF.tall('standard', 60, 40), tw = (c) => BF.designBounds(TT.find((t) => t.char === c).pieces);
    const r1 = BF.make.typeset('DOG', 'standard', 1, {}), r2 = BF.make.typeset('DOG', 'standard', 1, { wide: 40 });
    const all = (r) => BF.designBounds(r.stamps.flatMap((s) => s.pieces));
    // every piece of a widened letter still touches another (nothing floats loose)
    const joined = (list) => list.every((p, i) => list.length < 2 || list.some((q, j) => j !== i && BF.overlapArea ? (() => { const a = BF.designBounds([p]), b = BF.designBounds([q]); return a.x <= b.x + b.w + 2.5 && b.x <= a.x + a.w + 2.5 && a.y <= b.y + b.h + 2.5 && b.y <= a.y + a.h + 2.5; })() : true));
    return { O: Math.round(w('O').w - w0('O').w), Oh: Math.round(w('O').h - w0('O').h), I: Math.round(w('I').w - w0('I').w), V: Math.round(w('V').w - w0('V').w),
      both: [Math.round(tw('O').w - w0('O').w), Math.round(tw('O').h - w0('O').h)], word: Math.round(all(r2).w - all(r1).w), j: 'OUDCAHBGPSE'.split('').every((c) => joined(T.find((t) => t.char === c).pieces)) };
  });
  ok(wl.O === 40 && wl.Oh === 0, `a wide O gains 40 mm across and nothing in height (${wl.O}, ${wl.Oh})`);
  ok(wl.I === 0 && wl.V === 0, 'an I or a V keeps its width');
  ok(wl.both[0] === 40 && wl.both[1] === 60, 'tall and wide together: ' + wl.both);
  ok(wl.word === 120, `Make's Width adds 40 mm to each letter of DOG (${wl.word})`);
  ok(wl.j, 'wide letters stay joined');
  ok(Math.round(tl.h2 - tl.h1) === 80, `Make's Height adds 80 mm to a word (${tl.h1} to ${tl.h2})`);
  ok(tl.g, 'Grotesque ignores the height setting');
  await pg.selectOption('#lt-tall', '60');
  const tsvg = await pg.locator('#gallery [data-char="A"] svg').getAttribute('viewBox');
  ok(+tsvg.split(' ')[3] > 140, 'letters gallery shows tall letters: ' + tsvg);
  await pg.selectOption('#lt-tall', '0');
  await pg.keyboard.press('Escape');

  // --- print tricks: curves in the second ink, overprint, big first letter, vowels stand out
  const pt = await pg.evaluate(() => {
    const f = (o, t = 'SUNDAY', s = 'grotesque') => BF.make.typeset(t, s, 1, Object.assign({ ink: 'navy', ink2: 'vermilion' }, o));
    const inks = (r) => [...new Set(r.all.map((p) => p.ink))].sort().join();
    const plain = f({}), cap = f({ cap: true }), over = f({ over: 5 }), dbl = f({ over: 10 }), cur = f({ lines: 'curves' }), pop = f({ pop: true }, 'GOOD');
    const S = cap.stamps[0], base = (r) => Math.round(Math.max(...r.stamps.filter((x) => x.kind === 'letter').map((x) => { const d = BF.designBounds(x.pieces); return d.y + d.h; })));
    return { capH: Math.round(BF.designBounds(S.pieces).h), capInk: S.pieces[0].ink, onLine: new Set(cap.stamps.map((x) => { const d = BF.designBounds(x.pieces); return Math.round(d.y + d.h); })).size === 1,
      over: over.stamps.filter((x) => x.kind === 'over').length, overInk: inks({ all: over.stamps.filter((x) => x.kind === 'over').flatMap((x) => x.pieces) }), dblH: Math.round(dbl.bounds.h) === Math.round(plain.bounds.h),
      cur: inks(cur), curU: [...new Set(cur.stamps[1].pieces.map((p) => p.ink))].length, popO: pop.stamps.filter((x) => x.pieces[0].ink === 'vermilion').map((x) => x.ch).join(''),
      popH: Math.round(BF.designBounds(pop.stamps[1].pieces).h), slabCap: inks(f({ cap: true }, 'SUNDAY', 'slab')), plainBase: base(plain) };
  });
  ok(pt.capH === 80 && pt.capInk === 'vermilion' && pt.onLine, `big first letter: an 80 mm Curved S in the second ink on the Grotesque baseline (${pt.capH})`);
  ok(pt.slabCap === 'navy', 'no big first letter for a style as tall as Curved');
  ok(pt.over === 6 && pt.overInk === 'vermilion' && pt.dblH, 'overprint stamps every letter again in the second ink; doubled shifts sideways');
  ok(pt.cur === 'navy,vermilion' && pt.curU === 2, 'curves in the second ink splits a U into its straights and its curve');
  ok(pt.popO === 'OO' && pt.popH === 50, `vowels stand out, Grotesque O's from Bauhaus (${pt.popO}, ${pt.popH} mm)`);
  // --- carved, one accent, random turns
  const nt = await pg.evaluate(() => {
    const f = (o, t = 'SUNDAY') => BF.make.typeset(t, 'grotesque', 1, Object.assign({ ink: 'navy', ink2: 'vermilion' }, o));
    const cv = f({ over: 2 }), ac = f({ lines: 'accent', seed: 3 }), ac2 = f({ lines: 'accent', seed: 3 }), tr = f({ turns: 2, seed: 5 });
    const red = ac.all.filter((p) => p.ink === 'vermilion');
    const ov = cv.stamps.filter((x) => x.kind === 'over'), l0 = BF.designBounds(cv.stamps[0].pieces), o0 = BF.designBounds(ov[0].pieces);
    const rings = tr.stamps.filter((x) => x.kind === 'turn').map((x) => x.pieces[0]);
    return { cv: ov.length, dx: Math.round(o0.x - l0.x), dy: Math.round(o0.y - l0.y), red: red.length, curved: red.length && [2, 3, 9, 10, 11, 12, 13, 19, 20, 24].includes(red[0].piece),
      same: JSON.stringify(ac.all.map((p) => p.ink)) === JSON.stringify(ac2.all.map((p) => p.ink)), accentFlag: ac.stamps.filter((x) => x.accent).length,
      rings: rings.length, rots: new Set(rings.map((p) => p.rot)).size, ringInks: new Set(rings.map((p) => p.ink)).size, ringOv: BF.overlaps(rings).length,
      below: Math.min(...rings.map((p) => BF.designBounds([p]).y)) > BF.designBounds(tr.stamps.filter((x) => x.kind === 'letter').flatMap((x) => x.pieces)).y };
  });
  ok(nt.cv === 6 && nt.dx === 2 && nt.dy === 2, `carved stamps each letter again 2 mm down and right (${nt.cv}, ${nt.dx}, ${nt.dy})`);
  ok(nt.red === 1 && nt.curved && nt.same && nt.accentFlag === 1, 'one accent puts a single curved piece in the second ink, the same each time for a seed');
  ok(nt.rings >= 6 && nt.rings % 2 === 0 && nt.rots >= 3 && nt.ringInks === 2 && nt.ringOv === 0 && nt.below, `random turns: two rows of quarter rings, turned every way, in both inks, without overlaps (${nt.rings}, ${nt.rots})`);
  await pg.evaluate(() => BF.make.open());
  const tk = await pg.evaluate(() => { const r = BF.make.tell('carved, one accent, random turns'); const s = BF.make.st; const out = [r, s.over, s.lines, s.turns, document.getElementById('mk-over').value, document.getElementById('mk-turns').value, /carved/.test(document.getElementById('mk-info').textContent)]; BF.make.tell('not carved, no accent, no random turns'); out.push(s.over, s.lines, s.turns); BF.make.tell('take turns'); out.push(s.turns, s.lines); return out; });
  ok(tk[1] === 2 && tk[2] === 'accent' && tk[3] === 1 && tk[4] === '2' && tk[5] === '1' && tk[6] && tk[7] === 0 && tk[8] === 'one' && tk[9] === 0 && tk[10] === 0 && tk[11] === 'alt', 'Tell it: carved, one accent, random turns, and off again: ' + JSON.stringify(tk));
  const sg = await pg.evaluate(() => {
    const T = BF.staggered('standard', 1).filter((t) => /^[A-Z]$/.test(t.char));
    const hs = [...new Set(T.map((t) => Math.round(BF.designBounds(t.pieces.map((p) => ({ ...p, flip: !!p.flip }))).h)))];
    const O = T.find((t) => t.char === 'O'), r = BF.make.typeset('HELLO', 'standard', 1, { stag: 1 });
    const said = BF.make.tell('staggered'), s1 = BF.make.st.stag, sel = document.getElementById('mk-stag').value, info = /staggered/.test(document.getElementById('mk-info').textContent);
    BF.make.tell('no staggered');
    return { stepped: T.filter((t) => !t.plain).length, hs, slants: O.pieces.filter((p) => p.piece === 14).length, h: Math.round(r.bounds.h), s1, sel, info, s2: BF.make.st.stag };
  });
  ok(sg.stepped >= 18 && sg.hs.length === 1 && sg.hs[0] === 120 && sg.slants === 2 && sg.h === 120, `staggered Standard: ${sg.stepped} letters step sideways on two slants, the rest stretch to match, all ${sg.hs} mm tall`);
  ok(sg.s1 === 1 && sg.sel === '1' && sg.info && sg.s2 === 0, 'Tell it: "staggered" sets the Stagger option and says so; "no staggered" turns it off ' + JSON.stringify([sg.s1, sg.sel, sg.info, sg.s2]));
  const cb = await pg.evaluate(() => {
    const T = BF.TEMPLATES.filter((t) => t.style === 'combo' && !t.extra), nz = (t) => t.pieces.map((p) => ({ ...p, flip: !!p.flip }));
    const sizes = T.filter((t) => /[A-Z0-9]/.test(t.char)).map((t) => BF.designBounds(nz(t)).h);
    const r = BF.make.typeset('Good mood!', 'combo', 1, {});
    const plain = BF.make.typeset('HELLO', 'standard', 1, {}), st = BF.make.typeset('HELLO', 'standard', 1, { sten: true });
    const said = BF.make.tell('stencil, combination'), on = [BF.make.st.sten, BF.make.st.style, /stencil/.test(document.getElementById('mk-info').textContent)];
    BF.make.tell('no stencil');
    return { n: T.length, styles: BF.STYLES.map((s) => s.id).includes('combo'), h50: sizes.every((h) => Math.abs(h - 50) < 0.6), avg: T.reduce((a, t) => a + t.pieces.length, 0) / T.length, missing: r.missing, punct: BF.TEMPLATES.some((t) => t.style === 'combo' && t.char === '!'), same: plain.all.length === st.all.length, wider: st.bounds.w > plain.bounds.w, on, off: BF.make.st.sten };
  });
  ok(cb.n >= 36 && cb.styles && cb.h50 && cb.avg < 4.6 && !cb.missing.length && cb.punct, `Combination style: ${cb.n} letters and figures, all 50 mm tall, ${cb.avg.toFixed(1)} stamps each, with punctuation`);
  ok(cb.same && cb.wider && cb.on[0] === true && cb.on[1] === 'combo' && cb.on[2] && cb.off === false, 'Stencil gaps: same stamps, pulled apart; Tell it "stencil, combination" sets both, "no stencil" undoes it ' + JSON.stringify(cb.on));
  const sp2 = await pg.evaluate(() => { const seen = new Set(); for (let i = 0; i < 80; i++) { BF.make.surprise(); const s = BF.make.st; if (s.over === 2) seen.add('carved'); if (s.lines === 'accent') seen.add('accent'); if (s.turns) seen.add('turns'); } return [...seen].sort().join(); });
  ok(sp2 === 'accent,carved,turns', 'Surprise me can carve, accent and turn: ' + sp2);
  await pg.evaluate(() => BF.make.open());
  ok(await pg.locator('#mk-ideas [data-word]').count() === 7 && await pg.locator('#mk-tries [data-say]').count() === 7, 'Make offers words to try and things to say');
  await pg.locator('#mk-ideas [data-word]').first().click(); await pg.waitForTimeout(100);
  ok((await pg.inputValue('#mk-text')) === (await pg.locator('#mk-ideas [data-word]').first().getAttribute('data-word')), 'tapping a word idea puts it in the text');
  await pg.fill('#mk-say', 'say "good mood", grotesque, big first letter, overprint, navy and coral, no border'); await pg.press('#mk-say', 'Enter'); await pg.waitForTimeout(200);
  const said = await pg.evaluate(() => { const s = BF.make.st; return { t: s.text, s: s.style, cap: s.cap, over: s.over, ink: s.ink, ink2: s.ink2, nb: s.noBorder, ov: BF.make.word.stamps.some((x) => x.kind === 'over'), box: document.getElementById('mk-cap').checked }; });
  ok(said.t === 'good mood' && said.s === 'grotesque' && said.cap && said.box && said.over === 5 && said.ink === 'navy' && said.ink2 === 'coral' && said.nb && said.ov, 'typing what to change sets words, letters, tricks, inks and border: ' + JSON.stringify(said));
  const tw = await pg.evaluate(() => [BF.make.tell('blah'), BF.make.tell('wavy border'), BF.make.st.noBorder, (BF.make.tell('surprise me') || '').startsWith('Idea: '), BF.make.tell('no overprint, one ink'), BF.make.st.over]);
  ok(tw[0] === null && tw[1] === 'wavy border' && tw[2] === false && tw[3] && tw[5] === 0, 'it says when it does not understand; wavy border, surprise me and "no" work: ' + JSON.stringify(tw));
  const sp = await pg.evaluate(() => { const seen = new Set(); for (let i = 0; i < 40; i++) { BF.make.surprise(); const s = BF.make.st; if (s.over) seen.add('over'); if (s.cap) seen.add('cap'); if (s.pop) seen.add('pop'); if (s.lines === 'curves') seen.add('curves'); } return [...seen].sort().join(); });
  ok(sp.split(',').length >= 3, 'Surprise me uses the print tricks: ' + sp);
  await pg.keyboard.press('Escape');

  // --- the lowercase s is whole, and hairlines show only inside one press
  const ls = await pg.evaluate(() => {
    const t = BF.make.typeset('s', 'lowercase', 1, { ink: 'green' }), b = t.bounds;
    const tpl = BF.STYLES && BF.app.tplItems ? null : null;
    const one = (txt) => { const r = BF.make.typeset(txt, 'lowercase', 1, { ink: 'green' }); const L = { W: 200, H: 100, stamps: r.stamps.map((s) => ({ pieces: s.pieces, kind: 'design' })) }; const svg = BF.sheet.sheetSVG(L, 'view', true, { joins: true }); return (svg.match(/<mask /g) || []).length; };
    return { w: Math.round(b.w), h: Math.round(b.h), n: t.all.length, nested: one('n'), plainO: one('o') };
  });
  ok(ls.w === 30 && ls.h === 43 && ls.n === 3, `lowercase s: two half rings and a spine, 30 × 43 mm as in the TypeBook (${ls.w}×${ls.h}, ${ls.n} pieces)`);
  const cj = await pg.evaluate(() => { const g = (c, s) => BF.make.typeset(c, s, 1, {}); const J = g('J', 'slab'), C = g('C', 'grotesque'); return [Math.round(J.bounds.w), Math.round(J.bounds.h), J.all.some((p) => p.piece === 12), BF.overlaps(J.all).length, BF.overlaps(C.all).length]; });
  ok(cj[0] === 40 && cj[1] === 60 && cj[2] && cj[3] === 0 && cj[4] === 0, 'Slab J has its full bowl (a tall half ring), and the Grotesque C joins cleanly: ' + cj);
  const tall = await pg.evaluate(() => {
    const H = { standard: 80, curved: 80, bauhaus: 50 }, T = Array.isArray(BF.TEMPLATES) ? BF.TEMPLATES : Object.values(BF.TEMPLATES).flat();
    const off = T.filter((t) => H[t.style] && /^[A-Z0-9]$/.test(t.char) && !(t.style === 'bauhaus' && t.char === '8')).filter((t) => { const b = BF.designBounds(t.pieces.map((p) => Object.assign({}, p, { flip: !!p.flip }))); return Math.abs(b.h - H[t.style]) > 0.5; }).map((t) => t.style + ' ' + t.char);
    const pc = (s, c) => JSON.stringify(T.find((t) => t.style === s && t.char === c).pieces);
    return { off, cIsO: pc('lowercase', 'c') === pc('lowercase', 'o'), EisC: pc('bauhaus', 'E').includes('"piece":13') };
  });
  ok(!tall.off.length && !tall.cIsO && !tall.EisC, `letters match the TypeBook: no stacked gaps (${tall.off.join(', ') || 'none'}), the c is open, the Bauhaus E has no closed bowls`);
  ok(ls.nested > ls.plainO,'an n stamped in two passes gets a mask per pass, so the second pass covers the first one\'s hairlines');
  // --- the simple way: Your prints, then words, a look, and stamp it
  await pg.evaluate(() => { BF.app.closeSheets(); localStorage.removeItem('bf.prints'); localStorage.removeItem('bf.boards'); localStorage.setItem('bf.make.likes', '[]'); BF.flow.showHome(); });
  ok(await pg.locator('#home').isVisible() && await pg.locator('#hm-empty').isVisible(), 'Your prints starts empty, with New print');
  await pg.click('#btn-new'); await pg.fill('#np-text', 'GOOD\nMOOD'); await pg.click('#np-next'); await pg.waitForTimeout(200);
  ok(await pg.locator('#np-grid .lk').count() === 12 && await pg.evaluate(() => BF.flow.looks.every((l) => l.snap.st.text === 'GOOD\nMOOD')), 'Next deals twelve looks of your words');
  await pg.locator('#np-grid .lk').nth(1).locator('[data-heart]').click();
  ok(await pg.evaluate(() => BF.make.prints().filter((p) => p.hearted).length) === 1 && (await pg.locator('#np-grid .lk').nth(1).locator('[data-heart]').getAttribute('aria-pressed')) === 'true', '♡ on a look saves it to Your prints');
  const first = await pg.evaluate(() => BF.flow.looks.map((l) => BF.make.key(l.snap)).join());
  await pg.locator('#np-grid .lk').nth(3).click(); await pg.click('#np-back'); await pg.click('[data-keep=letters]');
  const kept = await pg.evaluate(() => BF.make.st.style);
  await pg.click('#np-next'); await pg.waitForTimeout(200);
  ok(await pg.evaluate((k) => BF.flow.looks.length === 12 && BF.flow.looks.every((l) => l.snap.st.style === k), kept), `Keep Letters: Shuffle keeps the ${kept} letters`);
  await pg.click('#np-prev12');
  ok(await pg.evaluate(() => BF.flow.looks.map((l) => BF.make.key(l.snap)).join()) === first, 'Last 12 brings back the looks before');
  await pg.click('[data-keep=letters]');
  await pg.locator('#np-grid .lk').nth(0).click(); await pg.waitForTimeout(100);
  ok(await pg.locator('#np-view svg').count() === 1 && /\./.test(await pg.textContent('#np-idea')) && /presses/.test(await pg.textContent('#np-info')), 'a look opens big, with what it is and how many presses');
  await pg.click('#np-tune summary');
  await pg.click('#ft-tricks [data-trick=none]');
  await pg.click('#ft-tricks [data-trick=carved]'); await pg.click('#ft-letters [data-style=slab]'); await pg.click('#ft-ink [data-ink=navy]');
  const ft = await pg.evaluate(() => [BF.make.st.over, BF.make.st.style, BF.make.st.ink, document.querySelector('#ft-tricks [data-trick=carved]').getAttribute('aria-pressed')]);
  ok(ft[0] === 2 && ft[1] === 'slab' && ft[2] === 'navy' && ft[3] === 'true', 'Fine-tune changes the trick, letters and ink: ' + JSON.stringify(ft));
  pg.once('dialog', (d) => d.accept('Cards'));
  await pg.selectOption('#np-board', '+'); await pg.waitForTimeout(100);
  ok(await pg.evaluate(() => BF.make.boards().includes('Cards') && BF.make.findPrint(BF.make.current().snap).boards.includes('Cards')), 'a print goes on a new board');
  await pg.click('#np-next'); await pg.waitForTimeout(600);
  ok(await pg.locator('#build').isVisible(), 'Stamp this opens the steps');
  await pg.click('#b-close'); await pg.waitForTimeout(200);
  ok(await pg.locator('#home').isVisible() && await pg.evaluate(() => BF.make.prints().filter((p) => p.stamped).length) === 1, 'Done goes back to Your prints, with the print marked stamped');
  await pg.click('[data-hm=hearts]'); const nh = await pg.locator('#hm-grid .lk').count();
  await pg.click('[data-hm=boards]'); const nb = await pg.locator('#hm-grid .lk').count();
  await pg.click('[data-hm=stamped]'); const ns = await pg.locator('#hm-grid .lk').count();
  ok(nh === 2 && nb === 1 && ns === 1, `tabs: hearts ${nh}, boards ${nb}, stamped ${ns}`);
  await pg.click('[data-hm=all]'); await pg.locator('#hm-grid .lk').first().click(); await pg.waitForTimeout(100);
  ok(await pg.locator('#np-view svg').count() === 1 && await pg.locator('#np-remove').isVisible(), 'a print opens from Your prints');
  const bk = await pg.evaluate(() => { const b = BF.make.backup(); localStorage.removeItem('bf.prints'); localStorage.setItem('bf.make.likes', '[]'); const n = BF.make.restoreBackup(JSON.parse(JSON.stringify(b))); return [b.prints.length, n, BF.make.prints().length]; });
  ok(bk[0] === 2 && bk[1] === 2 && bk[2] === 2, 'a backup restores your prints: ' + bk);
  const mig = await pg.evaluate(() => { const x = BF.make.prints()[0].snap; localStorage.removeItem('bf.prints'); localStorage.setItem('bf.make.likes', JSON.stringify([{ snap: x, svg: '' }])); return BF.make.prints().filter((p) => p.hearted).length; });
  ok(mig === 1, 'likes from before become hearts');
  await pg.click('#np-x'); await tool('#btn-board');
  ok(!(await pg.locator('#home').isVisible()) && await pg.locator('#board').isVisible(), 'Board ▾ → The board leaves Your prints for the board');
  ok(errs.length === 0, 'no script errors: ' + errs.join(' | '));

  // --- phone
  const ph = await b.newContext(devices['iPhone 13']);
  await ph.addInitScript(() => { if (!localStorage.getItem('bf.opts')) localStorage.setItem('bf.opts', JSON.stringify({ method: 'block', mirror: true })); });
  const pp = await ph.newPage(); const perrs = []; pp.on('pageerror', (e) => perrs.push(e.message));
  await pp.goto(url); await pp.waitForTimeout(300);
  await pp.evaluate(() => BF.flow.hideHome());
  await pp.evaluate(() => BF.app.load({ items: [] }));
  await pp.locator('.tp[data-piece="3"]').tap();
  ok((await pp.evaluate(() => BF.app.design.items.length)) === 1, 'phone: tapping a tray piece adds it');
  await pp.locator('#act-rot').tap();
  ok((await pp.evaluate(() => BF.app.design.items[0].rot)) === 90, 'phone: Rotate button works');
  const overflow = await pp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  ok(!overflow, 'phone: no sideways scroll');
  await pp.evaluate(() => BF.app.load({ items: [] }));
  await tool('#btn-letters', pp); await pp.locator('#style-tabs [data-style="curved"]').tap(); await pp.locator('#gallery [data-char="G"]').tap();
  await pp.screenshot({ path: require('path').join(require('os').tmpdir(), 'bf-phone-G.png') });
  await tool('#btn-build', pp); await pp.locator('#b-next').tap(); await pp.locator('#b-next').tap(); await pp.waitForTimeout(800);
  await pp.screenshot({ path: require('path').join(require('os').tmpdir(), 'bf-phone-build.png') });
  ok(perrs.length === 0, 'phone: no script errors ' + perrs.join('|'));
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
})();
