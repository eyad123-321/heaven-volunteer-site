# Interaction contract

These are the behaviors that define the remake. Preserve them when editing.

## Public page

### 1. Persistent world

- On load, `#world-canvas` fades in and shows a navy/gold particle field behind every section.
- Mouse movement shifts the field gently; touch movement is also picked up through pointer events.
- Scrolling shifts the field vertically and rotates the hero core slightly.
- Models drift, breathe, and rotate; the nearest model to the pointer grows slightly and tilts toward the user.
- Tapping/clicking near an interactive anchor pulses that model. Interactive anchors carry `data-interactive="true"`.

### 2. Floating section rail

Markup: `.orbit-rail` with seven links:

| Data orbit | Target | Label |
| --- | --- | --- |
| `home` | `#home` | Opening |
| `heart` | `#heart` | Our heart |
| `work` | `#work` | What we do |
| `roles` | `#roles` | Ways to help |
| `journey` | `#journey` | The journey |
| `questions` | `#questions` | Good to know |
| `join` | `#join` | Join us |

- Desktop: vertical glass pill on the left; labels expand on hover/active.
- Phone: horizontal glass bar at the bottom; numbered dots remain visible.
- Active state is computed from the section nearest the viewport midpoint, not from a fixed IntersectionObserver band.
- Clicking a rail link scrolls with the eased scroll engine and updates the hash.

### 3. Cinematic scroll

- Desktop wheel/trackpad and phone touch scrolling stay native and never wait on WebGL frames.
- Same-page links glide to their target with a header offset via `scrollIntoView` and `scroll-padding-top`.
- Forms and scrollable inputs remain usable because the wheel is never hijacked.
- 3D parallax still reacts to native scroll position on every device.
- `prefers-reduced-motion` disables smooth anchor glides and WebGL animation.

### 4. Section rhythm and model anchors

Keep the order and the anchored models:

1. `#home` — `core` model behind the logo orb; floating chips; scroll cue.
2. `#heart` — `heart` model over the visual; counters animate to `1` and `100`.
3. `#work` — bento cards with `cross`, `spark`, `helix`, `seed`; impact strip.
4. `#roles` — role cards with `balloon`, `heartSmall`, `compass`.
5. `#journey` — four timeline dots with `step`; quote panel with `halo`.
6. `#questions` — FAQ accordion plus `shield`, `rings`, or `halo` accents.
7. `#join` — application card with `orbit`; join points; success state.
8. Footer — small `footer` orbit/shield accent.

### 5. FAQ

- `.faq-q` toggles one `.faq-item`.
- `aria-expanded` flips between `true`/`false`.
- `.faq-item.open` controls the glow.
- `.faq-panel.hidden` controls visibility.

### 6. Volunteer form

Keep all existing fields and validation:

- Required: `name`, `number`, `age`, `email`, `city`, `availability`, `contactPreference`, `experience`, `consent`.
- Phone regex: `/^[0-9+\-\s()]{7,20}$/`.
- Age: digits only, `10–100`.
- Email: standard non-empty pattern.
- `experience="yes"` reveals `#experience-details` and requires `#experience-text`.
- Empty submit shows inline errors; no silent failure.
- Payload keeps `clientId`, `name`, `number`, `age`, `email`, `city`, `availability`, `hearAbout`, `skills[]`, `contactPreference`, `more`, and consent text.
- Pending applications persist in `localStorage` under `heaven-pending-applications`.
- Submit posts to `window.HEAVEN_API_URL` from `public/config.js`.
- Success state shows `#form-success`, `#success-message`, `#notify-whatsapp`, `#send-another`, and `#retry-submit` as appropriate.
- WhatsApp notify/support link must remain:
  `https://wa.me/201223572301?text=Hello%20HEAVEN%20team%2C%20I%20have%20a%20question%20and%20would%20like%20some%20help.`
- No share buttons anywhere.

### 7. Mobile affordances

- Header menu toggles `.open` on `#site-nav` and locks body scroll.
- Floating rail stays above the bottom edge with `env(safe-area-inset-bottom)`.
- WhatsApp FAB moves above the rail.
- No horizontal overflow at `390` or `320`.
- 3D remains active with reduced DPR/geometry.

## Admin page

### 8. Password gate

- `#login-panel` is shown first; `#dashboard` is hidden.
- `#login-form` validates against the existing password in `admin.js`.
- Do not change the password source, session behavior, or error handling.
- `#toggle-password` reveals/hides the password.

### 9. Admin 3D touches

- `#admin-orb-stage` shows the animated orb with CSS fallback.
- Dragging/tilting the orb works with mouse and touch but does not block login.
- `.stat`, `.app-card`, and drawer `.detail-card` tilt subtly toward the pointer and reset on leave/blur.
- `#connection-ring` reflects pending/accepted/rejected counts.
- `#apps-scroll-rail` tracks `#apps-list` scrolling.
- All effects are decorative and `aria-hidden` where appropriate.

### 10. Admin data actions

Keep unchanged:

- Refresh / sync from Apps Script.
- Search, status filter, sort order, sidebar views.
- Stats and bulk selection.
- Accept/reject status updates.
- Acceptance and rejection resend-email actions.
- CSV export.
- Application drawer.
- Lock/logout.
- Auto-refresh toggle.

Do not trigger real resend/status actions during casual UI QA unless the user asks; they send real email.

## Video-facing feel

The attached recording is a phone-first walkthrough of this interaction language: calm opening hold, scroll through the story, floating navigation staying visible, cards/models reacting, FAQ/form interactions, and support access. Preserve that rhythm: slow, glassy, readable, and responsive rather than flashy or noisy.
