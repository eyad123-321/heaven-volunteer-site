# HEAVEN Community — Transformation Plan

> Version 1.0 · Prepared before implementation
> This document is the working blueprint for the full public-site, registration,
> backend and admin-dashboard transformation.

---

## 1. Current architecture analysis

| Layer | Current implementation |
| --- | --- |
| Public site | Static HTML + CSS + vanilla ES modules in `public/` |
| Live hosting | GitHub Pages serves `docs/` (byte-identical mirror of `public/`) |
| Backend (live) | Google Apps Script web app (`apps-script/Code.gs`) |
| Database (live) | Google Sheet tabs: `Applications`, `Ratings` |
| Local backend | Express + Node 22+ built-in SQLite (`server.js`, `data/heaven.db`) |
| Local data | SQLite `applications` table, legacy `data/applications.json` import |
| Auth | Shared admin password (`ADMIN_PASSWORD` / Apps Script property) sent per request |
| Email | Gmail App Password through Nodemailer locally, `GmailApp` in Apps Script |
| Notifications | WhatsApp deep links generated for the admin |
| Design system | Navy + white + gold, Playfair Display + DM Sans, CSS variables |
| Motion | Native scroll, scroll-directed intro engine, canvas starfield, reveal observer, card tilt, magnetic buttons |
| Fonts / vendor | Self-hosted WOFF2 fonts; vendored Three.js (admin orb) |
| SEO | Meta/OG/Twitter tags, JSON-LD, semantic sections |
| Build | No bundler; direct static files |

### How it fits together

1. `public/index.html` loads `styles.css`, then `config.js`, then `script.js`.
2. `script.js` imports `scroll-engine.js`, `background-engine.js`,
   `intro-engine.js`, `interaction-engine.js` and `rating-engine.js`.
3. The volunteer form posts to `window.HEAVEN_API_URL` (Apps Script) in
   production, or `/api/applications` when no API URL is configured.
4. `public/admin.html` loads `admin.js`, which talks to Apps Script with the
   admin password, or to the Express admin API locally.
5. `docs/` is the deployed copy. Every `public/` change must be mirrored.

### Known constraints

- GitHub Pages is static: all dynamic public data must come from Apps Script.
- Apps Script cannot receive binary uploads comfortably; file uploads are not
  part of the current product and are **not** being invented.
- CORS-safe requests use `Content-Type: text/plain;charset=utf-8` POSTs.
- Existing Sheet rows must never be rewritten or deleted.
- Public and admin must keep working without a build step.

---

## 2. Current functionality inventory

### Public site

- Six-scene scroll-directed intro with dots, progress-reactive filament and
  an animated idea review.
- Sticky header that switches between dark and light states.
- Mobile menu with focus/Escape/outside-click handling.
- Floating section rail that tracks the section nearest the viewport midpoint.
- Starfield canvas with pointer parallax, ripples, meteors and dark/light theme.
- Reveal-on-scroll, count-up numbers, card tilt, magnetic buttons, cursor glow.
- Emotional story sections: Our Heart, What We Do, Ways to Help, How It Works,
  Questions (FAQ accordion), Join.
- Volunteer application with inline validation, draft retention on failure,
  success/pending states and WhatsApp notify link.
- Automatic rating prompt after 13 seconds of visible time; 1–5 stars, optional
  280-character idea, anonymous `clientId`, direct save to the `Ratings` tab,
  offline retry, footer "Rate this site" entry point.
- WhatsApp support floating button.
- Reduced-motion support throughout.

### Admin site

- Password gate with session-scoped password storage and lock action.
- Application list with stats, sidebar views (all/pending/accepted/rejected/
  follow-up/ratings), search, status filter, sort, bulk selection.
- Application detail drawer with all answers.
- Accept / reject / mark pending actions with real acceptance and rejection
  emails; resend email action.
- WhatsApp links: send full details to admin, ask volunteer for details.
- CSV export for applications and ratings.
- Auto-refresh every 60 seconds.
- Visitor ratings panel: average, star breakdown, notes, page label, CSV.
- Decorative admin orb, tilt cards, connection ring and scroll rail.

### Local server

- SQLite schema + legacy JSON migration.
- Submit endpoint with validation and in-memory rate limit.
- Admin list/status/resend/config endpoints.
- Gmail acceptance and rejection email templates.
- Static hosting of `public/`.

---

## 3. Existing registration questions (must be preserved)

Every question below remains available in the new multi-step form. Wording may
be improved; none may be silently deleted.

| # | Field name | Question | Type | Required |
| --- | --- | --- | --- | --- |
| 1 | `name` | Full name | text | Yes |
| 2 | `number` | Phone number | tel | Yes |
| 3 | `age` | Age | number (10–100) | Yes |
| 4 | `email` | Email | email | Yes |
| 5 | `city` | City / area | text | Yes |
| 6 | `availability` | When can you usually help? | select | Yes |
| 7 | `hearAbout` | How did you hear about us? | select | No |
| 8 | `skills` | What role do you want to be part of? | checkboxes (multi) | Yes (≥1) |
| 9 | `contactPreference` | How should we contact you? | radio | Yes |
| 10 | `experience` | Have you volunteered before / related experience? | radio (yes/no) | Yes |
| 11 | `experienceDetails` | Tell us about that experience | textarea | Yes if experience=yes |
| 12 | `past` | What did you do in the past? | textarea | Yes |
| 13 | `talents` | Your talents | checkboxes | No |
| 14 | `idea` | What is your idea? | textarea | Yes |
| 15 | `businessIdea` | A small business or project you want to grow | textarea | No |
| 16 | `more` | What would you love us to know about you? | textarea | No |
| 17 | `consent` | Consent to be contacted about volunteering | checkbox | Yes |

### Existing validation rules

- Phone: `/^[0-9+\-\s()]{7,20}$/`
- Age: integer 10–100
- Email: `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`
- At least one role in `skills`
- Experience details required when experience = yes
- Consent must be checked
- Inline errors, first invalid field scrolled into view
- Payload includes `clientId` for idempotent local pending queue

### Payload shape (production today)

```
action, clientId, name, number, age, email, city, availability, hearAbout,
skills[], past, talents[], idea, businessIdea, contactPreference, experience,
experienceDetails, more, consent
```

`more` is a human-readable digest used by older admin readers.

---

## 4. Existing database structure

### Google Sheet — `Applications`

```
id, name, number, age, email, experience, experienceDetails, more, status,
submittedAt, updatedAt, acceptedAt, rejectedAt, acceptanceEmailSentAt,
acceptanceEmailError, city, availability, hearAbout, skills, contactPreference,
consent, rejectionEmailSentAt, rejectionEmailError
```

### Google Sheet — `Ratings`

```
id, clientId, rating, note, page, createdAt, updatedAt
```

### SQLite — `applications`

Same logical fields as the Sheet plus the newer profile columns.

### Preservation strategy

- Only append new columns. Never rename, reorder or delete existing columns.
- New columns: `eventParticipationEnabled`, `eventParticipationChoice`,
  `eventId`, `eventInterest`, `eventResponseDetails`, `adminNotes`.
- Existing rows receive empty values for the new columns.
- New `Settings` and `Events` sheet tabs; SQLite gets `settings` and `events`
  tables plus the same new application columns.
- No destructive migration and no reseeding.

---

## 5. New website architecture

```
public/
  index.html               Public story, events, multi-step registration
  styles.css               New HEAVEN design system + motion + responsive
  script.js                Page orchestration, form steps, events, content
  story-engine.js          Scroll-driven five-stage hero + intro controls
  background-engine.js     Refined atmospheric canvas (navy/champagne)
  interaction-engine.js    Pointer light, tilt, magnetic controls, reveals
  events-engine.js         Public event/initiative loader + renderer
  rating-engine.js         Existing rating prompt (preserved)
  privacy.html, terms.html Public policy pages
  admin.html               New dashboard shell
  admin.css                New admin design system
  admin.js                 Views, registrations, event mode, events, content
  admin-3d.js              Existing decorative orb (preserved)
  config.js                Apps Script URL
  sitemap.xml, robots.txt  SEO
docs/                      Exact deploy mirror of public site files
docs/HEAVEN_TRANSFORMATION_PLAN.md
apps-script/Code.gs        Event settings, events, content, notes, participation
server.js                  Local parity: settings, events, content, notes
```

### Public page structure

1. **Hero** (`#home`) — 6 scroll states: main promise + five story stages.
2. **Philosophy** (`#philosophy`) — editorial statement.
3. **Who We Are** (`#about`) — asymmetric brand story.
4. **Who Belongs Here** (`#community`) — five welcoming archetypes.
5. **What Happens When You Join** (`#journey`) — six-step animated timeline.
6. **Opportunities & Growth** (`#opportunities`) — eight real growth paths.
7. **Community Impact** (`#impact`) — qualitative impact pillars, no fake metrics.
8. **Events & Initiatives** (`#events`) — live backend events + current initiative.
9. **Questions** (`#questions`) — preserved FAQ accordion.
10. **Final CTA + Registration** (`#join`) — multi-step form + optional event step.
11. **Footer** — navigation, contact, policies, rating entry.

### Navigation

- Home, About Us, Our Community, Opportunities, Events, Join Heaven.
- Prominent "Join Our Community" CTA.
- Transparent over the hero, glass/ivory after scrolling.
- Mobile drawer with animated open/close and focus restoration.

---

## 6. Design direction

- **Palette:** midnight `#10243D`, deep `#09182B`, ivory `#F7F3EC`,
  warm white `#FFFCF7`, champagne `#C6AD83`, muted `#777B84`, subtle gold
  highlight `#D8C08F`.
- **Type:** Playfair Display for editorial headlines, DM Sans for UI/body.
- **Layering:** fixed atmospheric canvas → section gradients → glass/ivory
  panels → content → floating controls.
- **Surfaces:** warm ivory sections alternate with deep navy story bands;
  thin borders, low-shadow glass, champagne hairlines.
- **Photography/illustration:** use the real HEAVEN emblem only. No stock
  testimonial faces and no invented partner logos.
- **Premium restraint:** no neon, no excessive glow, no bouncing.

---

## 7. Component architecture (public)

- `SiteHeader` — brand, desktop nav, mobile drawer, scroll state.
- `SectionRail` — floating section index with active tracking.
- `HeroStory` — pinned scroll stage; stage copy, emblem medallion, progress.
- `SectionIntro` — kicker/title/lead with reveal.
- `PhilosophyPanel`, `StorySplit`, `ArchetypeCard`, `JourneyStep`,
  `OpportunityCard`, `ImpactPillar`, `EventCard`, `FaqItem`, `FinalCta`.
- `RegistrationStepper` — progress, five steps, per-step validation.
- `EventParticipationStep` — backend-driven optional choice + conditional fields.
- `RatingDialog` — existing dialog, restyled to the new system.
- `Toast` — accessible feedback.

## 8. Animation strategy

- One rAF-throttled scroll listener per engine; CSS custom properties drive the
  hero, so scrolling never blocks on JS work.
- Hero stages interpolate opacity, translate, scale and light position from a
  single progress value. Reverse scrolling naturally reverses the story.
- Intro stage is sticky, not scroll-jacked; native scrolling is never trapped.
- Section entrance via IntersectionObserver (`.reveal`), one-shot.
- Counters animate once when visible.
- Pointer effects are limited to fine pointers, passive listeners, rAF batching.
- Reduced motion: story renders its final readable state, reveals are instant,
  canvas is static, pointer effects are skipped.
- GPU-friendly `transform`/`opacity` only. No layout-shifting animation.
- Cleanup: visibility and pagehide stop the canvas; observers unobserve.

---

## 9. Registration workflow (new)

1. **About You** — name, phone, age, email, city.
2. **Availability & Contact** — availability, hear-about, preferred contact.
3. **Background** — experience yes/no, experience details, past, roles.
4. **Skills & Dreams** — talents, idea, business/project, free note.
5. **Review, Event & Consent** — summary, optional participation, consent, send.

- Progress bar + numbered step rail + step title.
- "Continue" validates only the current step; "Back" never loses data.
- Final submit runs the full validation, jumps to the first invalid step.
- All 17 existing questions preserved; new event questions are conditional.
- On failure the application is stored under `heaven-pending-applications`
  (existing behaviour) and can be retried.
- On success the success panel is shown; "Send another" resets to step 1.

### Event participation (optional, end of flow)

- Controlled by a persisted backend setting, not a frontend flag.
- When enabled and "Yes" is chosen:
  - Why would you like to participate? (required if yes)
  - What kind of contribution? (select, optional)
  - Availability for upcoming activities (select, required if yes)
- When disabled the section is absent; normal registration is unchanged.
- Choice is stored in dedicated columns and never overwrites the base record.

---

## 10. Event mode architecture

### Live (Apps Script)

- `Settings` tab stores JSON keys, including `eventMode`:
  `{ enabled, title, description, intro, initiativeId, updatedAt }`.
- `Events` tab stores initiatives:
  `id, title, description, location, date, status, imageUrl, createdAt, updatedAt`.
- Public `action=publicConfig` returns only published event data and public
  site content.
- Admin `action=saveEventMode`, `action=events`, `action=saveEvent`,
  `action=deleteEvent`, `action=saveContent` require the admin password.
- Disabling event mode changes only the setting. Application rows, responses and
  event rows are untouched.

### Local (Express + SQLite)

- `settings` table: `key PRIMARY KEY, value, updatedAt`.
- `events` table mirrors the Sheet.
- Admin endpoints mirror Apps Script actions.
- `GET /api/public-config` exposes public-safe configuration.

---

## 11. Admin dashboard architecture

Single-page dashboard with hash-free client-side views:

1. **Overview** — KPI cards, 14-day registration trend, event-mode status,
   recent registrations, upcoming events, ratings snapshot.
2. **Registrations** — search, status/date filters, sort, pagination, cards,
   detail drawer, admin notes, status actions, resend, CSV.
3. **Event Mode** — master toggle, initiative content, participation questions,
   interested-applicant list, save/confirmation.
4. **Events & Initiatives** — create/edit/delete events, publish status.
5. **Website Content** — edit public headline/section copy.
6. **Visitor Ratings** — preserved rating analytics and CSV.
7. **Settings** — connection, backend health, auto-refresh, export tools.
8. **Admin Account** — session details, change password (live backend), lock.

- Sidebar navigation with counts; topbar with refresh and account actions.
- Loading, empty, error and toast states for every data view.
- Destructive actions require confirmation.
- All controls keyboard accessible with visible focus.
- Responsive: collapsible sidebar, stacked KPIs, scroll-safe tables/cards.

---

## 12. Security requirements

- Admin password checked on every privileged backend action.
- Public endpoints expose only published events and public content.
- All user input trimmed, length-limited and validated server-side.
- HTML escaped before insertion into admin/public DOM.
- No secrets in frontend bundles; Apps Script properties and `.env` only.
- Rate limiting preserved for submissions; simple admin action throttle added
  where practical.
- File uploads remain out of scope (no unsafe upload surface).
- Sheets and SQLite accessed only through the backend.
- Event responses and admin notes are admin-only.
- No fabricated public statistics.

---

## 13. Testing strategy

- `node --check` for every JS file; module syntax check for ES modules;
  Apps Script parse check; `git diff --check`.
- Local server smoke tests: health, public config, submit with/without event
  participation, admin list, event mode save/read, event CRUD, notes, CSV data.
- Browser QA at 1440, 1024, 768, 390 and 320 px:
  - navigation, rail, hero stages forward/backward, fast scroll,
  - all sections and events rendering,
  - multi-step form validation, back/next, success state,
  - event mode ON/OFF visibility, no console errors, no horizontal overflow.
- Admin QA: login, overview, registrations, search/filter, drawer, notes,
  event mode persistence, event CRUD, content save, ratings, lock.
- Lighthouse on the public page (accessibility, best practices, SEO).
- `public/` ↔ `docs/` hash parity for every site file.
- No real email/resend or destructive production action during QA.

---

## 14. Implementation phases

1. **Plan + audit** (this document).
2. **Backend data layer** — Apps Script settings/events/participation/notes and
   local SQLite parity.
3. **Public shell** — design system, navigation, hero story, sections.
4. **Registration** — multi-step flow, event step, validation, payload.
5. **Public dynamic data** — events, content, rating preservation.
6. **Admin shell + overview**.
7. **Admin registrations + notes + event mode**.
8. **Admin events + content + account/settings**.
9. **Policies, SEO, sitemap**.
10. **QA, mirror, commit, deploy verification.**

---

## 15. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Apps Script deployment lags behind code | Document redeploy step; public config falls back gracefully |
| Existing Sheet rows affected by new columns | Append-only header logic; verify with read-only list call |
| Long hero hurts usability | Sticky stage, native scroll, skip/CTA always available, reduced-motion fallback |
| Multi-step form loses answers | Keep one form in the DOM; only hide steps; validate per step |
| Event mode hides existing responses | Setting only affects render; records stay in Sheet/SQLite |
| Admin rewrite breaks email/status actions | Preserve API action names and payloads; test with mocks |
| CORS / preflight failure | Continue using text/plain POSTs for Apps Script |
| Public/docs drift | Hash parity check in QA and before every commit |

---

## 16. Task checklist

### Planning
- [x] Audit public, admin, local server, Apps Script, database and config
- [x] Inventory every registration question and validation rule
- [x] Write this transformation plan

### Backend
- [x] Append event/notes columns to Apps Script headers and row mapping
- [x] Add `Settings` and `Events` sheet management
- [x] Add `publicConfig`, `saveEventMode`, `events`, `saveEvent`, `deleteEvent`,
      `saveContent`, `saveNotes`, `changePassword` actions
- [x] Add event participation validation and storage
- [x] Mirror everything in SQLite + Express endpoints
- [x] Keep ratings, email, status and resend behaviour intact

### Public
- [x] New design tokens and layout system
- [x] New navigation and mobile drawer
- [x] Six-state scroll hero with five story stages
- [x] Philosophy, About, Community, Journey, Opportunities, Impact sections
- [x] Backend-driven Events section with empty state
- [x] FAQ guidance folded into the approved section order (no separate FAQ block)
- [x] Multi-step registration preserving all questions
- [x] Backend-driven optional event participation step
- [x] Restyled rating dialog and support FAB
- [x] Privacy and terms pages
- [x] SEO metadata, sitemap, robots

### Admin
- [x] New dashboard shell and navigation
- [x] Overview KPIs, trend chart, recent activity
- [x] Registrations with filters, notes, status, resend, CSV
- [x] Event Mode master switch and interested list
- [x] Events CRUD
- [x] Website content editing
- [x] Visitor ratings preserved
- [x] Settings and Admin Account views
- [x] Responsive, accessible, loading/empty/error states

### QA / delivery
- [x] Syntax, module and Apps Script checks
- [x] Local API integration tests
- [x] Browser QA matrix (1440/1024/768/390/320)
- [x] Reduced-motion QA
- [x] Lighthouse
- [x] public/docs parity
- [x] Update documentation
- [x] Commit and push
- [x] Verify live files after Pages propagation
