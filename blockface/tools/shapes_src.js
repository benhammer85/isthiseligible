/* Each entry: d is filled (overlapping parts join), holes are cut out of it.
   Source outlines for the Shapes library, in mm (y down). tools/make_shapes.cjs
   fills each one with kit pieces using js/solver.js and writes js/shapes.js.
   Punctuation sits in a 60 mm tall box like the Slab letters, so it lines up in words. */
(function () {
  const r = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
  const circle = (cx, cy, rr) => `M${cx - rr} ${cy}a${rr} ${rr} 0 1 0 ${2 * rr} 0a${rr} ${rr} 0 1 0 ${-2 * rr} 0z`;
  const poly = (pts) => 'M' + pts.map((p) => p.map((v) => +v.toFixed(2)).join(' ')).join('L') + 'Z';
  const star = (cx, cy, R, ri, n = 5) => poly([...Array(n * 2)].map((_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? ri : R; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; }));
  const thick = (pts, t) => { // polyline of thickness t as a polygon (miter joins)
    const L = [], R = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const n = Math.hypot(dx, dy); dx /= n; dy /= n;
      L.push([p[0] - (dy * t) / 2, p[1] + (dx * t) / 2]); R.push([p[0] + (dy * t) / 2, p[1] - (dx * t) / 2]);
    }
    return poly(L.concat(R.reverse()));
  };

  window.BF = window.BF || {};
  BF.SHAPE_SRC = [
    // icons
    // 10 mm pixel art: each character is one 10 mm cell
    { id: 'heart', name: 'Heart', cat: 'icons', px: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'] },
    { id: 'smile', name: 'Smiley', cat: 'icons', px: ['..###..', '.#####.', '##.#.##', '#######', '#.###.#', '.#...#.', '..###..'] },
    { id: 'star', name: 'Star', cat: 'icons', px: ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '##...##'] },
    { id: 'tree', name: 'Tree', cat: 'icons', px: ['..#..', '.###.', '#####', '.###.', '#####', '..#..', '..#..'] },
    { id: 'sun', name: 'Sun', cat: 'icons', px: ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'] },
    { id: 'bolt', name: 'Lightning', cat: 'icons', px: ['..###', '.###.', '.##..', '#####', '..##.', '.##..', '.#...'] },
    { id: 'fish', name: 'Fish', cat: 'icons', px: ['..####.#', '.######.', '#.######', '.######.', '..####.#'] },
    { id: 'flower', name: 'Flower', cat: 'icons', px: ['.#.#.', '#####', '.#.#.', '..#..', '#.#.#', '.###.', '..#..'] },
    { id: 'ghost', name: 'Ghost', cat: 'icons', px: ['.###.', '#####', '#.#.#', '#####', '#####', '#.#.#'] },
    { id: 'moon', name: 'Moon', cat: 'icons', w: 20, h: 40, d: 'M20 0a20 20 0 0 0 0 40v-10a10 10 0 0 1 0 -20z' },
    { id: 'ring', name: 'Ring', cat: 'icons', w: 40, h: 40, d: circle(20, 20, 20), holes: circle(20, 20, 10) },
    { id: 'house', name: 'House', cat: 'icons', w: 60, h: 60, d: poly([[30, 0], [60, 25], [0, 25]]) + r(5, 25, 50, 35), holes: r(25, 40, 10, 20) },
    { id: 'crown', name: 'Crown', cat: 'icons', w: 60, h: 40, d: poly([[0, 0], [15, 15], [30, 0], [45, 15], [60, 0], [60, 40], [0, 40]]) },
    { id: 'diamond', name: 'Diamond', cat: 'icons', w: 40, h: 40, d: poly([[20, 0], [40, 20], [20, 40], [0, 20]]) },
    { id: 'triangle', name: 'Triangle', cat: 'icons', w: 60, h: 50, d: poly([[30, 0], [60, 50], [0, 50]]) },
    { id: 'check', name: 'Tick', cat: 'icons', w: 60, h: 45, d: thick([[4, 22], [22, 38], [56, 4]], 12) },
    { id: 'plus', name: 'Plus', cat: 'icons', w: 50, h: 50, d: r(0, 20, 50, 10) + r(20, 0, 10, 50) },
    // arrows
    { id: 'arrow-r', name: 'Arrow right', cat: 'arrows', w: 60, h: 40, d: r(0, 15, 35, 10) + poly([[30, 0], [60, 20], [30, 40]]) },
    { id: 'arrow-l', name: 'Arrow left', cat: 'arrows', w: 60, h: 40, d: r(25, 15, 35, 10) + poly([[30, 0], [0, 20], [30, 40]]) },
    { id: 'arrow-u', name: 'Arrow up', cat: 'arrows', w: 40, h: 60, d: r(15, 25, 10, 35) + poly([[0, 30], [20, 0], [40, 30]]) },
    { id: 'arrow-d', name: 'Arrow down', cat: 'arrows', w: 40, h: 60, d: r(15, 0, 10, 35) + poly([[0, 30], [20, 60], [40, 30]]) },
    { id: 'chevron', name: 'Chevron', cat: 'arrows', w: 40, h: 60, d: thick([[5, 5], [32, 30], [5, 55]], 12) },
    { id: 'arrow-ne', name: 'Arrow up-right', cat: 'arrows', w: 50, h: 50, d: thick([[5, 45], [40, 10]], 11) + poly([[18, 0], [50, 0], [50, 32]]) },
    // punctuation, 60 mm box like Slab
    { id: 'p-dot', name: 'Full stop', ch: '.', cat: 'punct', w: 10, h: 60, d: r(0, 50, 10, 10) },
    { id: 'p-comma', name: 'Comma', ch: ',', cat: 'punct', w: 10, h: 60, d: 'M0 45h10v5a10 10 0 0 1 -10 10z' + r(0, 45, 10, 5) },
    { id: 'p-excl', name: 'Exclamation', ch: '!', cat: 'punct', w: 10, h: 60, d: r(0, 0, 10, 40) + r(0, 50, 10, 10) },
    { id: 'p-quest', name: 'Question', ch: '?', cat: 'punct', w: 30, h: 60, d: 'M0 0h20a10 10 0 0 1 10 10v10a10 10 0 0 1 -10 10h-0v10h-10v-20h10v-10h-20z' + r(10, 50, 10, 10) },
    { id: 'p-colon', name: 'Colon', ch: ':', cat: 'punct', w: 10, h: 60, d: r(0, 20, 10, 10) + r(0, 50, 10, 10) },
    { id: 'p-semi', name: 'Semicolon', ch: ';', cat: 'punct', w: 10, h: 60, d: r(0, 20, 10, 10) + 'M0 45h10v5a10 10 0 0 1 -10 10z' + r(0, 45, 10, 5) },
    { id: 'p-dash', name: 'Dash', ch: '-', cat: 'punct', w: 30, h: 60, d: r(0, 25, 30, 10) },
    { id: 'p-eq', name: 'Equals', ch: '=', cat: 'punct', w: 40, h: 60, d: r(0, 15, 40, 10) + r(0, 35, 40, 10) },
    { id: 'p-slash', name: 'Slash', ch: '/', cat: 'punct', w: 30, h: 60, d: poly([[20, 0], [30, 0], [10, 60], [0, 60]]) },
    { id: 'p-apos', name: 'Apostrophe', ch: "'", cat: 'punct', w: 10, h: 60, d: r(0, 0, 10, 20) },
    { id: 'p-quote', name: 'Quotes', ch: '"', cat: 'punct', w: 30, h: 60, d: r(0, 0, 10, 20) + r(20, 0, 10, 20) },
    { id: 'p-lpar', name: 'Open bracket', ch: '(', cat: 'punct', w: 20, h: 60, d: 'M20 0v10a10 10 0 0 0 -10 10v20a10 10 0 0 0 10 10v10a20 20 0 0 1 -20 -20v-20a20 20 0 0 1 20 -20z' },
    { id: 'p-rpar', name: 'Close bracket', ch: ')', cat: 'punct', w: 20, h: 60, d: 'M0 0v10a10 10 0 0 1 10 10v20a10 10 0 0 1 -10 10v10a20 20 0 0 0 20 -20v-20a20 20 0 0 0 -20 -20z' },
    { id: 'p-hash', name: 'Hash', ch: '#', cat: 'punct', w: 40, h: 60, d: r(10, 10, 10, 40) + r(25, 10, 10, 40) + r(0, 20, 40, 10) + r(0, 35, 40, 10) },
    { id: 'p-amp', name: 'Ampersand', ch: '&', cat: 'punct', w: 40, h: 60, d: 'M10 0h10a10 10 0 0 1 10 10v5a10 10 0 0 1 -5 9l15 21v15h-10l-3 -4a15 15 0 0 1 -12 4h-5a10 10 0 0 1 -10 -10v-10a10 10 0 0 1 6 -9l-6 -11v-10a10 10 0 0 1 10 -10z' },
  ];
})();
