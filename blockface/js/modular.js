/* The construction look: dot-grid paper, each piece drawn as a thin outline in its ink,
   filling in with speckled ink as it is stamped. Used by the build guide's Plan view
   and by the construction sheet (outline, half stamped, finished, and the parts). */
(function () {
  'use strict';
  const BF = window.BF, app = BF.app;
  const fmt = (v) => (Math.round(v * 100) / 100).toString();
  const DOT = '#e8a493';
  let uid = 0;

  const grain = (id) => BF.grainFilter(id);
  // dots on the 10 mm grid, starting at (ox, oy)
  const dots = (id, ox, oy, col) => `<pattern id="${id}" x="${fmt(ox)}" y="${fmt(oy)}" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r=".55" fill="${col || DOT}"/><circle cx="10" cy="0" r=".55" fill="${col || DOT}"/><circle cx="0" cy="10" r=".55" fill="${col || DOT}"/><circle cx="10" cy="10" r=".55" fill="${col || DOT}"/></pattern>`;
  const path = (p, dx, dy) => BF.pathD(BF.placedPoints(p).map(([x, y]) => [x + dx, y + dy]));
  const col = (p) => app.colorOf(p);

  /* one panel: outline = all pieces; printed = pieces already inked; plate = pieces on the plate now */
  function panel(o) {
    const { outline = [], printed = [], plate = [], focus = null, dx = 0, dy = 0, gid } = o;
    let s = '';
    s += outline.map((p) => `<path d="${path(p, dx, dy)}" fill="none" stroke="${col(p)}" stroke-width=".35" stroke-linejoin="round"/>`).join('');
    if (printed.length) s += `<g filter="url(#${gid})" opacity=".95">${printed.map((p) => `<path d="${path(p, dx, dy)}" fill="${col(p)}" style="mix-blend-mode:multiply"/>`).join('')}</g>`;
    s += plate.map((p) => `<path d="${path(p, dx, dy)}" fill="${col(p)}" fill-opacity="${p === focus ? '.55' : '.28'}" stroke="${p === focus ? 'currentColor' : col(p)}" stroke-width="${p === focus ? '.9' : '.5'}" stroke-linejoin="round"/>`).join('');
    return s;
  }

  /* the build guide's flat view, in plate coordinates (as built) */
  function planSVG(o) {
    const b = o.bounds, id = 'md' + (++uid);
    const x0 = Math.floor(b.x / 10) * 10 - 10, y0 = Math.floor(b.y / 10) * 10 - 10;
    const x1 = Math.ceil((b.x + b.w) / 10) * 10 + 10, y1 = Math.ceil((b.y + b.h) / 10) * 10 + 10;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(b.x)} ${fmt(b.y)} ${fmt(b.w)} ${fmt(b.h)}" preserveAspectRatio="xMidYMid meet"><defs>${grain(id + 'g')}${dots(id + 'd', 0, 0)}</defs>` +
      `<rect x="${x0 - 400}" y="${y0 - 400}" width="${x1 - x0 + 800}" height="${y1 - y0 + 800}" fill="url(#${id}d)"/>` +
      panel(Object.assign({}, o, { gid: id + 'g' })) + '</svg>';
  }

  /* stampings in the order the build guide uses: by group, then pass */
  function stampings(items) {
    if (app.opts.method === 'piece') {
      const seq = [...new Set(items.map((p) => p.ink || ''))];
      return items.slice().sort((a, b) => seq.indexOf(a.ink || '') - seq.indexOf(b.ink || '') || (a.group || 0) - (b.group || 0) || a.y - b.y || a.x - b.x).map((p) => [p]);
    }
    const m = new Map();
    for (const p of items) { const k = (p.group || 0) + '/' + p.pass; if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
    return [...m.entries()].sort((a, b) => { const [ga, pa] = a[0].split('/').map(Number), [gb, pb] = b[0].split('/').map(Number); return (ga === 0) - (gb === 0) || ga - gb || pa - pb; }).map((e) => e[1]);
  }

  /* one piece as a part drawing: outline with its 10 mm cells, and a label */
  function part(id, x, y, n) {
    const pc = BF.pieceById[id], o = BF.orient(pc, 0, false), cid = 'mc' + (++uid);
    const pts = o.pts.map(([a, c]) => [a + x, c + y]);
    let cells = '';
    for (let gx = 10; gx < o.w - 0.5; gx += 10) cells += `M${fmt(x + gx)} ${fmt(y)}v${fmt(o.h)}`;
    for (let gy = 10; gy < o.h - 0.5; gy += 10) cells += `M${fmt(x)} ${fmt(y + gy)}h${fmt(o.w)}`;
    return { w: o.w, h: o.h, svg: `<clipPath id="${cid}"><path d="${BF.pathD(pts)}"/></clipPath>` +
      (cells ? `<path d="${cells}" stroke="#e0442b" stroke-opacity=".45" stroke-width=".2" clip-path="url(#${cid})"/>` : '') +
      `<path d="${BF.pathD(pts)}" fill="none" stroke="#e0442b" stroke-width=".35" stroke-linejoin="round"/>` +
      `<text x="${fmt(x)}" y="${fmt(y + o.h + 4)}" font-size="2.8" font-family="Archivo,Helvetica,Arial,sans-serif" fill="#b8402a">#${id}${n > 1 ? ` ×${n}` : ''} · ${pc.size} mm</text>` };
  }

  /* the construction sheet: outline, half stamped, finished; then the parts */
  function constructionSVG(items, title) {
    if (!items.length) return null;
    const id = 'cs' + (++uid);
    const b = BF.designBounds(items), m = 10, pad = 16;
    const pw = Math.ceil((b.w + 2 * m) / 10) * 10, ph = Math.ceil((b.h + 2 * m) / 10) * 10;
    const row = pw <= ph * 1.5;
    const order = stampings(items);
    const half = order.slice(0, Math.ceil(order.length / 2)).flat();
    const W0 = row ? 3 * pw + 2 * 10 : pw, H0 = row ? ph : 3 * ph + 2 * 10;
    // parts, laid out in rows under the panels
    const counts = new Map(); for (const p of items) counts.set(p.piece, (counts.get(p.piece) || 0) + 1);
    const W = Math.max(W0, 160) + 2 * pad;
    let px = pad, py = pad + 14 + H0 + 18, rowH = 0, parts = '';
    for (const [pid, n] of [...counts.entries()].sort((a, c) => a[0] - c[0])) {
      const o = BF.orient(BF.pieceById[pid], 0, false);
      if (px + o.w > W - pad) { px = pad; py += rowH + 10; rowH = 0; }
      parts += part(pid, px, py, n).svg;
      px += Math.max(o.w, 26) + 8; rowH = Math.max(rowH, o.h + 5);
    }
    const H = py + rowH + 16;
    const ox = pad + (W - 2 * pad - W0) / 2, oy = pad + 14;
    const at = (i) => (row ? [ox + i * (pw + 10), oy] : [ox, oy + i * (ph + 10)]);
    const panels = [0, 1, 2].map((i) => {
      const [x, y] = at(i), dx = x + (pw - b.w) / 2 - b.x, dy = y + (ph - b.h) / 2 - b.y;
      const o = i === 0 ? { outline: items } : i === 1 ? { outline: items, printed: half } : { printed: items };
      return panel(Object.assign(o, { dx, dy, gid: id + 'g' }));
    }).join('');
    const font = 'font-family="Archivo,Helvetica,Arial,sans-serif"';
    const cap = (i, t) => { const [x, y] = at(i); return `<text x="${fmt(x + pw / 2)}" y="${fmt(y + ph + 5)}" text-anchor="middle" font-size="2.6" ${font} fill="#8a8378">${t}</text>`; };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(W)}mm" height="${fmt(H)}mm" viewBox="0 0 ${fmt(W)} ${fmt(H)}">` +
      `<defs>${grain(id + 'g')}${dots(id + 'd', pad, pad)}</defs>` +
      `<rect width="${fmt(W)}" height="${fmt(H)}" fill="#fbfaf6"/><rect width="${fmt(W)}" height="${fmt(H)}" fill="url(#${id}d)"/>` +
      `<text x="${pad}" y="${pad + 4}" font-size="7" font-weight="800" letter-spacing=".6" ${font} fill="#1d1c19">${(title || 'Modularity').replace(/[<&>]/g, '').toUpperCase()}</text>` +
      `<text x="${fmt(W - pad)}" y="${pad + 4}" text-anchor="end" font-size="2.8" font-style="italic" font-family="Newsreader,Georgia,serif" fill="#6e695f">${Math.round(b.w)} × ${Math.round(b.h)} mm · ${items.length} pieces · ${order.length} ${app.opts.method === 'piece' ? 'presses' : 'stampings'} · 10 mm grid</text>` +
      panels + (row || true ? cap(0, 'The pieces') + cap(1, `Half stamped (${Math.ceil(order.length / 2)} of ${order.length})`) + cap(2, 'The print') : '') +
      `<text x="${pad}" y="${fmt(pad + 14 + H0 + 12)}" font-size="3.2" font-weight="700" ${font} fill="#1d1c19">Parts</text>` + parts +
      `<text x="${fmt(W / 2)}" y="${fmt(H - 6)}" text-anchor="middle" font-size="2.4" ${font} fill="#8a8378">BlockFace · made of 10 mm modules · drawn ${app.opts.method === 'piece' ? 'as printed' : 'as built'}</text></svg>`;
    return { W, H, svg };
  }

  async function pngOf(r, dpi) {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' }));
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const ppm = dpi / 25.4, c = document.createElement('canvas');
    c.width = Math.round(r.W * ppm); c.height = Math.round(r.H * ppm);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    const raw = await new Promise((res) => c.toBlob(res, 'image/png'));
    return BF.withPhys ? BF.withPhys(new Uint8Array(await raw.arrayBuffer()), Math.round(ppm * 1000)) : raw;
  }

  async function exportSheet(items, title) {
    const r = constructionSVG(items || app.design.items, title || app.design.name);
    if (!r) { app.toast('Nothing to draw yet'); return; }
    const blob = await pngOf(r, 200);
    app.showExport(`Construction sheet · ${Math.round(r.W)} × ${Math.round(r.H)} mm`, blob, 'png', null, URL.createObjectURL(blob));
  }

  BF.modular = { planSVG, constructionSVG, exportSheet, stampings, pngOf, DOT };
})();
