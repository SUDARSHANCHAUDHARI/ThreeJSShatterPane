# ThreeJSShatterPane

**Live demo:** https://shatterpane.three.sudarshantechlabs.com

![License: MIT](https://img.shields.io/badge/license-MIT-green) ![three.js r170](https://img.shields.io/badge/three.js-r170-black) ![WebGL](https://img.shields.io/badge/platform-WebGL-blue)

> A big, dusty pane of glass stands in an old room. Click it and it cracks from that point, then falls apart into glass shards that tumble, tip over and settle on the floor, rendered live with three.js.

ThreeJSShatterPane is a single-page WebGL piece. A 3 × 2 m glass sheet in a steel frame stands in a photographed abandoned tiled room, lit by low evening sun through its windows. Clicking the glass sends jagged cracks out from the hit point; a moment later the sheet breaks along those cracks, the pieces at the hit fly back, and the rest slumps to the floor. It is for anyone who has ever wanted to break a window without the cleanup.

## Screenshots

![ThreeJSShatterPane screenshot 1](screenshots/screenshot-1.jpg)
![ThreeJSShatterPane screenshot 2](screenshots/screenshot-2.jpg)
![ThreeJSShatterPane screenshot 3](screenshots/screenshot-3.jpg)
![ThreeJSShatterPane screenshot 4](screenshots/screenshot-4.jpg)
![ThreeJSShatterPane screenshot 5](screenshots/screenshot-5.jpg)

## Overview

The room is a real 360° photo, turned into a floor and walls with three.js's `GroundedSkybox`. The fracture is computed when you click: cracks run out from the hit point along jittered spokes and join up in broken rings, so pieces are small near the impact and long and splintery at the edges. Each piece is a real extruded glass shard with its own simple rigid-body physics against the floor. There is no model file, no npm install and no build step.

## Features

- A glass sheet with a slight green-grey tint, dust, fingerprints and wipe marks, a sharp reflection layer, and pale green edges.
- Real light: a 360° HDR photo of an abandoned tiled room with low evening sun in its windows lights the frame and is what the glass reflects and refracts. The frame and the shards cast long, soft shadows from the sunlit window.
- Click (or tap) anywhere on the glass to break it from that point. Enter breaks it from the keyboard.
- Jagged cracks that spread out from the hit, with uneven brightness, before the glass falls.
- Up to about 170 shards, cut exactly along the cracks, that tumble, bounce, tip over on their corners and slide to a stop.
- The camera looks down at the floor after the break.
- The **New pane** button or R puts the glass back.
- A hamburger button opens the settings: **Pieces** (Fewer or More), and sliders for **Force** and **Bounce**.
- Reduced-motion support: with `prefers-reduced-motion`, the cracks appear at once and the camera does not glide.
- A plain message instead of a blank screen when WebGL is not available.

## Usage

Open the page through any static file server (the room photo loads from the `textures/` folder):

```sh
git clone https://github.com/SUDARSHANCHAUDHARI/ThreeJSShatterPane.git
cd ThreeJSShatterPane
python3 -m http.server 8080
# open http://localhost:8080
```

Requirements: a current browser with WebGL 2 and an internet connection. three.js and the fonts load from a CDN.

## How It Works

- **Fracture.** `fracture` lays jittered spokes out from the hit point and jittered rings around it, spaced tighter near the impact. Only some ring arcs crack, so neighbouring cells merge into long splinters. Every crack is a jagged polyline shared exactly by the two shards on either side, and each shard is clipped to the pane with Sutherland–Hodgman (`clipRect`). The outer ring is placed far enough out that the shards always cover the whole pane.
- **Shards.** Each shard is an `ExtrudeGeometry` of its outline, 12 mm thick, with the glass material on its faces and the green edge material on its cut sides.
- **Physics.** Gravity, then an impulse at the floor contact: at the middle of every corner touching the floor, with restitution (Bounce), Coulomb friction, and a thin-plate moment of inertia. A shard that lands on a corner tips over; one that lands flat bounces straight up. Three substeps per frame keep contacts steady, and a slow shard is eased flat so it never balances on a corner.
- **The room.** The visible room is Poly Haven's 4096 × 2048 JPG of the "Abandoned Tiled Room" HDRI. A 360° photo only looks right from where it was taken, so the grounded skybox is centred on the camera and the camera stays at the photo's 1.6 m eye height.
- **Light.** The 1k HDR of the same room is the scene's environment, loaded with `RGBELoader`. It is stored as base64 text (`textures/abandoned_tiled_room_1k.hdr.b64.txt`) and decoded in the page into a blob. Exposure 2.4 with ACES tone mapping makes the frame and glass match the photo's own brightness. The one shadow light points from the brightest 0.05% of the HDR's pixels (the big sunlit window, 7° up) in their mean colour.

## Tech Stack

- [three.js](https://threejs.org/) r170, loaded as ES modules from jsDelivr through an import map
- `MeshPhysicalMaterial` with transmission, clearcoat and a canvas roughness map, `ExtrudeGeometry`, `GroundedSkybox`, `RGBELoader`, `ShadowMaterial`, a custom `ShaderMaterial` for the cracks
- WebGL 2 and GLSL
- HTML and CSS, no framework and no build step
- Fonts: Bricolage Grotesque and JetBrains Mono from Google Fonts
- Room and light: [Abandoned Tiled Room](https://polyhaven.com/a/abandoned_tiled_room) HDRI from [Poly Haven](https://polyhaven.com/) (CC0), as a 1k `.hdr` (base64 text) and a 4096 × 2048 JPG
- Node checks: three.js r170 (MIT), fetched into `checks/vendor/` and not committed

## Deployment

Served by the shared **threejs-sites** Cloudflare Worker at
**https://shatterpane.three.sudarshantechlabs.com**. A push to `main` does not deploy: after a change, redeploy from the `stl-edge` repo.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Build command | (empty, there is no build) |
| Build output directory | `/` |

`_headers` adds the security headers. There is no `_redirects`: it is one page with no routes.

**Visit counter.** `functions/api/visits.js` is a Cloudflare Pages Function at `/api/visits` (GET reads, POST adds one). The page counts one visit per browser per day and shows the total in the top-right corner — the bottom-right is taken by the Reset button. The count is stored in the shared D1 database `sudarshantechlabs-visits`, bound to the Pages project as `DB`, in the row `shatterpane`; the table creates itself. Without the binding, or on a local server, the counter simply stays hidden.

## License

MIT © 2026 Sudarshan Kishor Chaudhari (SudarshanTechLabs) — see [LICENSE](LICENSE). The room HDRI and photo in `textures/` come from Poly Haven under CC0. three.js is MIT licensed.

---

## About

I'm Sudarshan Kishor Chaudhari, a Senior Quality Engineer, Test Automation specialist, and AI systems builder based in Bangkok, Thailand.

I have 13+ years of experience in software quality engineering, working across SaaS, fintech, gaming, web, mobile, cloud, and digital signage platforms. My background combines hands-on test automation with QA leadership, test strategy, CI/CD, release quality, production investigation, and cross-platform validation.

Alongside my professional QA career, I run [SudarshanTechLabs](https://sudarshantechlabs.com/), my independent engineering and product lab where I design, build, test, and ship software across Android, web, AI, cybersecurity, developer tooling, and cross-platform applications.

### What I work on

- ⚙️ **Quality Engineering & Test Automation** — Playwright, Selenium, Cypress, Appium, API testing, automation frameworks, end-to-end testing, CI/CD, release gates, GitHub Actions, risk-based testing, and production validation
- 🤖 **AI Systems & Automation** — AI agents, multi-agent orchestration, MCP servers, AI-assisted QA, prompt tooling, developer workflows, automation systems, and Claude Code plugins
- 📱 **Mobile & Cross-Platform Applications** — Android applications built with Kotlin and Jetpack Compose, Google Play releases, automated build and publishing pipelines, and cross-platform development spanning iOS, web, Windows, and macOS
- 🌐 **Web Applications & Platforms** — Full-stack applications using Next.js, TypeScript, Firebase, Cloudflare, REST APIs, and modern web infrastructure
- 🛠️ **Developer Tooling & CLI Engineering** — Rust, Python, TypeScript, CLI utilities, multi-repository tooling, build automation, release tooling, and engineering productivity systems
- 🛡️ **Cybersecurity & Observability** — Threat detection, log analysis, security auditing, vulnerability assessment, monitoring, and security-focused developer tools
- 📺 **Digital Signage & Device Platforms** — Content validation, playback testing, device compatibility, production investigation, monitoring, and QA across diverse hardware and operating-system environments

My work sits at the intersection of quality engineering, automation, AI, and software development. I approach products with a QA mindset from the beginning: understanding failure modes, designing for testability, automating repetitive work, and building release confidence into the engineering process.

Through SudarshanTechLabs, I also build products and tools from idea to production, covering architecture, development, testing, CI/CD, release automation, monitoring, and ongoing maintenance.

🌐 [sudarshantechlabs.com](https://sudarshantechlabs.com/) · 💼 [LinkedIn](https://linkedin.com/in/sudarshan-chaudhari) · 🐙 [GitHub](https://github.com/SUDARSHANCHAUDHARI) · ✉️ [sunny.sudarshan@gmail.com](mailto:sunny.sudarshan@gmail.com)
