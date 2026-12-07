# HEAVEN — Design Benchmark & Creative Direction

Date: 2026-12-05
Status: approved direction for the 2026 "Atrium" redesign
Scope: public site (`public/index.html`, `public/styles.css`, decorative engines)

---

## 0. Why this document exists

The previous HEAVEN homepage accumulated three visual systems at once: a navy/gold
editorial layer, a green/lime "experience" override, and a WebGL hero halo. Each was
reasonable alone; together they produced an inconsistent, heavy first impression.
This is a redesign from the visual layer up, keeping the product truth (sections,
application, events, ratings, admin) and the HEAVEN colour story.

The references below are used to learn **technique and judgement**, not to copy a
layout, identity or signature interaction.

---

## 1. Reference study

| # | Site | URL | What is exceptional | Best interaction / motion | Techniques (where verifiable) | What HEAVEN should learn | What HEAVEN must not copy |
|---|------|-----|---------------------|---------------------------|-------------------------------|--------------------------|---------------------------|
| 1 | Bruno Simon | https://bruno-simon.com/ | One continuous 3D world that *is* the portfolio; the cursor becomes the camera | Driving a vehicle through a playful low-poly world | three.js + WebGL + canvas (verified in page source) | A single, coherent metaphor beats many unrelated effects | A drivable 3D gimmick; heavy WebGL as the only navigation |
| 2 | Unseen Studio | https://unseen.co/ | Restrained brand-first art direction; type and empty space do the work | WebGL transitions that reveal work without stealing attention | WebGL + canvas (verified) | Let typography and one atmospheric layer carry the page | Loud shader noise, autoplay audio, long intros |
| 3 | Lusion | https://lusion.co/ | Crafted 3D product stories with strong art direction and pacing | Scroll-linked 3D scenes with clean hand-offs | WebGL/three.js (publicly documented) | Choreograph one scroll story, not five simultaneous ones | Full-screen 3D that blocks reading and mobile |
| 4 | RESN | https://resn.co.nz/ | Editorial confidence; bold composition, few elements, strong rhythm | Section-to-section reveals with deliberate contrast | Lightweight HTML shell; heavy media on demand (observed) | Alternating dark/light "acts" create rhythm without new colours | Cursor hijacking, hidden navigation, mystery meat |
| 5 | Active Theory | https://activetheory.net/ | Atmosphere and depth without visual clutter | WebGL scene transitions between projects | WebGL (verified) | Depth can come from light, grain and parallax — not only 3D | A landing page that is only a loader |
| 6 | Locomotive | https://locomotive.ca/ | Type-led Swiss/editorial layout; generous negative space | Smooth scroll with pinned editorial modules | locomotive-scroll + canvas (verified) | Hairline grids, ordinal numbers, oversized serif statements | Scroll-jacking and smooth-scroll libraries on touch devices |
| 7 | Awwwards / GSAP Showcase | https://www.awwwards.com/ · https://gsap.com/showcase/ | A working index of what current craft looks like | Micro-interactions that confirm intent (hover, focus, state) | three.js, GSAP, WebGL, canvas, framer-motion all present across entries (verified on index pages) | Motion must confirm an action or reveal hierarchy | Collecting effects; motion without purpose |

### Synthesis — what actually reads as "award-winning"

1. **One idea, executed deeply.** The best sites have a single spatial or editorial
   metaphor. HEAVEN's is *connected minds* — constellation lines that only exist
   because separate points are near each other.
2. **Type is the interface.** Large, well-set serif statements with a small, precise
   sans for controls outperform decorative card systems.
3. **Rhythm through contrast.** Alternating deep-ink and warm-paper surfaces give the
   eye rest and make each section feel like a new room.
4. **Depth is cheap when it is light, grain and parallax.** WebGL is not required for
   a premium feel; it is required only when the concept is truly spatial.
5. **Motion answers the visitor.** Reveals, hover states and scroll-linked progress
   should explain hierarchy, never delay content.

### Explicit anti-patterns for HEAVEN

- Glassmorphism applied to every surface (unreadable, expensive, dated).
- Three simultaneous background animations.
- Scroll-jacked hero text with hidden content.
- Emoji used as iconography in a serious volunteer context.
- Invented numbers, testimonials, partners or awards.
- Custom cursors that obscure the real cursor on touch or low-power devices.

---

## 2. Three original directions

### A. "The Atrium" — minimal luxury, warm paper & midnight ink

A museum-catalogue feel: ivory paper rooms, deep-ink rooms, champagne hairlines,
oversized Playfair statements, small-caps labels and ordinal numerals. One fixed
constellation field ties the rooms together. Motion is quiet: reveals, line draws,
understated parallax.

- Beauty: high. Originality: medium-high. Emotional impact: calm, trustworthy.
- Usability: excellent. Performance: excellent. Mobile: excellent.
- Risk: could feel austere if warmth is not carried by copy and imagery.

### B. "The Constellation" — immersive 3D world of connected minds

A WebGL node field the visitor can gently move through; sections are camera stops.
Strong metaphor, memorable, but heavy: GPU cost, mobile compromises, accessibility
work, and a long build with no content benefit.

- Beauty: high on desktop. Originality: high. Emotional impact: wonder.
- Usability: medium. Performance: poor on low-end phones. Mobile: medium.
- Risk: the 3D becomes the product; the application and events get buried.

### C. "The Editorial Scroll" — interactive storytelling with staged scenes

A pinned, scroll-driven narrative: three acts of the HEAVEN story, horizontally
moving chapters, large imagery. Beautiful when content is strong; fragile without
real photography, and uncomfortable on touch when overused.

- Beauty: high. Originality: medium. Emotional impact: narrative.
- Usability: medium. Performance: medium. Mobile: medium-low.
- Risk: scroll hijacking, empty scenes, content that does not exist yet.

### Decision

**Direction A, with one element of B and one of C.**

- The *Atrium* system provides the rooms, type, colour and comfort.
- From *The Constellation*: a single, light 2D constellation field (canvas) and a
  hand-built "connected minds" hero emblem — no WebGL scene, no camera.
- From *The Editorial Scroll*: one sticky, scroll-linked passage (the philosophy
  statement) and one progressive journey path — no pinned hero, no horizontal trap.

This gives HEAVEN an identity of its own: **a quiet, warm institution for
connected minds** — not a tech demo, not a startup landing page.

---

## 3. The HEAVEN design language

### 3.1 Palette (kept, rebalanced)

| Token | Value | Role |
|-------|-------|------|
| `--ink` | `#08131f` | Deepest surface, hero and footer |
| `--ink-2` | `#0e1f31` | Raised dark surface |
| `--navy` | `#10243d` | Brand navy, links on paper |
| `--ivory` | `#f5f0e6` | Paper surface |
| `--paper` | `#fbf7ef` | Card / form surface |
| `--gold` | `#c8a86b` | Primary accent, rules, numerals |
| `--gold-bright` | `#e4c58d` | Hover, focus, glow |
| `--sage` | `#7f9a8d` | Secondary accent, success |
| `--clay` | `#b8735f` | Error / human warmth |
| `--text` | `#22303f` | Body on paper |
| `--muted` | `#5d6b78` | Secondary body |

Contrast targets: body ≥ 4.5:1, large display ≥ 3:1. Gold is never the only carrier
of meaning (labels and shapes accompany it).

### 3.2 Type

- Display: **Playfair Display** 500–600, tight tracking (`-0.02em`), balanced wraps.
- Interface: **DM Sans** 400–700, 1.65 body line-height.
- Labels: 0.72–0.78 rem, uppercase, `0.2em` tracking, gold on ink / navy on paper.
- Scale: hero `clamp(2.8rem, 7.2vw, 6.4rem)`, section `clamp(2rem, 4.6vw, 3.6rem)`,
  lead `clamp(1.02rem, 1.35vw, 1.18rem)`. No text below 0.75rem.

### 3.3 Space & grid

- Container `min(1320px, 100% - 2 × gutter)`, gutter `clamp(1.25rem, 4.5vw, 3.5rem)`.
- 12-column mental grid; asymmetric 7/5, 5/7 and 4/8 splits instead of equal cards.
- Section rhythm `clamp(5rem, 10vw, 9rem)`; rules `1px` at 10–14% ink.
- Every interactive target ≥ 44×44 px; form fields 48 px tall.

### 3.4 Surfaces

- Dark rooms: ink + one radial gold wash + grain + constellation canvas.
- Paper rooms: warm ivory with a faint dotted grid, no blur.
- Glass is reserved for floating chrome: header when scrolled, command panel,
  rating dialog, application card edge, quick-action bar.
- Radii: 2px on editorial elements, 18–24px on floating chrome only.

### 3.5 Motion

- Tokens: `--ease-out: cubic-bezier(.16,1,.3,1)`, `--ease: cubic-bezier(.2,.7,.2,1)`.
- Durations: micro 140–220 ms, reveal 600–900 ms, ambient 12–40 s.
- Only transform/opacity/filter; never animate layout.
- `prefers-reduced-motion`: all transforms settle, canvas paints one static frame,
  marquees stop, reveals are instantly visible.
- One ambient loop (constellation), paused when the tab is hidden.

### 3.6 Interaction inventory (each must earn its place)

| Interaction | Purpose |
|---|---|
| Header hide/show + glass on scroll | Keeps navigation available without covering content |
| Section rail with labels | Orientation in a long editorial page |
| Hero parallax (≤ 24 px) | Adds depth without moving text |
| Sticky philosophy statement | Lets the three principles be read against the promise |
| Journey step activation | Shows progress through the joining path |
| Opportunity hover/expand | Lets people scan eight roles quickly |
| Pointer glow on dark cards | Tactile reward on fine pointers only |
| Button sweep + press | Confirms action |
| Reveal with stagger | Establishes reading order |
| Command panel | Fast navigation on long pages, keyboard-first |
| Rating dialog | Existing product requirement, restyled |

---

## 4. Acceptance criteria

1. Hero reads in under 3 seconds: who HEAVEN is, what it offers, one primary action.
2. No horizontal overflow at 320, 360, 390, 414, 768, 1024, 1280, 1440, 1920.
3. Hero and all sections usable by keyboard; visible focus on every control.
4. Colour contrast ≥ 4.5:1 for body text in both rooms.
5. Reduced-motion renders a complete, static page with no hidden content.
6. No console errors/warnings on load or during form flow.
7. All existing form fields, validation, event mode, ratings, admin links preserved.
8. Performance: no new dependencies, no WebGL, canvas DPR ≤ 1.5, ambient paused off-screen.
9. `public/` and `docs/` remain byte-identical.
10. Lighthouse ≥ 95 on performance/accessibility/best-practices/SEO for home.

---

## 5. What is intentionally *not* built

- No 3D world, no WebGL shaders, no camera movement.
- No smooth-scroll library; native scrolling with CSS `scroll-behavior`.
- No invented photography, statistics, testimonials or partner logos.
- No new fonts, CDNs, analytics or paid services.
- No change to backend, database schema, applications or admin behaviour.
