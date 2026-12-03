// Known-answer checks for the shard physics in index.html, run against real three.js r170.
// Cuts the page's own contact() and stepShards() out of the file and drops a 0.2 m square shard (12 mm thick):
//  1. flat, from 1 m, with bounce 0.5: the first rebound peaks at e² × 1 m = 0.25 m (no energy is made up).
//  2. tilted 60°, landing on a corner, bounce 0.15: it must tip over and end flat, resting on its face
//     (centre at half the thickness), and still.
// --control flips the sign of the contact impulse, which must fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from './vendor/three.module.js';

const src = readFileSync(process.argv[2], 'utf8');
const cut = (name) => {
  const m = src.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n}\\n`));
  assert.ok(m, `${name} not found in the page`);
  return m[0];
};
let code = cut('contact') + cut('stepShards');
if (process.argv.includes('--control')) code = code.replace('(-(1 + e) * vc.y)', '((1 + e) * vc.y)');
const PANE_D = 0.012;
const env = {
  THREE, G: 9.8, FRICTION: 0.45, settings: { bounce: 0 }, shards: [],
  r: new THREE.Vector3(), vc: new THREE.Vector3(), rxn: new THREE.Vector3(), dv: new THREE.Vector3(), low: new THREE.Vector3(),
  tmpV: new THREE.Vector3(), dq: new THREE.Quaternion(), flatQ: new THREE.Quaternion(),
  UP: new THREE.Vector3(0, 1, 0), DOWN: new THREE.Vector3(0, -1, 0),
};
const names = Object.keys(env);
const { stepShards, setShards } = new Function(...names,
  `${code}; return { stepShards, setShards: (a) => { shards = a; } };`)(...Object.values(env));

function makeShard(y, tiltDeg) {
  const half = 0.1, pts = [];
  for (const [x, yy] of [[-half, -half], [half, -half], [half, half], [-half, half]]) {
    for (const z of [-PANE_D / 2, PANE_D / 2]) pts.push(new THREE.Vector3(x, yy, z));
  }
  const mesh = new THREE.Object3D();
  mesh.position.set(0, y, 0);
  // Turn it 0.3 rad in its own plane, lie it flat (local z up), then tilt it about x.
  mesh.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2 + THREE.MathUtils.degToRad(tiltDeg), 0, 0.3));
  const size = Math.hypot(half, half);
  return { mesh, pts, invI: 6 / (size * size), start: 0, vel: new THREE.Vector3(), ang: new THREE.Vector3(), grounded: false };
}
function run(s, bounce, seconds, onStep) {
  env.settings.bounce = bounce;
  setShards([s]);
  const dt = 1 / 180;
  for (let t = 0; t < seconds; t += dt) { stepShards(dt, t); if (onStep) onStep(s, t); }
}

// 1. Flat drop from 1 m: watch the peak height after the first bounce.
{
  const s = makeShard(1 + PANE_D / 2, 0);
  let bounced = false, peak = 0;
  run(s, 0.5, 1.2, (sh) => {
    if (sh.grounded) bounced = true;
    if (bounced) peak = Math.max(peak, sh.mesh.position.y - PANE_D / 2);
  });
  assert.ok(Math.abs(peak - 0.25) < 0.03, `rebound peak ${peak.toFixed(3)} m, expected 0.25`);
  console.log(`flat drop ok: rebound ${peak.toFixed(3)} m (expected 0.250)`);
}
// 2. Corner landing: must tip, end flat, rest on its face, and be still.
{
  const s = makeShard(0.6, 60);
  run(s, 0.15, 4);
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(s.mesh.quaternion);
  assert.ok(Math.abs(n.y) > 0.995, `not flat: face normal y ${n.y.toFixed(3)}`);
  assert.ok(Math.abs(s.mesh.position.y - PANE_D / 2) < 1e-3, `rest height ${s.mesh.position.y.toFixed(4)}, expected ${PANE_D / 2}`);
  assert.ok(s.vel.length() < 0.02 && s.ang.length() < 0.1, `still moving: v ${s.vel.length()}, w ${s.ang.length()}`);
  console.log(`corner landing ok: normal y ${n.y.toFixed(4)}, rest height ${s.mesh.position.y.toFixed(4)} m, slid ${Math.hypot(s.mesh.position.x, s.mesh.position.z).toFixed(3)} m`);
}
