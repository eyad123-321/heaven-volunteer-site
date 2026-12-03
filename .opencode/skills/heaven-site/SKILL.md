---
name: HEAVEN Site Reference
description: Current operating map for the HEAVEN volunteer website. Use for work on public/, docs/, admin, registration, Event Mode, ratings, the Apps Script + Sheet backend, the local Express/SQLite backend, deployment, or QA. This supersedes the historical 3D build notes.
---

# HEAVEN Site Reference

**Current build:** liquid-glass transformation, commit `878b023`, verified 3 December 2026.

Before a substantial change, read:

1. `DELIVERY_NOTES.md` — what changed, deployment, test results, limitations.
2. `docs/HEAVEN_TRANSFORMATION_PLAN.md` — the approved scope and section order.
3. The three workflow skills: `liquid-glass-ui`, `intelligent-web-engineering`, `project-map-fast-execution`.

## Fast map

| Concern | Source of truth |
| --- | --- |
| Public markup | `public/index.html` → mirrored to `docs/index.html` |
| Public styling | `public/styles.css` → `docs/styles.css` |
| Public orchestration | `public/script.js` → `docs/script.js` |
| Five-stage hero | `public/story-engine.js` → `docs/story-engine.js` |
| Background ambience | `public/background-engine.js` |
| Pointer/light interaction | `public/interaction-engine.js` |
| Anchor scrolling | `public/scroll-engine.js` |
| Rating prompt | `public/rating-engine.js` |
| Admin markup/style/behavior | `public/admin.html`, `public/admin.css`, `public/admin.js` |
| API URL | `public/config.js` → mirrored to `docs/config.js` |
| Live backend | `apps-script/Code.gs` + Google Sheet |
| Local backend | `server.js` + SQLite (`data/heaven.db`) |
| Legal pages | `public/privacy.html`, `public/terms.html`, `public/legal.css` |
| SEO | `public/sitemap.xml`, `public/robots.txt`, canonical/OG tags in HTML |

Legacy, no longer loaded by the current site: `public/heaven-world.js`, `public/admin-3d.js`, `public/intro-engine.js`. Do not restore them unless the user explicitly asks for the old 3D build.

## Invariants

- `public/` is the editable source of truth. Every public file must be byte-identical in `docs/` before commit.
- Preserve `docs/.nojekyll` and the docs-only `docs/HEAVEN_TRANSFORMATION_PLAN.md`.
- Keep GitHub Pages (`docs/`) + Google Apps Script + Google Sheet hosting. `server.js` remains the alternative local backend.
- Preserve every existing registration question, validation rule, submission path, admin action and historical record.
- Backend changes are append-only. Never rewrite or delete existing applications to make a schema change easier.
- Event Mode is a persistent backend setting. OFF hides the optional event section publicly but never deletes historical answers.
- Ratings are anonymous, stored separately, and keyed by a same-browser `clientId`.
- No invented statistics, testimonials, contacts, social links or dead controls. The only contact route is the approved general WhatsApp URL.
- Keep the existing visual language: navy/ivory/champagne, liquid-glass surfaces, restrained motion, reduced-motion fallbacks.
- Never put secrets in `config.js` or any public file; privileged checks belong on the backend.
- No analytics, sharing widgets or unapproved integrations.
- No framework migration. The `3d-liquid-ui` skill's React/Next.js/Tailwind/react-three-fiber stack does not apply here; take its material, shader, performance and contrast principles and implement them in the existing plain HTML/CSS/JS. Three.js is vendored at `public/vendor/three.module.min.js` if a 3D scene is genuinely wanted, but the current build does not load it.

## Registration and Event Mode

The form is one DOM form with five hidden steps: details → time/contact → experience → idea → review/send. Steps are hidden, never removed, so answers survive navigation.

- Required fields and original validation remain in `public/script.js` and must not be weakened.
- Event participation is the last optional section and appears only when Event Mode is ON.
- Event interest travels in dedicated fields (`eventParticipationChoice`, `eventId`, `eventInterest`, `eventAvailability`, `eventResponseDetails`), not by replacing legacy answers.
- Richer answers continue to travel in `more` so old rows and parsers keep working.
- Accepted/rejected status, acceptance email, resend email and WhatsApp notification behavior must stay intact.

## Data model

- SQLite `applications`: legacy columns plus `eventParticipationEnabled`, `eventParticipationChoice`, `eventId`, `eventInterest`, `eventAvailability`, `eventResponseDetails`, `adminNotes`.
- SQLite `settings`, `events`, `ratings`.
- Google Sheet tabs: `Applications`, `Settings`, `Events`, `Ratings`.
- Settings hold Event Mode and public copy/questions. Public config exposes only enabled mode, published events and public copy.

## Change loop

1. Read this map and the relevant source, not the whole repository.
2. Edit `public/*` first.
3. Mirror changed files to `docs/*`; verify SHA-256 parity.
4. Run syntax checks:
   ```powershell
   node --check public\script.js
   node --check public\admin.js
   node --check public\story-engine.js
   node --check public\rating-engine.js
   node --check public\background-engine.js
   node --check public\interaction-engine.js
   node --check public\scroll-engine.js
   node --check server.js
   ```
5. Browser QA at 320, 390, 768, 1024 and 1440 widths; check horizontal overflow, console errors, form steps, rating dialog, Event Mode and admin login.
6. Run Lighthouse on public home, admin login, privacy and terms.
7. Commit and push `main`; wait for Pages, then verify live files with a cache-busting query.
8. Tell the user to hard-refresh after deployment.

## Backend and deployment

- Live API: `https://script.google.com/macros/s/AKfycbyabo-13drlXYP1kPxgslMr4Frv_FLUrCIrFPMJ1f0UdKD8Qia-3xEewr049XkqvBpMTQ/exec`
- Local QA:
  ```powershell
  $env:PORT="3101"
  $env:ADMIN_PASSWORD="choose-a-strong-password"
  $env:DATA_DIR="C:\Users\eyadm\AppData\Local\Temp\opencode\heaven-qa"
  node server.js
  ```
- Point `public/config.js` at `""` for local QA, then restore the Apps Script URL before mirroring or committing.
- New Apps Script actions require redeploying a new web-app version and re-authorising. Until then, live Event Mode, content editing, ratings storage and full admin auth will not work.
- `ping` is a GET action; a POST `ping` returning `Unknown action` is expected. Use `list` as the POST health check.

## Known state and limitations

- Live public, admin login, privacy and terms score 100 accessibility / 100 best practices / 100 SEO.
- Local API integration suite passed 29/29.
- The live Apps Script is still the old deployment until the user redeploys `apps-script/Code.gs`.
- The new emblem is an optimised 800×800 JPEG at `public/assets/logo.jpg` and `public/logo.jpg`.
- `docs/HEAVEN_TRANSFORMATION_PLAN.md` is intentionally docs-only and publicly reachable.

## Voice

Report what was actually run and what passed. Do not claim a backend redeploy or a live backend feature works when only local code was tested. Keep the final answer short: result, key decisions, verification, remaining manual step.
