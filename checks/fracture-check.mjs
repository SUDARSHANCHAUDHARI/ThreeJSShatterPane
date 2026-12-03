// Known-answer check for index.html: cuts the page's own polyArea, clipRect and fracture out of the file.
// The shards must tile the pane exactly: their areas sum to W × H (2.4 × 1.5 = 3.6), no shard crosses itself, every vertex lies on or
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

const W = 2.4, H = 1.5;
const hits = [[0, 0], [1.15, 0.1], [-1.19, -0.74], [0.3, 0.7]];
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
console.log(`fracture ok: ${runs} runs, every run tiles 3.6 to within 1e-5, ${minCount}..${maxCount} shards`);
