// Known-answer checks for the shard physics in index.html, run against real three.js r170.
// Cuts the page's own contact() and stepShards() out of the file and drops a 0.2 m square shard (12 mm thick):
//  1. flat, from 1 m, with bounce 0.5: the first rebound peaks at e² × 1 m = 0.25 m (no energy is made up).
//  2. tilted 60°, landing on a corner, bounce 0.15: it must tip over and end flat, resting on its face
//     (centre at half the thickness), and still.
//  3. shards of five sizes, dropped tumbling, come to rest and stay there, at both substeps the page can
//     use: dt/3 with dt capped at 1/30, so 1/180 at 60 fps and 1/90 at 30 fps. Check 2 alone passed while
//     the small shards rocked for ever, because it only ever drops a 0.2 m shard at 1/180 s.
// --control flips the sign of the contact impulse, which must fail check 1.
// --control-rest puts the single averaged impulse and the always-on bounce back, which must fail check 3.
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
if (process.argv.includes('--control-rest')) {
  const noPasses = code.replace(/\s*\/\/ One impulse at one averaged point[\s\S]*?if \(!pushed\) break;\n      \}/, '');
  assert.notEqual(noPasses, code, 'control-rest: the resting passes were not found in the page');
  const noCutoff = noPasses.replace('  if (-vc.y < REST_SPEED) e = 0;\n', '');
  assert.notEqual(noCutoff, noPasses, 'control-rest: the REST_SPEED cut-off was not found in the page');
  code = noCutoff;
}
const PANE_D = 0.012;
// REST_SPEED lives just outside the cut functions, so take the page's own value rather than repeating it.
const REST_SPEED = Number(/const REST_SPEED = ([\d.]+)/.exec(src)?.[1] ?? NaN);
assert.ok(Number.isFinite(REST_SPEED), 'REST_SPEED not found in the page');
const env = {
  THREE, G: 9.8, FRICTION: 0.45, REST_SPEED, settings: { bounce: 0 }, shards: [],
  r: new THREE.Vector3(), vc: new THREE.Vector3(), rxn: new THREE.Vector3(), dv: new THREE.Vector3(), low: new THREE.Vector3(),
  tmpV: new THREE.Vector3(), dq: new THREE.Quaternion(), flatQ: new THREE.Quaternion(),
  UP: new THREE.Vector3(0, 1, 0), DOWN: new THREE.Vector3(0, -1, 0),
};
const names = Object.keys(env);
const { stepShards, setShards } = new Function(...names,
  `${code}; return { stepShards, setShards: (a) => { shards = a; } };`)(...Object.values(env));

function makeShard(y, tiltDeg, half = 0.1) {
  const pts = [];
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
function run(s, bounce, seconds, onStep, dt = 1 / 180) {
  env.settings.bounce = bounce;
  setShards([s]);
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
// 3. Shards come to rest and stay there, at both substeps the page can use, over the whole range of
//    sizes a broken pane makes. The small ones matter most: invI goes as 1/size², so a shard a
//    centimetre across turns hardest under the same impulse, and used to be kicked into a rocking it
//    never lost. Each shard is dropped tumbling, then watched over the last 5 s of 40.
{
  const n = new THREE.Vector3();
  const halves = [0.015, 0.03, 0.06, 0.1, 0.2];
  let worstTilt = 0, worstW = 0, worstLift = 0, worstStill = 0;
  for (const [fps, dt] of [[60, 1 / 180], [30, 1 / 90]]) {
    for (const half of halves) {
      for (const tilt of [12, 35, 60, 85]) {
        const s = makeShard(0.5, tilt, half);
        s.ang.set(1.4, -0.9, 2.1);
        s.vel.set(0.12, 0, -0.5);
        let still = null;
        run(s, 0.15, 40, (sh, t) => {
          const moving = sh.vel.length() > 0.01 || sh.ang.length() > 0.05;
          if (moving) still = null; else if (still === null) still = t;
          if (t > 35) {
            n.set(0, 0, 1).applyQuaternion(sh.mesh.quaternion);
            worstTilt = Math.max(worstTilt, (Math.acos(Math.min(1, Math.abs(n.y))) * 180) / Math.PI);
            worstW = Math.max(worstW, sh.ang.length());
            worstLift = Math.max(worstLift, sh.mesh.position.y / (PANE_D / 2));
          }
        }, dt);
        assert.ok(still !== null, `a ${(half * 2).toFixed(3)} m shard from ${tilt}° never came to rest at ${fps} fps: tilt ${tilt}°, w ${s.ang.length().toFixed(3)}`);
        worstStill = Math.max(worstStill, still);
      }
    }
  }
  assert.ok(worstTilt < 0.01, `a shard is still ${worstTilt.toFixed(3)}° off flat after 35 s`);
  assert.ok(worstW < 1e-3, `a shard is still turning at ${worstW.toFixed(5)} rad/s after 35 s`);
  assert.ok(Math.abs(worstLift - 1) < 1e-3, `a resting shard sits ${worstLift.toFixed(4)}× its half-thickness off the floor, expected 1`);
  console.log(`rest ok: ${halves.length * 4 * 2} drops at 60 and 30 fps all still by ${worstStill.toFixed(2)} s, worst residue ${worstTilt.toExponential(1)}° and ${worstW.toExponential(1)} rad/s, resting at ${worstLift.toFixed(4)}× half-thickness`);
}
