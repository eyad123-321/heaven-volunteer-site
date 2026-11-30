# Architecture

## Hosting and sources

GitHub Pages serves `docs/`. `public/` is the editable source of truth and must be mirrored exactly into `docs/`. The local `server.js` serves `public/` and proxies to the same Apps Script endpoint.

Never edit `server.js` or `apps-script/Code.gs` for UI/3D work. The backend already handles `submit`, `setStatus`, `resendEmail`, `list`, `config`, and `ping`.

## Public 3D world

`public/heaven-world.js` exports `initWorld(host)`.

- Hosts: `#world-canvas` (background, fixed, `z-index: 0`) and `#world-models` (foreground, fixed, `z-index: 3`, below the rail/header/FAB). Both are `pointer-events: none`.
- Two render layers from one persistent world: `bgScene` holds particles/auroras; `modelScene` holds every `[data-model]` group. This keeps models visible and sharp above the translucent glass text boards while particles stay behind the story.
- Renderers: local Three.js module from `vendor/three.module.min.js`; alpha, no clear color, ACES tone mapping, SRGB output. Background DPR capped at `1.25`/`1.5`; model layer uses DPR `2` with antialiasing enabled for crisp small symbols.
- Camera: orthographic in **pixel space** (`left=-w/2`, `right=w/2`, `top=h/2`, `bottom=-h/2`, `z=1000`). This lets DOM rectangles map directly to 3D positions.
- Scene: ambient + directional + navy/gold/blue point lights.
- Background group: two additive particle fields plus three additive glow sprites, slowly rotated and shifted by pointer and scroll progress.
- Anchors: every `[data-model]` element becomes a 3D group. `data-model` selects the factory; `data-scale` sets pixel-ish scale; `data-interactive="true"` enables pulse/focus behavior.
- Factories: `core`, `heart`, `heartSmall`, `cross`, `spark`, `helix`, `seed`, `balloon`, `compass`, `step`, `halo`, `shield`, `rings`, `orbit`.
- Shared geometry/materials are tracked in a `disposables` set and disposed on `pagehide`.
- Each animation frame calls `updateAnchors()`: `getBoundingClientRect()` maps each DOM anchor to camera coordinates, hides offscreen groups, and then applies pointer parallax, focus scaling, pulse decay, and slow group rotation.
- `pointerdown` pulses the nearest visible interactive anchor.
- Scroll progress comes from a lerped `window.scrollY` value and affects background drift and core rotation.
- Phones are enabled, not disabled: background DPR capped at `1.25` for coarse pointers and `1.5` otherwise, with reduced particle counts. The model layer always renders at DPR `2` with antialiasing.
- Orbits are tilted ellipses with per-frame damped `position.lerp()`; models also breathe and bob on slow sine waves. All easing is frame-rate independent.
- `prefers-reduced-motion` or missing WebGL adds `.is-fallback` to both hosts and skips WebGL. `webglcontextlost` on either renderer also switches to fallback.

Do not split this into per-section canvases. One persistent world with two fixed render layers is the design.

## CSS layer

`public/styles.css` contains the immersive override block after the original styles.

- `html, body` use layered navy/blue/gold radial gradients on `#061629`.
- `main`, `.site-footer`, and `.container` sit above the canvas.
- `.world-canvas` fades in with `.is-ready`; `.is-fallback` shows a CSS gradient and hides the canvas.
- `.orbit-rail` is fixed left on desktop and becomes a horizontal bottom bar at `max-width: 760px`.
- `.support-fab` moves above the mobile rail.
- `.model-anchor` is invisible (`pointer-events: none`) and only supplies a rectangle to the 3D world.
- Cards use translucent navy glass (`rgba(9, 32, 59, 0.52)`), thin white borders, blur, and the existing shadow. Aurora ambience uses soft radial gradients with transform-only drift; avoid animated `filter: blur()` on large elements.
- Old `.hero-3d` CSS and `three-hero.js` were removed. Do not restore them.

## Scroll engine

`public/scroll-engine.js` exports `initSmoothScroll()`.

- Adds `html.is-smooth` and disables native smooth behavior.
- Desktop/trackpad `wheel` is prevented and folded into a eased target: `targetY += deltaY * factor * 0.92`, then `window.scrollTo(0, current + diff * 0.115)`.
- Same-page anchor clicks are intercepted, eased to the section top minus header height + 12px, and update the hash with `replaceState`.
- Escape hatches: `input`, `textarea`, `select`, `[contenteditable="true"]`, `.no-smooth-scroll`, modifier keys, default-prevented events.
- Touch scrolling remains native; the 3D world still reacts to scroll position.
- Reduced motion opts out completely.

## Public behavior script

`public/script.js` handles:

- Header `.scrolled` class and `#scroll-progress` width.
- Mobile menu toggle with `aria-expanded`, body scroll lock, outside click, Escape, and resize close.
- Floating rail active state: section whose rectangle is nearest the viewport midpoint wins.
- `.reveal` IntersectionObserver and `.counter` count-up.
- Lazy world boot after `load`, importing `heaven-world.js`.
- Immediate `scroll-engine.js` import.
- FAQ accordion: `.faq-q` toggles `aria-expanded`, `.faq-item.open`, and `.faq-panel.hidden`.
- Volunteer form validation, localStorage pending queue, Apps Script submit, success state, WhatsApp notify, retry, and send-another.

## Admin 3D layer

`public/admin-3d.js` is lazy-loaded from `admin.js` after `load`.

- `#admin-orb-stage` gets a low-poly navy core, gold edges, blue light, thin rings, and sparse particles.
- Pointer/touch drag tilts the orb; IntersectionObserver pauses it when hidden.
- `.stat`, `.app-card`, and drawer `.detail-card` get subtle rotateX/rotateY and press scale.
- `#connection-ring` shows pending/accepted/rejected ratio as a conic gradient.
- `#apps-scroll-rail` + `#apps-scroll-thumb` track applications list scroll.
- Reduced motion and WebGL failure keep the CSS orb fallback.
- Auth, data fetching, status changes, resend actions, CSV export, and email logic remain in `admin.js` and are untouched.

## Known pitfalls

- A hero-only 3D canvas is obsolete; the world must cover the whole document.
- Do not use CDN Three.js; the vendored file is required for offline/GitHub Pages reliability.
- `ping` is a GET action; POST `ping` returning `Unknown action` is expected.
- The floating rail must stay visible and tappable on phones; do not hide it behind the WhatsApp button.
- `[hidden]` needs `display: none !important` in admin CSS because older display rules override the attribute.
- All `public/*` edits must be copied to `docs/*` before commit or the live site will not change.
