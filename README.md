# book-and-brew-finder

Pair a reading mood with a book from Open Library and a nearby brewery from Open Brewery DB.

## Live demo

After publishing, the site is served from GitHub Pages (GitHub Actions source).

## Development

```bash
test -f index.html && grep -qi '<title>' index.html && for f in *.js; do node --check "$f" || exit 1; done
```

## License

MIT
