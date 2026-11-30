# QA and deployment playbook

## 1. Syntax and diff

Run from the repo root:

```powershell
node --check public\script.js
node --check public\admin.js
Get-Content -Raw public\heaven-world.js | node --input-type=module --check
Get-Content -Raw public\scroll-engine.js | node --input-type=module --check
Get-Content -Raw public\admin-3d.js | node --input-type=module --check
git diff --check
```

Autocrlf warnings are normal; actual whitespace errors are not.

## 2. Public ↔ docs parity

```powershell
$files = @(
  'index.html','styles.css','script.js',
  'admin.html','admin.css','admin.js',
  'heaven-world.js','scroll-engine.js','admin-3d.js'
)
foreach ($f in $files) {
  $a = (Get-FileHash "public\$f" -Algorithm SHA256).Hash
  $b = (Get-FileHash "docs\$f" -Algorithm SHA256).Hash
  "$f => $($a -eq $b)"
}
```

All lines must be `True`. Also confirm `three-hero.js` is absent from both folders.

## 3. Local server

```powershell
$env:PORT=3001
node server.js
```

Stop the saved background process when QA is finished.

## 4. Browser QA matrix

Check at `1440×900`, `1024×768`, `768×1024`, `390×844`, and `320×700`.

Public assertions:

- `#world-canvas` has `.is-ready` and contains a canvas (or `.is-fallback` under reduced motion).
- Canvas backing store matches viewport with DPR cap.
- `canvas.toDataURL('image/png')` is non-empty, proving WebGL drew something.
- `[data-model]` count is `18`.
- `.orbit-rail a` count is `7`; active rail link follows the section at viewport midpoint.
- `document.documentElement.scrollWidth - clientWidth === 0`.
- Desktop wheel changes `window.scrollY`; anchor clicks ease to the target.
- Empty form submit produces inline field errors.
- FAQ click toggles `.open` and `hidden`.
- Mobile menu toggles `.open` and `aria-expanded`.
- Support FAB href still contains `wa.me/201223572301`.
- No console errors.

Admin assertions:

- Login panel visible, dashboard hidden.
- Login with the existing password unlocks `5` stats and application cards.
- `#admin-orb-stage` contains a canvas at normal motion; reduced motion shows CSS fallback with no canvas.
- Orb drag/tilt works.
- Search, status filter, sort, drawer, and lock work.
- `#connection-ring` and `#apps-scroll-rail` exist.
- No horizontal overflow and no console errors at `1440`, `768`, and `390`.
- Do not click real resend/status actions unless explicitly asked.

## 5. Commit and deploy

```powershell
git add -A
git commit -m "Your HEAVEN change description"
git push origin main
```

GitHub Pages may keep serving cached files briefly. Wait about `45 s`, then verify live files:

```powershell
$v = "?v=new-build-id"
$base = "https://eyad123-321.github.io/heaven-volunteer-site/"
foreach ($f in @("index.html","styles.css","script.js","heaven-world.js","scroll-engine.js","admin.html","admin-3d.js","vendor/three.module.min.js")) {
  try {
    $r = Invoke-WebRequest -Uri ($base + $f + $v) -UseBasicParsing -TimeoutSec 60
    "$f=$($r.StatusCode):$($r.RawContentLength)"
  } catch { "$f=ERR" }
}
```

Check live markup contains `world-canvas`, `orbit-rail`, `admin-orb-stage`, and live CSS contains `.world-canvas.is-ready`.

## 6. Live URLs

- Site: `https://eyad123-321.github.io/heaven-volunteer-site/`
- Admin: `https://eyad123-321.github.io/heaven-volunteer-site/admin.html`
- Apps Script: `https://script.google.com/macros/s/AKfycbyabo-13drlXYP1kPxgslMr4Frv_FLUrCIrFPMJ1f0UdKD8Qia-3xEewr049XkqvBpMTQ/exec`

Tell the user to hard-refresh (`Ctrl+F5` / pull-to-refresh) after deployment so old cached CSS/JS is replaced.
