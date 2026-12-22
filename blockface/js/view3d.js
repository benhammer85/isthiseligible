/* A small 3D view for the build guide: each placed piece becomes a 10 mm tall
   block, drawn with a painter's algorithm on a 2D canvas (no libraries, works
   offline and from file://). Drag to orbit, pinch or wheel to zoom. */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});
  const H = 10; // block height in mm

  function View3D(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.yaw = -0.5; this.pitch = 0.95; this.zoom = 1;
    this.target = null; // {yaw,pitch} for smooth camera moves
    this.scene = { blocks: [], ink: [], focus: null };
    this.anim = 0;
    const pts = new Map();
    let start = null;
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      start = { yaw: this.yaw, pitch: this.pitch, zoom: this.zoom, pts: new Map(pts) };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId) || !start) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1 && start.pts.size === 1) {
        const [x0, y0] = [...start.pts.values()][0];
        this.target = null;
        this.yaw = start.yaw + (e.clientX - x0) * 0.008;
        this.pitch = Math.max(0.25, Math.min(Math.PI / 2, start.pitch + (e.clientY - y0) * 0.006));
      } else if (pts.size === 2 && start.pts.size === 2) {
        const d = (m) => { const [a, b] = [...m.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
        this.zoom = Math.max(0.4, Math.min(4, start.zoom * d(pts) / d(start.pts)));
      }
      this.draw();
    });
    const up = (e) => { pts.delete(e.pointerId); start = pts.size ? { yaw: this.yaw, pitch: this.pitch, zoom: this.zoom, pts: new Map(pts) } : null; };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom = Math.max(0.4, Math.min(4, this.zoom * Math.exp(-e.deltaY * 0.0015))); this.draw(); }, { passive: false });
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  View3D.prototype.setScene = function (scene, bounds) {
    this.scene = scene;
    this.bounds = bounds;
    this.anim = performance.now();
    this.loop();
  };
  View3D.prototype.flat = function (on) { this.target = on ? { yaw: 0, pitch: Math.PI / 2 } : { yaw: -0.5, pitch: 0.95 }; this.loop(); };

  View3D.prototype.loop = function () {
    if (this._raf) return;
    const tick = () => {
      this._raf = null;
      let busy = false;
      if (this.target) {
        this.yaw += (this.target.yaw - this.yaw) * 0.2; this.pitch += (this.target.pitch - this.pitch) * 0.2;
        if (Math.abs(this.target.yaw - this.yaw) + Math.abs(this.target.pitch - this.pitch) < 0.002) { this.yaw = this.target.yaw; this.pitch = this.target.pitch; this.target = null; } else busy = true;
      }
      if (performance.now() - this.anim < 700) busy = true;
      this.draw();
      if (busy) this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  };

  View3D.prototype.draw = function () {
    const c = this.c, ctx = this.ctx, dpr = window.devicePixelRatio || 1;
    const W = c.clientWidth, Hh = c.clientHeight;
    if (!W || !Hh) return;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(Hh * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(Hh * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, Hh);
    const b = this.bounds || { x: 0, y: 0, w: 60, h: 60 };
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw), sp = Math.sin(this.pitch), cp = Math.cos(this.pitch);
    const R = Math.hypot(b.w, b.h) / 2 + 15;
    const scale = (Math.min(W, Hh) / (2 * R)) * 0.92 * this.zoom;
    const ox = W / 2, oy = Hh / 2 + (1 - sp) * 20;
    const proj = (x, y, z) => {
      const X = x - cx, Y = y - cy;
      const xr = X * cyw - Y * syw, yr = X * syw + Y * cyw;
      return [ox + xr * scale, oy + (yr * sp - z * cp) * scale, yr * cp + z * sp];
    };

    // ground grid
    const gx0 = Math.floor((b.x - 20) / 10) * 10, gx1 = Math.ceil((b.x + b.w + 20) / 10) * 10;
    const gy0 = Math.floor((b.y - 20) / 10) * 10, gy1 = Math.ceil((b.y + b.h + 20) / 10) * 10;
    const css = getComputedStyle(c);
    ctx.lineWidth = 1; ctx.strokeStyle = css.color || '#ccc';
    ctx.beginPath();
    for (let x = gx0; x <= gx1; x += 10) { const a = proj(x, gy0, 0), d = proj(x, gy1, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(d[0], d[1]); }
    for (let y = gy0; y <= gy1; y += 10) { const a = proj(gx0, y, 0), d = proj(gx1, y, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(d[0], d[1]); }
    ctx.stroke();

    // ink already printed (earlier passes) lies flat on the paper
    for (const it of this.scene.ink) {
      const ink = it.pts || it;
      ctx.fillStyle = it.col || '#111';
      ctx.beginPath();
      ink.forEach(([x, y], i) => { const p = proj(x, y, 0.05); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
      ctx.closePath(); ctx.fill();
    }

    // blocks: collect faces, sort far to near
    const t = Math.min(1, (performance.now() - this.anim) / 600);
    const ease = 1 - Math.pow(1 - t, 3);
    const groups = [];
    for (const blk of this.scene.blocks) {
      const faces = [];
      const lift = blk.drop ? (1 - ease) * 45 : 0;
      const pts = blk.pts;
      const n = pts.length;
      let area = 0;
      for (let i = 0; i < n; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n]; area += x0 * y1 - x1 * y0; }
      const sgn = area > 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n];
        // outward normal in plan
        let nx = (y1 - y0) * sgn, ny = -(x1 - x0) * sgn;
        const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
        // rotated normal's y-component faces the viewer when > 0
        const nyr = nx * syw + ny * cyw;
        if (nyr * cp <= 0.001 && this.pitch < 1.55) continue;
        const q = [proj(x0, y0, lift), proj(x1, y1, lift), proj(x1, y1, lift + H), proj(x0, y0, lift + H)];
        const light = 0.55 + 0.35 * Math.max(0, nx * 0.4 + ny * 0.8 + 0.2);
        faces.push({ q, depth: (q[0][2] + q[1][2]) / 2, color: blk.side, light, blk });
      }
      const top = pts.map(([x, y]) => proj(x, y, lift + H));
      let d = 0; for (const p of top) d = Math.max(d, p[2]);
      faces.sort((a, b) => a.depth - b.depth);
      faces.push({ q: top, depth: d, color: blk.top, light: 1, blk, top: true });
      let cxp = 0; for (const [x, y] of pts) cxp += proj(x, y, 0)[2];
      groups.push({ depth: cxp / n, faces });
    }
    groups.sort((a, b) => a.depth - b.depth);
    for (const f of groups.flatMap((g) => g.faces)) {
      ctx.beginPath();
      f.q.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.fillStyle = shade(f.color, f.light);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 0.8; ctx.stroke();
      if (f.top && f.blk.focus) { ctx.strokeStyle = '#ffcf00'; ctx.lineWidth = 4; ctx.stroke(); }
    }
    // arrow pointing at the new piece
    const fb = this.scene.blocks.find((x) => x.focus);
    if (fb && t >= 1) {
      let sx = 0, sy = Infinity, n = 0;
      for (const [x, y] of fb.pts) { const p = proj(x, y, H); sx += p[0]; n++; sy = Math.min(sy, p[1]); }
      sx /= n;
      ctx.fillStyle = '#ffcf00'; ctx.strokeStyle = '#161616'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx, sy - 6); ctx.lineTo(sx - 12, sy - 24); ctx.lineTo(sx - 5, sy - 24); ctx.lineTo(sx - 5, sy - 44); ctx.lineTo(sx + 5, sy - 44); ctx.lineTo(sx + 5, sy - 24); ctx.lineTo(sx + 12, sy - 24); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  };

  const hexCache = new Map();
  function shade(hex, k) {
    let rgb = hexCache.get(hex);
    if (!rgb) { const v = parseInt(hex.slice(1), 16); rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255]; hexCache.set(hex, rgb); }
    return `rgb(${Math.round(rgb[0] * k)},${Math.round(rgb[1] * k)},${Math.round(rgb[2] * k)})`;
  }

  BF.View3D = View3D;
})();
