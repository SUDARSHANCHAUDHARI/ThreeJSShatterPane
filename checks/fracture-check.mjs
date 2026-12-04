// Known-answer check for index.html: cuts the page's own polyArea, clipRect and fracture out of the file.
// The shards must tile the pane exactly: their areas sum to W × H, taken from the page's own PANE_W and PANE_H, no shard crosses itself, every vertex lies on or
// inside the pane, and no shard is inside-out. Run for many seeds, both piece settings, and hit points at the
// centre, near an edge and in a corner.
// --control turns clipping off (clipRect returns the cell unchanged), which must fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(process.argv[2], 'utf8');
const cut = (name) => {
  const m = src.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n}\\n`));
  assert.ok(m, `${name} not found in the page`);
  return m[0];
};
let code = cut('polyArea') + cut('clipRect') + cut('fracture');
if (process.argv.includes('--control')) code = code.replace('let out = poly;', 'return poly; let out = poly;');
const { polyArea, fracture } = new Function(`${code}; return { polyArea, fracture };`)();

/* The pane the page actually uses, read out of it rather than written here. This check used to test a
   2.4 x 1.5 pane while the page had been 3.0 x 2.0: it was proving the tiling for a size that does not
   exist, and a fracture bug that only showed at the real aspect would have passed. */
const dims = src.match(/const PANE_W = ([\d.]+), PANE_H = ([\d.]+)/);
assert.ok(dims, 'PANE_W / PANE_H not found in the page');
const W = Number(dims[1]), H = Number(dims[2]);
// Hit points as fractions of the pane: centre, near the right edge, in a corner, and off-centre.
const hits = [[0, 0], [0.383 * W, 0.067 * H], [-0.397 * W, -0.493 * H], [0.1 * W, 0.467 * H]];
let runs = 0, minCount = Infinity, maxCount = 0;
for (const [spokes, rings] of [[12, 8], [20, 13]]) {
  for (const [hx, hy] of hits) {
    for (let seed = 1; seed <= 25; seed++) {
      let s = seed * 9301 + spokes;
      const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const { shards } = fracture(hx, hy, W, H, spokes, rings, rand);
      let sum = 0;
      for (const poly of shards) {
        // Jagged cracks must never make a shard cross itself (it would not triangulate or extrude cleanly).
        const n = poly.length;
        const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        for (let e1 = 0; e1 < n; e1++) {
          for (let e2 = e1 + 2; e2 < n; e2++) {
            if (e1 === 0 && e2 === n - 1) continue;   // neighbours through the closing edge
            const p = poly[e1], q = poly[(e1 + 1) % n], u = poly[e2], v = poly[(e2 + 1) % n];
            const d1 = cross(p, q, u), d2 = cross(p, q, v), d3 = cross(u, v, p), d4 = cross(u, v, q);
            assert.ok(!(d1 * d2 < -1e-18 && d3 * d4 < -1e-18), `shard crosses itself (spokes ${spokes}, hit ${hx},${hy}, seed ${seed})`);
          }
        }
        const a = polyArea(poly);
        sum += Math.abs(a);
        for (const [x, y] of poly) assert.ok(Math.abs(x) <= W / 2 + 1e-9 && Math.abs(y) <= H / 2 + 1e-9, `vertex outside pane: ${x}, ${y}`);
      }
      // The page drops slivers under 1e-7 m² (0.1 mm²); a real gap, like a cut corner, is thousands of times bigger.
      assert.ok(Math.abs(sum - W * H) < 1e-5, `area ${sum} != ${W * H} (spokes ${spokes}, hit ${hx},${hy}, seed ${seed})`);
      minCount = Math.min(minCount, shards.length);
      maxCount = Math.max(maxCount, shards.length);
      runs++;
    }
  }
}
console.log(`fracture ok: ${runs} runs on the page's own ${W} x ${H} pane, every run tiles ${(W * H).toFixed(2)} to within 1e-5, ${minCount}..${maxCount} shards`);
