---
name: HEAVEN 3D Site Reference
description: Rebuild, extend, or debug the HEAVEN volunteer website's full-screen interactive 3D experience, cinematic scroll, floating section rail, anchored 3D models, admin 3D touches, and its form/admin/email constraints. Use for work in this repository on public/, docs/, admin, or the 3D interaction system.
---

# HEAVEN 3D Site Reference

This is the working memory for the **full immersive 3D remake** of the HEAVEN public site. The current build is commit `4ea4d82` (`Remake HEAVEN as an interactive 3D world with cinematic scroll and admin depth`).

Before changing anything, read:

1. `references/architecture.md` — file map, rendering model, and constraints.
2. `references/interaction-contract.md` — every public/admin interaction that must keep working.
3. `references/video-reference.md` — the attached phone recording and what it is for.
4. `references/qa-deploy.md` — syntax, parity, browser QA, deploy, and live checks.

## Golden rules

- This is a **whole-site 3D world**, not a hero-only effect. Do not reintroduce the removed `three-hero.js` approach.
- Keep the section order: **Hero → Our Heart → What We Do → Ways to Help → How It Works → Questions → Join**.
- Keep GitHub Pages + Google Apps Script + Google Sheet hosting. No new backend.
- Keep the public volunteer form open and the admin password-protected.
- Do not change `server.js` or `apps-script/Code.gs` for UI/3D work.
- Do not change auth, data, status actions, resend-email logic, email templates, or tracking fields.
- Keep the WhatsApp support link pointing to `01223572301`.
- No share buttons.
- `public/` and `docs/` must stay byte-identical for every site file.
- Use only the vendored Three.js module at `vendor/three.module.min.js`. No CDN.

## Fast map

| Concern | Source of truth |
| --- | --- |
| Public markup | `public/index.html` → mirrored to `docs/index.html` |
| Public styling | `public/styles.css` → `docs/styles.css` |
| Public behavior | `public/script.js` → `docs/script.js` |
| 3D world | `public/heaven-world.js` → `docs/heaven-world.js` |
| Eased scroll | `public/scroll-engine.js` → `docs/scroll-engine.js` |
| Admin markup/style/behavior | `public/admin.html`, `public/admin.css`, `public/admin.js` → `docs/` |
| Admin 3D | `public/admin-3d.js` → `docs/admin-3d.js` |
| Vendor Three.js | `public/vendor/three.module.min.js`, `docs/vendor/three.module.min.js` |
| Apps Script backend | `apps-script/Code.gs` (do not edit for UI work) |
| Local server | `server.js` (do not edit for UI work) |

## Change loop

1. Read the reference files above.
2. Edit `public/*` first.
3. Mirror the exact files to `docs/*`.
4. Run syntax and `git diff --check`.
5. Run browser QA at `1440`, `1024`, `768`, `390`, and `320`.
6. Commit and push.
7. Wait for GitHub Pages propagation, then verify live files.
8. Tell the user to hard-refresh once.

## Backend health checks

Use GET for ping, POST for list:

```powershell
$api = "https://script.google.com/macros/s/AKfycbyabo-13drlXYP1kPxgslMr4Frv_FLUrCIrFPMJ1f0UdKD8Qia-3xEewr049XkqvBpMTQ/exec"
Invoke-RestMethod "$api?action=ping"                         # { ok:true, service:"HEAVEN" }
$body = '{"action":"list"}'
Invoke-WebRequest $api -Method Post -Headers @{ "Content-Type" = "text/plain;charset=utf-8" } -Body $body -UseBasicParsing
```

A POST `ping` returns `Unknown action`; that is expected because `ping` is a GET action in `Code.gs`. Use `list` as the POST health check.

## Voice to use with the user

- Say “done”, not “I think it should work”.
- Report concrete breakpoints and checks that passed.
- Mention hard-refresh after deployment.
- Do not claim backend redeploy was needed for public/admin UI-only work.
