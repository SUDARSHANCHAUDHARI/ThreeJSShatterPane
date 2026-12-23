# ThreeJSShatterPane Repository Instructions

## Scope

ThreeJSShatterPane is a single static page, `index.html`, plus the room's HDR (as base64 text) and photo in `textures/`, with no build step. Node checks live in `checks/`. Its runtime is three.js r170 (ES modules from jsDelivr through an import map, pinned to an exact version) and Google Fonts. Do not add a framework, bundler, physics library, backend or analytics unless the project owner explicitly asks.

## Behavior contracts

- `fracture` must tile the pane exactly: the shard areas sum to the pane area, every vertex lies inside the pane, and no shard crosses itself. `fracture-check.mjs` reads `PANE_W` and `PANE_H` out of the page; never hard-code a pane size there, as it once did (2.4 × 1.5 while the page was 3.0 × 2.0), because then it proves the tiling for a size that does not exist.
- The glass material is `FrontSide`, and must not set `transparent`. r170's transmission pass splits on `side === DoubleSide` alone and renders every such object a second time as `BackSide` with `needsUpdate = true`; the main pass has a similar double-draw branch that also needs `transparent === true`. Both users of this material are closed solids — the shards are `ExtrudeGeometry` with `PANE_D` depth, the intact pane a `BoxGeometry` — so a back face is never visible.
- `sun.shadow.normalBias` is derived as one shadow texel, `SHADOW_SPAN / mapSize.x`. It must not be a typed constant: normalBias slides a contact shadow along the floor by `normalBias / tan(elevation)`, and `SUN` is only 7.26° up, so the old flat 0.02 started every shadow 0.157 away from its shard — 13× the glass thickness.
- Cracks are jagged polylines shared by the shards on both sides; short cracks near the hit and the outer ring stay straight.
- Floor contact applies its impulse at the middle of all corners touching the floor: a flat landing rebounds to bounce² × the drop height, and a corner landing tips over and ends flat.
- After that impulse, up to three more passes push at every corner still coming down through the floor, with no bounce, until none is. One impulse at one averaged point leaves a thin plate rocking corner to corner for ever.
- A contact slower than `REST_SPEED` (0.25 m/s) does not bounce at all, whatever the bounce setting. A shard already on the floor meets it again at about one substep of gravity, and bouncing that back is free energy. Shards must come to rest and stay there at both substeps the page can use, 1/180 s and 1/90 s.
- The grounded skybox is centred on the camera, and the camera stays at `EYE` (1.6 m) height, or the room photo bends.
- The room loads from `textures/` by relative path; keep it next to `index.html`. `textures/abandoned_tiled_room_4k.jpg` is the visible room. `textures/abandoned_tiled_room_1k.hdr.b64.txt` is the Poly Haven 1k `.hdr` as base64 text: the page fetches it, decodes it to a blob and loads it with `RGBELoader` as `scene.environment` (equirectangular). It must decode byte for byte to Poly Haven's `abandoned_tiled_room_1k.hdr`.
- The environment HDR is the only image-based light; do not bring back `RoomEnvironment` or the old 8-bit photo as the environment. Exposure stays 2.4 with ACES tone mapping, and the shadow light points from the brightest 0.05% of the HDR's pixels (`SUN`, found by `checks/hdr-check.mjs`).
- Shadow softness comes from `PCFSoftShadowMap`'s own fixed one-texel kernel. Do not set `shadow.radius` on the sun: r170 ignores it under that filter. Softening the shadows means changing `shadowMap.type`, which changes the approved look.
- The hamburger button opens and closes the settings with correct `aria-expanded`.
- `prefers-reduced-motion` shows the cracks at once and stops the camera glide.
- When WebGL is unavailable, the page shows the `#nogl` message instead of a blank screen.
- The owner approved the current look on 2026-11-11. Change it only when asked, one part at a time.

## Deployment and visit counter

The site is served by the shared `threejs-sites` Cloudflare Worker, deployed from the `stl-edge` repository. The Worker answers `/api/visits` and holds the D1 binding `DB` (database `sudarshantechlabs-visits`); this page counts in the row `shatterpane`. `functions/api/visits.js` is the older Cloudflare Pages version of the endpoint, kept but not deployed: changing it does not change the live site.

## Verification

Syntax-check the module script before committing:

```sh
awk '/<script type="module">/{f=1;next}/<\/script>/{f=0}f' index.html > /tmp/shatterpane-check.mjs && node --check /tmp/shatterpane-check.mjs
```

The Node checks in `checks/` cut the page's own functions out of `index.html` and run them against real three.js r170. Run everything below from `checks/`. First fetch the vendor files into `checks/vendor/` (ignored by Git):

```sh
curl --create-dirs -fsSLo vendor/three.module.js https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js
curl -fsSL https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/RGBELoader.js | sed "s#from 'three'#from './three.module.js'#" > vendor/RGBELoader.js
curl --create-dirs -fsSLo vendor/abandoned_tiled_room_1k.hdr https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/abandoned_tiled_room_1k.hdr
```

Then run each check and its control:

```sh
node fracture-check.mjs ../index.html                 # exit 0: shards tile the pane (area 3.6), in bounds, none crosses itself
node fracture-check.mjs ../index.html --control       # exit 1: clipping turned off
node physics-check.mjs ../index.html                  # exit 0: flat drop rebounds to about 0.25 m; corner landing ends flat and still; 40 drops of five sizes come to rest at 1/180 s and 1/90 s
node physics-check.mjs ../index.html --control        # exit 1: contact impulse sign flipped
node physics-check.mjs ../index.html --control-rest   # exit 1: the single averaged impulse and the always-on bounce put back, so the small shards rock for ever
node hdr-check.mjs ../textures/abandoned_tiled_room_1k.hdr.b64.txt vendor/abandoned_tiled_room_1k.hdr   # exit 0: byte-identical decode; prints the sun direction
node side-check.mjs                                   # exit 0: glass is FrontSide, r170's two DoubleSide branches are unchanged, the shard extrusion is watertight
node side-check.mjs --control                         # exit 1: DoubleSide, so the transmission pass draws every shard twice
node shadow-check.mjs                                 # exit 0: normalBias is one shadow texel, so contact shadows sit 3.8x the glass thickness away
node shadow-check.mjs --control                       # exit 1: the old flat 0.02 puts them 13.1x away
```

Note for anyone running these in `zsh`: it does not word-split an unquoted `$var`, so looping with
`for c in "side-check.mjs --control"; do node $c; done` passes the whole string as one filename and
every check appears to fail. Pass the arguments properly or run them one per line.

Run the fracture check when `fracture` or `clipRect` changes, the physics check when `contact` or `stepShards` changes, and the HDR check when the texture changes or `SUN` is re-derived.

A shader or WebGL error does not show up in these checks. It only appears in the browser console, so serve the folder (`python3 -m http.server -b 127.0.0.1`) and ask the owner to confirm the render. The bind address is not optional: `http.server` listens on every interface by default and serves dot-directories, so without it anyone on the same network can read the whole repository folder, generated local state and caches included. Do not use browser automation, screenshots, recordings or traces unless the project owner explicitly authorizes that exact action in the current request.

## Repository safety

- Use `SUDARSHANCHAUDHARI <sunny.sudarshan@gmail.com>` for Git operations.
- Stage files explicitly; do not use `git add .`.
- Never commit `.env*`, credentials, private keys, host-local state, or generated caches.
- This repository is **public**: the project owner approved public visibility on 2026-12-04. Everything committed here is world-readable, so never add anything that should not be.
- Do not add GitHub Actions workflows.

## Open code-review findings (2026-11-12)

Found by reading the code on 2026-11-12. All items are struck through: fixed on 2026-12-04, with the fixes confirmed still present in the code on 2026-12-23. None has been confirmed on screen by the owner. Fix only what he confirms on screen. "Verified" means checked in the code and r170 source; the rest are reviewer findings or suspicions not yet seen in a browser.

- ~~Flicker, medium: shards never come to rest. Gravity and a bounce impulse run every substep with no sleep state; a reviewer simulation shows small shards wobbling 0.2-2.7 degrees forever at 60 fps, all sizes at 30 fps. `physics-check.mjs` steps at 1/180 s and hides it.~~ **Fixed 2026-12-04.** Reproduced first, and worse than recorded: 6.3° of tilt and 8.6 rad/s still going after 40 s at 60 fps, 16.4° and 23.6 rad/s at 30 fps, shards hovering up to twice their half-thickness off the floor. The cause was not the missing sleep state but the single averaged impulse, which makes a thin plate rock corner to corner; resting passes and the `REST_SPEED` cut-off settle every size at both substeps, so no sleep state was needed. Covered by check 3 in `checks/physics-check.mjs`, with `--control-rest`.
- ~~Medium: shards share one DoubleSide transmissive material, so r170 rebuilds it and draws each shard twice every frame on desktop.~~ **Fixed 2026-12-04**, and the finding was half right. The transmission pass (`transmissiveObjects` loop) does split on `side === DoubleSide` alone and re-renders every shard as `BackSide` with `needsUpdate = true`. The **main** pass does not: that branch also requires `material.transparent === true`, and this material never set it, so there was one extra draw per shard per frame, not two. The material is now `FrontSide`, which is correct because the shards are closed extrusions. Covered by `checks/side-check.mjs`, which pins both r170 branches and proves the extrusion is watertight.
- ~~Low: `normalBias 0.02` with a 7 degree light cuts contact shadows short; `fracture-check.mjs` tests a 2.4x1.5 pane but the page uses 3.0x2.0.~~ **Fixed 2026-12-04.** Quantified: `SUN` is 7.26° up, so 0.02 slid each contact shadow 0.157 along the floor, 13.1× the glass thickness. `normalBias` is now derived as one shadow texel (0.00586), which brings it to 0.046, or 3.8×. It cannot reach zero while the sun is this low, and `SUN` comes from the HDR's brightest pixels. `fracture-check.mjs` now reads the pane size from the page and reports 6.00, not 3.6. Covered by `checks/shadow-check.mjs`.
- ~~Low (verified): `shadow.radius` does nothing with `PCFSoftShadowMap` in r170; the soft branch never reads `shadowRadius`.~~ **Fixed 2026-12-04.** Confirmed in the r170 shader: `getShadow`'s `SHADOWMAP_TYPE_PCF_SOFT` branch uses a bare `texelSize` and never reads `shadowRadius`, which appears only in the `SHADOWMAP_TYPE_PCF` branch. The dead line was deleted and a comment left in its place.
- ~~Low: `RGBELoader().load` has no onError, so a failed HDR shows no message and the blob URL is never revoked.~~ **Fixed 2026-12-04.** `load` has an onError that revokes the blob URL and logs; the surrounding `fetch().catch` cannot see a loader failure.
