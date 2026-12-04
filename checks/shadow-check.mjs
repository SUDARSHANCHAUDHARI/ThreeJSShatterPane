// Known-answer check for index.html: normalBias must not push the contact shadows off the shards.
//
// normalBias offsets the shadow-map lookup along the surface normal. On the floor, whose normal is
// straight up, that offset also slides the shadow along the ground by normalBias / tan(elevation).
// SUN is low -- it is taken from the brightest pixels of the room HDR -- so a normalBias chosen
// without that in mind moves every contact shadow a long way from the piece casting it. The old flat
// 0.02 put the shadows 0.157 away, thirteen times the pane's own thickness.
//
// One shadow texel is the usual amount needed to keep shadow acne off a surface, so the page derives
// normalBias from the shadow camera's span and mapSize. This check recomputes that from the page's own
// numbers, works out the resulting gap, and holds it between "enough to stop acne" and "small against
// the thickness of the glass".
//
// Usage, from checks/: node shadow-check.mjs [../index.html] [--control]
// --control restores the old flat 0.02 and must fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from './vendor/three.module.js';

const page = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../index.html', import.meta.url);
const src = readFileSync(page, 'utf8');
const control = process.argv.includes('--control');

const num = (re, what) => { const m = src.match(re); assert.ok(m, `${what} not found in the page`); return Number(m[1]); };
const sun = src.match(/const SUN = new THREE\.Vector3\((-?[\d.]+), (-?[\d.]+), (-?[\d.]+)\)/);
assert.ok(sun, 'SUN not found in the page');
const dir = new THREE.Vector3(Number(sun[1]), Number(sun[2]), Number(sun[3])).normalize();
const elevation = Math.asin(dir.y);
const elDeg = (elevation * 180) / Math.PI;
assert.ok(elDeg > 0 && elDeg < 20, `SUN is ${elDeg.toFixed(2)}° up; this check is about a low sun, re-derive it`);

const span = num(/sun\.shadow\.camera\.right = sun\.shadow\.camera\.top = (\d+)/, 'the shadow camera extent') * 2;
const mapSize = num(/sun\.shadow\.mapSize\.set\((\d+),/, 'the shadow map size');
const PANE_D = num(/PANE_D = ([\d.]+)/, 'PANE_D');
const texel = span / mapSize;

// What the page sets. Derived in the page, so recompute it the same way; the control uses the old value.
assert.ok(
  control || /sun\.shadow\.normalBias = SHADOW_SPAN \/ sun\.shadow\.mapSize\.x;/.test(src),
  'normalBias is no longer derived from the shadow texel size',
);
const normalBias = control ? 0.02 : texel;

const shift = normalBias / Math.tan(elevation);
console.log(`sun ${elDeg.toFixed(2)}° up; shadow map ${mapSize} over ${span} units, so one texel is ${texel.toFixed(5)}`);
console.log(`normalBias ${normalBias.toFixed(5)} slides each contact shadow ${shift.toFixed(4)} along the floor, ${(shift / PANE_D).toFixed(1)}x the glass thickness ${PANE_D}`);

// Enough to keep acne off: at least one texel. three.js's own docs put normalBias at about a texel.
assert.ok(normalBias >= texel * 0.99, `normalBias ${normalBias.toFixed(5)} is under one texel ${texel.toFixed(5)}; shadow acne comes back`);
// And small enough that the shadow still reads as touching the shard.
assert.ok(shift / PANE_D < 5, `the contact shadow starts ${(shift / PANE_D).toFixed(1)}x the glass thickness away from the shard casting it`);
assert.ok(normalBias <= texel * 1.5, `normalBias ${normalBias.toFixed(5)} is well over one texel, which only widens the gap`);
console.log(`shadow ok: normalBias is one texel, the smallest that keeps acne off, and the gap is ${(shift / PANE_D).toFixed(1)}x the glass thickness (was 13.1x)`);
console.log('shatterpane shadow-check: all passed');
