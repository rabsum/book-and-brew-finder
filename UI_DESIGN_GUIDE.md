# Anti-AI-Slop UI & Visual Craft Guide

This guide applies to every `github-pages-app` and `github-pages-game` project. Treat it as acceptance
criteria for visual quality, not optional decoration. The goal: a page that looks intentionally designed by a
skilled frontend designer, never like a generic template.

## 1. Rich visual media (required)

- **Custom SVG illustrations**: draw original inline SVGs (icons, spot illustrations, backgrounds, patterns,
  logos). No emoji-as-icons, no stock clip-art look, no generic "three rounded cards with an icon on top".
- **Canvas / WebGL scenes**: use 2D Canvas for games, generative backgrounds, data art and particles.
  For 3D, use WebGL directly or Three.js when it genuinely adds depth (hero scenes, product viewers, games).
- **Motion**: use substantial, purposeful animation and micro-interactions. GSAP (with ScrollTrigger where useful) is the
  preferred motion library for timelines, scroll-driven reveals, staggered entrances and hover/press feedback.
  Keep motion fast (150-400 ms for UI feedback), eased, and respect `prefers-reduced-motion`.
- **Demo / media assets (optional hooks)**: for promo videos, animated explainers or launch clips, projects may
  reference Remotion (programmatic React video) and the media toolkit at https://github.com/shinyobjectz/raea.
  Generated media belongs under `assets/` and must be optimised (compressed, lazy-loaded, poster frames).
- Every page should have at least one memorable visual element (illustration, canvas scene, animated diagram).

## 2. Typography

- Choose a distinctive, intentional type pairing (e.g. an expressive display face + a readable text face, or a
  characterful mono for a technical tool). Load via `@font-face` with self-hosted files, or use well-chosen
  non-default stacks.
- **Do not** default to Inter, Roboto, or plain `system-ui` boilerplate for everything.
- Build a clear type scale (e.g. 1.25 ratio), control line length (55-80 characters), line-height and tracking.
  Use fluid sizing with `clamp()` for headings.

## 3. Colour

- Create a cohesive, non-generic palette with a point of view: a dominant tone, a supporting neutral range and
  one or two deliberate accents. Define it as CSS custom properties.
- **Banned**: generic purple-to-blue "AI" gradients, rainbow gradients on text, default Tailwind indigo/violet
  combos, sterile grey-on-white SaaS palettes with no accent.
- Support dark or light deliberately (or both via `prefers-color-scheme`), not by accident.
- Accessible contrast: WCAG AA minimum (4.5:1 for body text, 3:1 for large text and UI components). Never rely
  on colour alone to convey state.

## 4. Layout and hierarchy

- Strong visual hierarchy: one clear focal point per screen, obvious primary action, deliberate whitespace.
- Prefer asymmetric, editorial, tactile or game-like layouts over centred "hero + three feature cards" grids.
- **Banned**: sterile SaaS card grids, identical cards repeated with icon + title + two lines, cookie-cutter
  landing pages.
- Use grids intentionally (CSS Grid), overlap, scale contrast and rhythm to create interest.
- Games: polished HUD, readable score/state, clear menus, satisfying feedback on input.

## 5. Mobile-friendly and responsive (MANDATORY RULE)

Every website, GitHub Pages app and GitHub Pages game MUST be mobile-friendly and responsive. This is a
hard requirement, not a nice-to-have. A site that fails the basic responsiveness check cannot be accepted
as built or published as finished. All of the following are required:

- **Viewport tag**: every HTML page includes `<meta name="viewport" content="width=device-width, initial-scale=1">`.
- **Mobile-first layout**: write base styles for phones, then add `min-width` media queries for larger screens.
  Multi-column desktop layouts must collapse to a single readable column on phones.
- **No horizontal overflow** at 320px, 360px, 390px, 768px and desktop (1280px) widths. No element may stick out
  past the viewport or force sideways scrolling of the page.
- **Readable text without zooming**: body text at least 16px on phones; secondary labels no smaller than 12px.
- **Touch targets at least 44x44px** for buttons, links used as controls, tabs, inputs and icon buttons
  (use padding or min-width/min-height), with enough spacing between neighbouring targets.
- **Media shrinks or scrolls inside its own container**: images, video, canvas, SVG, iframes, maps, tables and
  code blocks use `max-width: 100%` and fluid sizing; wide tables, code blocks and diffs get
  `overflow-x: auto` on a wrapper instead of widening the page. Long words, URLs and JSON wrap
  (`overflow-wrap: anywhere` where needed). Avoid fixed pixel widths larger than 320px.
- **Navigation usable on phones**: menus, tabs and toolbars wrap, scroll horizontally inside their own strip, or
  collapse into an accessible menu button; nothing important is hidden or unreachable on a phone.
- **Games have touch controls**: on-screen buttons, swipes or tap zones sized for fingers, shown on touch devices,
  with the play area fitting the phone screen in portrait (and landscape where relevant).
- Avoid layout shift; size media explicitly. Use `dvh`/`svh` rather than `100vh` for full-screen mobile layouts.

Automated gate: TokenForge loads the built site in headless Chrome at 320, 360, 390, 768 and 1280px and checks the
viewport tag and horizontal overflow. A failure is reported back to the build agent and blocks publishing.

## 5b. Visually rich: animation, 3D, illustration and scroll effects (REQUIRED where they fit)

Websites should feel alive and crafted, while staying fast and usable on phones:

- **Substantial, purposeful animation**: entrance/stagger animations for hero and sections, hover and tap/press
  feedback on interactive elements, animated illustrations (SVG/Canvas), and animated counters for headline numbers.
- **Scroll effects**: scroll-triggered reveals, parallax layers or sticky scroll sections where they help the story.
- **3D elements where they fit**: a WebGL/Three.js scene, a CSS 3D scene (perspective card stacks, rotating
  objects, tilt-on-pointer) or a Canvas globe/terrain. Always provide a static or 2D fallback if WebGL is
  unavailable, and pause render loops when off-screen or the tab is hidden.
- **Original inline SVG illustrations** in the site's own style (hero art, spot illustrations, empty states, icons).
- **Mobile constraints**: animations and 3D must work on phones, stay smooth (animate transform/opacity, limit
  particle counts on small screens), never cause horizontal overflow, and never cover or block controls.
- **Respect `prefers-reduced-motion`**: reduce or disable nonessential motion, parallax and auto-playing loops.
- **Keep it light**: no heavy downloads; vendor and minify libraries, lazy-load 3D scenes, prefer CSS/SVG motion
  over large video or image sequences.
- Keep the illustrative, distinctive look; avoid generic "AI slop" visuals.

## 6. Interaction and accessibility

- Visible `:focus-visible` styles, semantic HTML, labels for inputs, ARIA only where needed.
- Hover, active, disabled, loading, empty and error states are all designed.
- Honour `prefers-reduced-motion` and `prefers-contrast` where practical.

## 7. Performance and delivery

- Static only: must work on GitHub Pages with no backend. Prefer zero or vendored dependencies; if a library
  (GSAP, Three.js) is used, vendor it under `assets/vendor/` or pin a CDN version with integrity.
- Keep first load light; lazy-load heavy scenes; pause canvas/WebGL loops when the tab is hidden.

## 8. Pre-ship checklist

- [ ] Distinctive typography (not default Inter/system boilerplate)
- [ ] Cohesive custom palette (no purple-blue AI gradients, no sterile card grids)
- [ ] At least one custom SVG illustration or Canvas/WebGL scene
- [ ] Purposeful motion/micro-interactions, reduced-motion respected
- [ ] Clear hierarchy, intentional non-generic layout
- [ ] Mobile-friendly and responsive (mandatory): viewport tag, mobile-first, no horizontal overflow at 320/360/390/768/1280px, readable text, 44px touch targets, media/tables/code contained, phone-usable navigation, touch controls for games
- [ ] Visually rich: purposeful animation, scroll reveals, 3D where it fits (with fallback), original SVG illustrations, reduced-motion respected
- [ ] AA contrast, visible focus, semantic markup
