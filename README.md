# book-and-brew-finder

Pair a reading mood with a book from Open Library and a place to read it from Open Brewery DB — then keep the pairings worth remembering.

## What it does

- Pick one of six reading moods, name a city, and get one editorial pairing: a book, a brewery, cidery, or bottle shop, and a short note on why they sit together.
- "Remix" swaps in another book and venue for the same mood and city without starting over.
- "Keep this pairing" saves it to a browser-local shelf (up to 24 pairings). Saved pairings can be removed any time.
- Results are cached locally per mood + city (up to 8 recent searches). When the network drops or a request fails, the app falls back to the last good pairing and says so.
- Fully static, no build step, no tracking, no accounts.

## Local development

Serve the folder with any static server:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

Run the check:

```bash
test -f index.html && grep -qi '<title>' index.html && for f in *.js; do node --check "$f" || exit 1; done
```

## How it works

| File | Purpose |
| --- | --- |
| `index.html` | Page structure, inline SVG reading-room illustration, form and sections |
| `style.css` | Responsive editorial styling, light/dark themes, reduced-motion and high-contrast support |
| `app.js` | Search flow, API normalization, caching, saved pairings, offline fallback, motion and small interactions |
| `assets/vendor/gsap.min.js`, `assets/vendor/ScrollTrigger.min.js` | Vendored GSAP 3.12.5 for entrance and scroll motion |

### APIs

- **Open Library Search** — `https://openlibrary.org/search.json?q=<mood>&language=eng` for book candidates, covers, authors, and subjects.
- **Open Brewery DB** — `https://api.openbrewerydb.org/v1/breweries?by_city=<city>&per_page=30` for breweries, cideries, and bottle shops.

Both are public, key-free APIs. If a city returns no venues, the app says so and suggests trying a nearby larger city or one of the quick city chips. Cover images come from Open Library; if a cover is missing, a generated title card is shown instead.

### Local storage keys

- `bb.saved.v1` — saved pairings
- `bb.cache.v1` — last good results per mood + city
- `bb.lastKey.v1` — last viewed mood + city, restored on the next visit

## Accessibility and motion

- Works from 320 px up with no horizontal scrolling.
- Honors `prefers-reduced-motion` by disabling decorative motion and smooth scrolling.
- Controls are real buttons, inputs, and links with visible focus styles and 44 px touch targets.
- Status changes are announced via a live region.

## Credits

Book data and covers from [Open Library](https://openlibrary.org). Brewery data from [Open Brewery DB](https://www.openbrewerydb.org). Please support your local library and neighborhood taprooms.

## License

MIT
