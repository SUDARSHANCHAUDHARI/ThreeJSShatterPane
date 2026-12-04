// Known-answer checks for index.html: the glass is FrontSide, and that is safe.
//
// r170's transmission pass tests only `material.side === DoubleSide`; when it holds it flips the
// material to BackSide with needsUpdate = true, renders the object a second time and flips it back.
// That is an extra draw and a program refresh per shard per frame. The main render pass has a similar
// double-draw branch, but it also requires `material.transparent === true`, which this material never
// sets -- so the cost was the transmission pass alone, not both.
//
// FrontSide is only safe if a back face is never visible, which needs the geometry to be a closed
// solid. The shards are ExtrudeGeometry with depth, so:
//
//  1. Both r170 branches are still shaped the way the reasoning above assumes.
//  2. The page's glass material is FrontSide, and does not set transparent.
//  3. An ExtrudeGeometry built the way the page builds its shards is watertight: every triangle edge
//     is shared by exactly two triangles, so there is no hole through which a back face could show.
//
// Usage, from checks/: node side-check.mjs [../index.html] [--control]
// --control reads the material as DoubleSide, the old code, and must fail.
//
// new Function is how the other checks here run the page's own code; this file reads only the
// repository's own index.html, passed as a path.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from './vendor/three.module.js';

const page = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../index.html', import.meta.url);
const src = readFileSync(page, 'utf8');
const control = process.argv.includes('--control');
const three = readFileSync(new URL('./vendor/three.module.js', import.meta.url), 'utf8');

// 1. The two r170 branches this change depends on.
assert.ok(
  three.includes('if ( material.side === DoubleSide && object.layers.test( camera.layers ) ) {'),
  "r170's transmission pass no longer special-cases DoubleSide; re-derive why FrontSide is cheaper",
);
assert.ok(
  three.includes('if ( material.transparent === true && material.side === DoubleSide && material.forceSinglePass === false ) {'),
  "r170's main-pass double-draw branch changed shape; re-check whether transparent is still required",
);
console.log('r170 ok: the transmission pass splits on DoubleSide alone, the main pass also needs transparent === true');

// 2. What the page asks for.
const glassBlock = src.match(/const glass = new THREE\.MeshPhysicalMaterial\(\{[\s\S]*?\n\}\);/);
assert.ok(glassBlock, 'the glass material was not found in the page');
const block = control ? glassBlock[0].replace('side: THREE.FrontSide', 'side: THREE.DoubleSide') : glassBlock[0];
assert.ok(/side: THREE\.FrontSide/.test(block), 'the glass material is DoubleSide, so every shard is drawn twice in the transmission pass');
assert.ok(!/transparent:\s*true/.test(block), 'the glass material now sets transparent: true, which turns the main pass into two draws as well');
assert.ok(/transmission: 1/.test(block), 'the glass is no longer transmissive; this check is about the transmission pass');
console.log('page ok: glass is FrontSide, transmissive, and does not set transparent');

// 3. The shard geometry is closed, which is what makes FrontSide correct.
const depth = Number(src.match(/const PANE_W = [\d.]+, PANE_H = [\d.]+, PANE_D = ([\d.]+)/)[1]);
assert.ok(depth > 0, 'PANE_D must be a real thickness for the shards to be solid');
let seed = 4242;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
let checked = 0, worstOpen = 0;
for (let t = 0; t < 40; t++) {
  // An irregular convex-ish shard outline, the kind fracture produces.
  const n = 3 + Math.floor(rand() * 6);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = 0.1 + rand() * 0.4;
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth, bevelEnabled: false, curveSegments: 1 });
  const pos = geo.attributes.position;
  const idx = geo.index ? [...geo.index.array] : [...Array(pos.count).keys()];
  // Count each undirected edge by the rounded positions of its endpoints, so vertices duplicated for
  // separate normals or UVs still join up.
  const key = (i) => `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
  const edges = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    for (const [a, b] of [[idx[i], idx[i + 1]], [idx[i + 1], idx[i + 2]], [idx[i + 2], idx[i]]]) {
      const e = [key(a), key(b)].sort().join('|');
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  }
  let open = 0;
  for (const count of edges.values()) if (count !== 2) open++;
  worstOpen = Math.max(worstOpen, open);
  checked++;
}
assert.ok(checked === 40, `only built ${checked} shards`);
assert.equal(worstOpen, 0, `a shard extrusion has ${worstOpen} edges not shared by exactly two triangles, so it is not closed and FrontSide would show through it`);
console.log(`geometry ok: 40 extruded shards at depth ${depth}, every triangle edge shared by exactly two triangles, so no back face can be seen`);

console.log('shatterpane side-check: all passed');
