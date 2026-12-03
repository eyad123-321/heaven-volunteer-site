# HEAVEN — transformation delivery notes

_Last updated: 3 December 2026_

This document describes what changed, how the pieces fit together, how the work was tested, what still needs a manual deployment step, and how to run the site locally.

---

## 1. What changed

| Area | Change |
| --- | --- |
| Public site | Rebuilt story layout, five-stage scroll-driven hero, liquid-glass surfaces, new navigation and a redesigned multi-step application. |
| Event Mode | Backend-controlled master switch. Optional event participation is now the **last** part of the application. |
| Admin | New dashboard shell with Overview, Registrations, Event Mode, Events & Initiatives, Community Management, Website Content, Visitor Ratings, Settings and Admin Account. |
| Backend | Append-only database/Sheet changes for event interest, private notes, settings, events and ratings. |
| Brand | New HEAVEN community emblem installed; navy/ivory/champagne palette retained. |
| Legal/SEO | Privacy notice, terms & safeguarding, sitemap, robots and canonical/Open Graph metadata. |
| UI finish | Liquid-glass panels, translucent header/sidebar, soft highlights, hover sheen, reduced-motion fallbacks, phone/desktop overflow fixes. |

---

## 2. Public pages and sections

**Home — `index.html`**

1. **Hero** — five pinned story stages: Beginning → Discover Yourself → Find Your Place → Make an Impact → Enter Heaven. Continuous scroll-linked progress, reverses on scroll up, pointer-responsive light, stage dots/keyboard controls, mobile layout, reduced-motion fallback.
2. **Philosophy** — who HEAVEN is and the values behind the community.
3. **Who We Are** — story, visual emblem and the non-clinical framing of hospital companionship.
4. **Who Belongs Here** — community archetypes.
5. **What Happens When You Join** — journey/timeline.
6. **Opportunities** — real growth paths.
7. **Community Impact** — promises and pillars, without invented statistics.
8. **Events & Initiatives** — backend-driven feature, published initiatives and a real empty state.
9. **Final CTA + Application** — five-step form and optional event participation at the end.
10. **Footer** — navigation, legal links, rating entry point and the general WhatsApp help link.

Navigation: Home · About Us · Our Community · Opportunities · Events/Initiatives · Join Heaven.

**Other public pages**

- `privacy.html` — what is collected, why, who can see it, retention and choices.
- `terms.html` — plain-language terms, safeguarding and non-clinical notice.
- `sitemap.xml`, `robots.txt` (admin is disallowed).

The general help link is only:
`https://wa.me/201223572301?text=Hello%20HEAVEN%20team%2C%20I%20have%20a%20question%20and%20would%20like%20some%20help.`

---

## 3. Registration workflow

One form stays in the DOM; steps are only hidden, so answers are never lost.

1. **Your details** — full name, phone number, age, email, city/area.
2. **Time & contact** — availability and preferred contact method.
3. **Experience** — previous volunteering, details, skills.
4. **Your idea** — the contribution the applicant wants to grow.
5. **Review & send** — review summary, event section (only when Event Mode is ON), consent and submit.

Validation runs per step, blocks forward movement with inline errors, and focuses the first problem. Draft/pending submissions can be retried after a network failure. The form still uses the existing submission path and the same application questions as before; richer answers continue to travel in the `more` field so existing rows and parsers keep working.

Accepted/rejected status, acceptance email, resend email and WhatsApp notification behaviour are preserved.

---

## 4. Event Mode

- Master toggle: **Enable Event Participation** in Admin → Event Mode.
- **ON**: the optional event section appears at the end of the application and on the public events section; interested applicants are listed for the team.
- **OFF**: the section is hidden from the public form. Existing answers are **never deleted or overwritten**; they remain visible in Registrations and Event Mode.
- Event interest is stored in separate fields (`eventParticipationChoice`, `eventId`, `eventInterest`, `eventAvailability`, `eventResponseDetails`), not by replacing answers.
- Admin can edit Event Mode title, description, introduction and questions.
- Events & Initiatives supports draft/published initiatives, create/edit/delete, locations, dates, descriptions and optional images. Deleting an event removes only the event row; applications are untouched.
- The data model is ready for multiple future events; the public feature currently presents the hospital initiative and published event cards.

---

## 5. Admin redesign

| View | Purpose |
| --- | --- |
| Overview | Real KPI counts, 14-day registration trend, Event Mode status, recent registrations and latest ratings. |
| Registrations | Search, status/event filters, pagination, full detail drawer, private notes, accept/reject, resend email, CSV export. |
| Event Mode | Master switch, editable public copy/questions, interested-applicant list. |
| Events & Initiatives | Create, edit, publish/unpublish and delete initiatives. |
| Community Management | Accepted volunteers and contact actions. |
| Website Content | Edit public Event Mode copy without touching code. |
| Visitor Ratings | Average, distribution and anonymous written ideas. |
| Settings | Backend/connection and workspace information. |
| Admin Account | Password rotation and session lock. |

All actions require the admin password. Destructive actions ask for confirmation, results appear as toasts, and every data view has loading, empty and error states. Controls are keyboard reachable and labelled; reduced motion is respected.

---

## 6. Database and Sheet migrations

All changes are **append-only**; existing records are never rewritten.

**SQLite (`data/heaven.db`, local backend)**

- `applications` new columns: `eventParticipationEnabled`, `eventParticipationChoice`, `eventId`, `eventInterest`, `eventAvailability`, `eventResponseDetails`, `adminNotes`.
- New tables: `settings`, `events`, `ratings` (plus indexes).
- Settings seed Event Mode off by default and store public copy/questions.
- Optional runtime admin-password override stored as a scrypt hash in `settings.adminPasswordHash`.
- Legacy `applications.json` import now tolerates a UTF-8 BOM.

**Google Sheets (Apps Script)**

- `Applications` headers extended with the same event/notes columns.
- New tabs: `Settings` and `Events`.
- Rating rows continue to use the `Ratings` tab with a same-browser `clientId` update rule.
- Event Mode/content are stored as JSON in `Settings`; the public config returns only the enabled mode, published events and public copy.

---

## 7. Configuration

**Local Express backend**

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | no | Server port (default `3000`). |
| `ADMIN_PASSWORD` | yes in production | Initial admin password. |
| `ADMIN_WHATSAPP_NUMBER` | no | Notification number (default already set). |
| `ADMIN_EMAIL` | no | Admin notification/from address. |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | for email | Gmail SMTP credentials. |
| `SITE_URL` | no | Absolute site URL used in emails. |
| `DATA_DIR` | no | SQLite/legacy JSON directory (default `./data`). |

**Apps Script Script Properties**

- `ADMIN_PASSWORD`
- `ADMIN_WHATSAPP_NUMBER`
- `ADMIN_EMAIL`
- `SHEET_ID` (optional; `setup()` creates/uses a sheet when omitted)

`public/config.js` points at the Apps Script web app. `docs/config.js` is mirrored from it. Do not put secrets in either file.

---

## 8. Design notes — liquid glass

- Translucent surfaces use layered white/champagne gradients, 1px light borders, inset top highlights and `backdrop-filter: blur() saturate()` over the existing starfield, ambient canvas and section gradients. The hero, background effects and scroll story were kept, not replaced.
- Dark sections switch to navy glass with champagne refraction.
- Hover sheen, gentle lift and focus rings are short and easing-based; all motion is disabled or reduced under `prefers-reduced-motion`.
- Mobile uses a lighter blur radius (16px public / 14px admin) to protect performance.
- New emblem: the supplied 1254×1254 PNG was optimised to an 800×800 JPEG (`assets/logo.jpg`, ~135 KB) and used everywhere the old logo appeared.

---

## 9. Test results

- **Local API integration:** 29/29 checks passed (health, auth, Event Mode default/on/off, submission with/without event answers, historical answers after OFF, notes, event create/publish/unpublish/delete without touching registrations, content, rating save/update/summary, password rotation).
- **Syntax:** `node --check` passed for `server.js`, `apps-script/Code.gs`, `script.js`, `admin.js`, `story-engine.js`, `rating-engine.js`, `scroll-engine.js`, `background-engine.js`, `interaction-engine.js`.
- **Lighthouse:** public home, privacy, terms and admin each scored **100 Accessibility / 100 Best Practices / 100 SEO** after the glass and logo changes.
- **Responsive:** no horizontal scrolling at 320, 360, 390, 414, 480, 768, 1024 or 1440 px on the public site; all nine admin views had no horizontal scroll at 320, 390 and 768 px.
- **Encoding:** public HTML now ships as clean UTF-8 without a BOM; titles, em dashes, stars/arrows, the ticker glyphs and the WhatsApp icon render correctly (checked in Chromium, no replacement characters).
- **Live deployment:** the pushed `docs/` build serves the new home, admin, privacy, terms, logo, sitemap and robots files from GitHub Pages; the live home Lighthouse run returns 100 Accessibility / 100 Best Practices / 100 SEO.
- **Functionality:** rating dialog opens with 5 stars default and closes with Escape; five-step form advances and blocks empty steps; Event Mode OFF hides the event section, ON shows it; event card glass renders; admin Event Mode save and initiative creation work against the local backend.
- **Parity:** every file in `public/` is byte-identical (SHA-256) to its `docs/` counterpart; `docs/.nojekyll` and the plan document are preserved.

---

## 10. Known limitations / manual step

1. **The live Apps Script deployment is still the old version.** It does not expose `publicConfig` and its old `list` action accepts the tested password. Until a new web-app version is deployed, live Event Mode, live content editing, live ratings and the redesigned admin cannot work against production. This is a deployment step, not a code defect.
2. No live Google Sheet rows were written during QA; local tests used a temporary SQLite database.
3. No analytics, testimonials, statistics, social links or contact addresses were invented. The only contact route is the approved general WhatsApp link.
4. The new logo is a 24-bit image without transparency, so it is served as an optimised JPEG. If a transparent PNG/SVG master becomes available, swap the asset and keep the same file name.
5. Browser QA is automated DOM/CSS/network inspection; visual taste still needs a human look on a real phone.

---

## 11. Run locally

```powershell
# from the repository root
$env:PORT="3000"
$env:ADMIN_PASSWORD="choose-a-strong-password"
node server.js
```

Open `http://localhost:3000/` and `http://localhost:3000/admin.html`.

To point the local UI at the local backend, set `public/config.js` (and the mirrored `docs/config.js`) to:

```js
window.HEAVEN_API_URL = "";
```

Restore the Apps Script URL before deploying:

```js
window.HEAVEN_API_URL = "https://script.google.com/macros/s/AKfycbyabo-13drlXYP1kPxgslMr4Frv_FLUrCIrFPMJ1f0UdKD8Qia-3xEewr049XkqvBpMTQ/exec";
```

---

## 12. Deployment

1. **Apps Script**
   - Open the HEAVEN Apps Script project and replace `Code.gs` with `apps-script/Code.gs`.
   - Run `setup()` once and approve permissions.
   - Deploy → Manage deployments → edit the existing web app → **Deploy** a new version (Execute as: Me; Access: Anyone). Re-authorise if prompted.
   - Confirm `?action=publicConfig` returns `ok: true` and Event Mode defaults to off.
2. **GitHub Pages**
   - `public/` is the source of truth; `docs/` is the deploy mirror.
   - After any public change, copy `public/*` to `docs/*` (preserve `docs/.nojekyll` and `docs/HEAVEN_TRANSFORMATION_PLAN.md`), verify SHA parity, then commit and push `main`.
   - Pages serves `docs/` at `https://eyad123-321.github.io/heaven-volunteer-site/`.
3. **Post-deploy checks**
   - Public page loads with no console errors; hero stages respond to scroll; form and rating work.
   - Admin login, Event Mode toggle, initiative create/publish and rating list work against the new Apps Script version.
   - `privacy.html`, `terms.html`, `sitemap.xml` and `robots.txt` load over HTTPS.
