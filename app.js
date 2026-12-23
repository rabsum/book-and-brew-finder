(function () {
  "use strict";

  var MOODS = {
    rainy: { label: "Rainy & reflective", short: "Rainy", subject: "melancholy fiction", blurb: "slow fiction, wet windows" },
    sunlit: { label: "Sunlit escape", short: "Sunlit", subject: "travel writing", blurb: "travel, warmth, open roads" },
    cozy: { label: "Cozy mystery", short: "Cozy", subject: "cozy mystery", blurb: "whodunits by the fire" },
    restless: { label: "Restless adventure", short: "Restless", subject: "adventure stories", blurb: "maps, mountains, momentum" },
    wonder: { label: "Quiet wonder", short: "Wonder", subject: "nature essays", blurb: "nature, science, small marvels" },
    midnight: { label: "Late-night haunt", short: "Midnight", subject: "gothic fiction", blurb: "gothic, eerie, candlelit" }
  };

  var CITIES = ["Portland", "Asheville", "Denver", "Austin", "San Diego", "Brooklyn", "Chicago", "Seattle"];

  var BREWERY_TYPES = {
    micro: "Microbrewery",
    nano: "Nanobrewery",
    regional: "Regional brewery",
    brewpub: "Brewpub",
    large: "Large brewery",
    planning: "In planning",
    bar: "Bar",
    contract: "Contract brewer",
    proprietor: "Proprietor",
    taproom: "Taproom",
    closed: "Closed"
  };

  var KEY_SAVED = "bb.saved.v1";
  var KEY_CACHE = "bb.cache.v1";
  var KEY_LAST = "bb.lastKey.v1";
  var CORS_PROXY = "https://tokenforge-cors-proxy.mrbsm.workers.dev/?url=";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function safeUrl(value) {
    try {
      var url = new URL(String(value), window.location.href);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch (err) {
      return "";
    }
  }

  function readJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* storage may be full or blocked */
    }
  }

  function cacheKey(mood, city) {
    return mood + "|" + String(city || "").trim().toLowerCase();
  }

  function getCache(mood, city) {
    var store = readJSON(KEY_CACHE, { entries: {} });
    return store && store.entries ? store.entries[cacheKey(mood, city)] || null : null;
  }

  function putCache(entry) {
    var store = readJSON(KEY_CACHE, { entries: {} });
    if (!store.entries) store.entries = {};
    store.entries[cacheKey(entry.mood, entry.city)] = entry;
    var keys = Object.keys(store.entries);
    if (keys.length > 8) {
      keys.sort(function (a, b) { return (store.entries[a].ts || 0) - (store.entries[b].ts || 0); });
      keys.slice(0, keys.length - 8).forEach(function (k) { delete store.entries[k]; });
    }
    writeJSON(KEY_CACHE, store);
    writeJSON(KEY_LAST, cacheKey(entry.mood, entry.city));
  }

  var saved = readJSON(KEY_SAVED, []);
  if (!Array.isArray(saved)) saved = [];

  var current = null;
  var lastQuery = null;
  var savedGrid = $("#savedGrid");
  var savedEmpty = $("#savedEmpty");
  var resultArea = $("#resultArea");
  var statusBox = $("#status");
  var form = $("#pairingForm");
  var cityInput = $("#cityInput");
  var findBtn = $("#findBtn");
  var statStrip = $("#statStrip");

  function HttpError(kind, status, message) {
    this.kind = kind;
    this.status = status;
    this.message = message || kind;
  }
  HttpError.prototype = Object.create(Error.prototype);

  function fetchSingleJSON(targetUrl, timeoutMs) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, timeoutMs || 13000);
    return fetch(targetUrl, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store"
    }).then(function (res) {
      if (res.status === 429) throw new HttpError("rate", 429, "Too many requests");
      if (!res.ok) throw new HttpError("http", res.status, "Request failed with " + res.status);
      return res.json();
    }).catch(function (err) {
      if (err && err.name === "AbortError") throw new HttpError("timeout", 0, "The request timed out");
      throw err;
    }).finally(function () {
      clearTimeout(timer);
    });
  }

  function fetchJSON(url, timeoutMs) {
    return fetchSingleJSON(url, timeoutMs).catch(function (directErr) {
      if (!CORS_PROXY || String(url).indexOf(CORS_PROXY) === 0 || (directErr && directErr.status === 429)) {
        throw directErr;
      }
      return fetchSingleJSON(CORS_PROXY + encodeURIComponent(url), timeoutMs);
    });
  }

  function normalizeBook(raw) {
    var cover = Number(raw.cover_i);
    var authors = Array.isArray(raw.author_name) ? raw.author_name.filter(Boolean) : [];
    var subjects = Array.isArray(raw.subject) ? raw.subject.filter(Boolean) : [];
    return {
      key: raw.key || "",
      title: raw.title || "Untitled",
      author: authors.length ? authors.slice(0, 2).join(" & ") : "Author unknown",
      year: raw.first_publish_year || null,
      cover_i: Number.isFinite(cover) && cover > 0 ? cover : null,
      subjects: subjects.slice(0, 18),
      editions: raw.edition_count || null
    };
  }

  function normalizeBrewery(raw) {
    return {
      id: String(raw.id || raw.name || ""),
      name: raw.name || "Unnamed taproom",
      type: String(raw.brewery_type || "").toLowerCase(),
      street: raw.street || "",
      city: raw.city || "",
      state: raw.state || "",
      postal: raw.postal_code || "",
      website: raw.website_url || "",
      phone: raw.phone || ""
    };
  }

  function searchBooks(mood) {
    var query = MOODS[mood] ? MOODS[mood].subject : MOODS.rainy.subject;
    var url = "https://openlibrary.org/search.json?q=" + encodeURIComponent(query) +
      "&language=eng&limit=40&fields=key,title,author_name,first_publish_year,cover_i,subject,edition_count";
    return fetchJSON(url).then(function (data) {
      var docs = Array.isArray(data.docs) ? data.docs : [];
      var books = docs.map(normalizeBook).filter(function (b) {
        return b.title && b.key && /[A-Za-z]/.test(b.title);
      });
      return {
        books: books,
        numFound: Number(data.numFound) || docs.length
      };
    });
  }

  function searchBreweries(city) {
    var url = "https://api.openbrewerydb.org/v1/breweries?by_city=" +
      encodeURIComponent(city) + "&per_page=30";
    return fetchJSON(url).then(function (data) {
      var list = Array.isArray(data) ? data : [];
      return list.map(normalizeBrewery).filter(function (b) { return b.name; });
    });
  }

  function coverUrl(book, size) {
    if (!book || !book.cover_i) return "";
    return "https://covers.openlibrary.org/b/id/" + book.cover_i + "-" + (size || "M") + ".jpg";
  }

  function initials(title) {
    return String(title || "?")
      .replace(/[^\p{L}\p{N} ]/gu, " ")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(function (w) { return w.charAt(0).toUpperCase(); })
      .join("") || "?";
  }

  function coverMarkup(book, cls) {
    var url = coverUrl(book, cls === "saved" ? "S" : "M");
    var fallback = '<span class="cover-fallback" aria-hidden="true">' +
      '<svg class="cf-mark" viewBox="0 0 48 48"><path d="M6 12.5c4.6-2 9.4-1.7 13.8 1v24.8c-4.4-2.7-9.2-3-13.8-1z" fill="currentColor" opacity=".85"/><path d="M42 12.5c-4.6-2-9.4-1.7-13.8 1v24.8c4.4-2.7 9.2-3 13.8-1z" fill="currentColor" opacity=".6"/></svg>' +
      '<span class="cf-title">' + esc(book.title) + '</span>' +
      '<span class="cf-author">' + esc(book.author) + '</span>' +
      '</span>';
    var img = url
      ? '<img src="' + esc(url) + '" alt="Cover of ' + esc(book.title) + '" loading="lazy" decoding="async" onerror="this.remove()">'
      : "";
    return fallback + img;
  }

  function addressLine(b) {
    var tail = [b.city, b.state].filter(Boolean).join(", ");
    if (b.postal) tail = (tail ? tail + " " : "") + b.postal;
    var parts = [];
    if (b.street) parts.push(b.street);
    if (tail) parts.push(tail);
    return parts.join(" · ") || "Street address not listed";
  }

  function bookTags(book) {
    var tags = book.subjects
      .filter(function (s) { return s.length <= 26; })
      .slice(0, 3);
    if (!tags.length && book.year) tags.push("First published " + book.year);
    if (!tags.length && book.editions) tags.push(book.editions + " editions");
    return tags.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
  }

  function pairingId(book, brewery, mood) {
    return [mood, book.key, brewery.id].join("::");
  }

  function pickPair(result) {
    var books = result.books;
    var withCover = books.filter(function (b) { return b.cover_i; });
    var pool = withCover.length ? withCover : books;
    var book = pool[Math.floor(Math.random() * pool.length)];
    var brewery = result.breweries[Math.floor(Math.random() * result.breweries.length)];
    return { book: book, brewery: brewery };
  }

  function pickDifferent(result, previous) {
    var next = null;
    for (var i = 0; i < 14; i += 1) {
      next = pickPair(result);
      if (!previous || next.book.key !== previous.book.key || next.brewery.id !== previous.brewery.id) break;
    }
    return next;
  }

  function pairingMarkup(result, pair, fromCache) {
    var mood = MOODS[result.mood] || MOODS.rainy;
    var book = pair.book;
    var brewery = pair.brewery;
    var typeLabel = BREWERY_TYPES[brewery.type] || (brewery.type ? brewery.type.replace(/-/g, " ") : "Taproom");
    var website = safeUrl(brewery.website);
    var phone = String(brewery.phone || "").replace(/[^\d+]/g, "");
    var bookHref = book.key ? "https://openlibrary.org" + (book.key.charAt(0) === "/" ? "" : "/") + book.key : "";
    var id = pairingId(book, brewery, result.mood);
    var isKept = saved.some(function (s) { return s.id === id; });
    var stamp = new Date(result.ts || Date.now());

    return '' +
      '<article class="pairing" aria-label="Book and brewery pairing">' +
        '<header class="pairing-head">' +
          '<span class="mood-stamp">' +
            '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4h9v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM13 6h2a2.5 2.5 0 0 1 0 5h-2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>' +
            esc(mood.short) +
          '</span>' +
          '<span class="pairing-loc">' +
            '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 18s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="8" r="2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' +
            esc(brewery.city || result.city) + (brewery.state ? ", " + esc(brewery.state) : "") +
          '</span>' +
          (fromCache ? '<span class="cache-tag">cached</span>' : '') +
          '<div class="pairing-actions">' +
            '<button class="btn btn-ghost btn-small" type="button" data-action="remix">Remix</button>' +
            '<button class="btn btn-primary btn-small" type="button" data-action="save"' + (isKept ? ' disabled' : '') + '>' +
              (isKept ? 'Kept ✓' : 'Keep this pairing') +
            '</button>' +
          '</div>' +
        '</header>' +
        '<div class="pairing-body">' +
          '<div class="pairing-book">' +
            '<div class="book-cover">' + coverMarkup(book) + '</div>' +
            '<div class="book-meta">' +
              '<span class="book-eyebrow">The book · Open Library</span>' +
              '<h3 class="book-title">' + esc(book.title) + '</h3>' +
              '<p class="book-author">' + esc(book.author) + (book.year ? " · " + esc(book.year) : "") + '</p>' +
              '<ul class="book-tags">' + bookTags(book) + '</ul>' +
              (bookHref ? '<a class="book-link" href="' + esc(bookHref) + '" target="_blank" rel="noopener">Read more on Open Library <span aria-hidden="true">↗</span></a>' : '') +
            '</div>' +
          '</div>' +
          '<div class="pairing-divider" aria-hidden="true">' +
            '<svg viewBox="0 0 20 20"><path d="M3 5h10v6a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM13 7h2a2 2 0 0 1 0 4h-2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>' +
            '<span>meet your reading spot</span>' +
          '</div>' +
          '<div class="pairing-brew">' +
            '<span class="brew-eyebrow">The reading spot · Open Brewery DB</span>' +
            '<h3 class="brew-name">' + esc(brewery.name) + '</h3>' +
            '<span class="brew-type">' +
              '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 8c0-2 2-3 6-3s6 1 6 3v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4 9h12" stroke="currentColor" stroke-width="1.5"/></svg>' +
              esc(typeLabel) +
            '</span>' +
            '<p class="brew-address">' + esc(addressLine(brewery)) + '</p>' +
            '<div class="brew-links">' +
              (website ? '<a class="btn btn-ghost btn-small" href="' + esc(website) + '" target="_blank" rel="noopener">Visit website <span aria-hidden="true">↗</span></a>' : '') +
              (phone ? '<a class="btn btn-ghost btn-small" href="tel:' + esc(phone) + '">Call</a>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<footer class="pairing-foot">' +
          '<span>Paired ' + esc(stamp.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })) + '</span>' +
          '<span class="spacer"></span>' +
          '<span>Books via Open Library · Places via Open Brewery DB</span>' +
        '</footer>' +
      '</article>';
  }

  function animateIn(el) {
    if (!el) return;
    if (window.gsap && !reduceMotion.matches) {
      window.gsap.fromTo(el, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.55, ease: "power3.out", clearProps: "opacity,transform" });
    }
  }

  function renderResult(result, opts) {
    opts = opts || {};
    var pair = opts.pair || pickPair(result);
    resultArea.innerHTML = pairingMarkup(result, pair, opts.fromCache);
    current = {
      result: result,
      pair: pair,
      fromCache: !!opts.fromCache,
      id: pairingId(pair.book, pair.brewery, result.mood)
    };
    if (opts.animate !== false) animateIn(resultArea.firstElementChild);
    updateStats(result);
    updateSaveButton();
  }

  function updateStats(result) {
    if (statStrip) statStrip.hidden = false;
    if (result) {
      animateCount($("#statBooks"), result.numFound || result.books.length);
      animateCount($("#statBreweries"), result.breweries.length);
    }
    animateCount($("#statSaved"), saved.length);
  }

  function animateCount(el, to) {
    if (!el) return;
    to = Number(to) || 0;
    var from = Number(el.getAttribute("data-count") || 0);
    el.setAttribute("data-count", String(to));
    if (reduceMotion.matches || from === to) {
      el.textContent = to.toLocaleString();
      return;
    }
    var start = performance.now();
    var duration = 750;
    if (el._countRaf) cancelAnimationFrame(el._countRaf);
    function step(now) {
      var p = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(from + (to - from) * eased).toLocaleString();
      if (p < 1) {
        el._countRaf = requestAnimationFrame(step);
      } else {
        el.textContent = to.toLocaleString();
      }
    }
    el._countRaf = requestAnimationFrame(step);
  }

  function skeletonMarkup() {
    return '<div class="skeleton-wrap" aria-hidden="true">' +
      [0, 1].map(function () {
        return '<div class="skeleton-card"><div class="sk-cover"></div><div class="sk-lines">' +
          '<div class="sk-line w-45"></div><div class="sk-line w-90"></div><div class="sk-line w-70"></div><div class="sk-pill"></div>' +
          '</div></div>';
      }).join("") + '</div>';
  }

  function setLoading(isLoading) {
    if (!findBtn) return;
    findBtn.disabled = isLoading;
    var label = findBtn.querySelector(".btn-label");
    if (label) label.textContent = isLoading ? "Searching…" : "Find my pairing";
  }

  function noticeMarkup(kind, title, body, retry) {
    var icon = kind === "offline"
      ? '<svg class="notice-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9a12 12 0 0 1 16 0M7 12.5a8 8 0 0 1 10 0M10 16a3 3 0 0 1 4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4 4l16 16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
      : kind === "error"
        ? '<svg class="notice-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8v6M12 17.5v.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M12 3l9 16H3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>'
        : '<svg class="notice-icon spin" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    return '<div class="notice ' + kind + '">' + icon + '<span><strong>' + esc(title) + '</strong> ' + esc(body) + '</span>' +
      (retry ? '<button class="btn btn-ghost btn-small" type="button" data-action="retry">Try again</button>' : '') +
      '</div>';
  }

  function setStatus(html) {
    if (statusBox) statusBox.innerHTML = html || "";
  }

  function handleSearchError(err) {
    var city = lastQuery ? lastQuery.city : "";
    var mood = lastQuery ? lastQuery.mood : "rainy";
    var cached = lastQuery ? getCache(mood, city) : null;

    if (cached) {
      setStatus(noticeMarkup(
        "error",
        err.kind === "rate" ? "The shelves are busy." : "Live search hiccuped.",
        "Showing your last good pairing for " + city + " instead.",
        true
      ));
      renderResult(cached, { fromCache: true });
      return;
    }

    var title = err.kind === "rate" ? "Too many requests." : "We couldn't reach the shelves.";
    var body = err.kind === "rate"
      ? "Open Library or Open Brewery DB asked us to slow down. Give it a moment, then try again."
      : navigator.onLine === false
        ? "You appear to be offline. Reconnect and try again."
        : "One of the public APIs didn't answer. Check your connection and try again.";
    setStatus(noticeMarkup(err.kind === "rate" ? "error" : (navigator.onLine === false ? "offline" : "error"), title, body, true));
    resultArea.innerHTML = "";
  }

  function runSearch(mood, city) {
    var cleanCity = String(city || "").trim().slice(0, 60);
    if (!cleanCity) {
      setStatus(noticeMarkup("error", "Name a town first.", "Type a city or tap one of the suggestions, then try again.", false));
      cityInput.focus();
      return;
    }
    if (!MOODS[mood]) mood = "rainy";

    lastQuery = { mood: mood, city: cleanCity };
    setStatus(noticeMarkup("loading", "Searching the shelves…", "Asking Open Library and Open Brewery DB for a good match.", false));
    resultArea.innerHTML = skeletonMarkup();
    setLoading(true);

    if (navigator.onLine === false) {
      var offlineCached = getCache(mood, cleanCity);
      setLoading(false);
      if (offlineCached) {
        setStatus(noticeMarkup("offline", "You're offline.", "Showing your last good pairing for " + cleanCity + ".", false));
        renderResult(offlineCached, { fromCache: true });
      } else {
        setStatus(noticeMarkup("offline", "You're offline.", "Reconnect to search Open Library and Open Brewery DB.", true));
        resultArea.innerHTML = "";
      }
      return;
    }

    Promise.all([searchBooks(mood), searchBreweries(cleanCity)]).then(function (out) {
      var books = out[0].books;
      var breweries = out[1];
      if (!books.length) throw new HttpError("empty-books", 0, "No books");
      if (!breweries.length) throw new HttpError("empty-breweries", 0, "No breweries");

      var result = {
        mood: mood,
        city: cleanCity,
        books: books,
        breweries: breweries,
        numFound: out[0].numFound,
        ts: Date.now()
      };
      putCache(result);
      setLoading(false);
      setStatus("");
      renderResult(result, { animate: true });
    }).catch(function (err) {
      setLoading(false);
      if (err && err.kind === "empty-books") {
        setStatus(noticeMarkup("error", "No books answered that mood.", "Try another mood — the shelf is wide.", false));
        resultArea.innerHTML = "";
        return;
      }
      if (err && err.kind === "empty-breweries") {
        setStatus(noticeMarkup("error", "No taprooms in " + cleanCity + " yet.", "Try a nearby larger city, or pick one of the suggestions above.", true));
        resultArea.innerHTML = "";
        return;
      }
      handleSearchError(err || new HttpError("network", 0, "Network error"));
    });
  }

  function updateSaveButton() {
    if (!current) return;
    var btn = $('[data-action="save"]', resultArea);
    if (!btn) return;
    var kept = saved.some(function (s) { return s.id === current.id; });
    btn.disabled = kept;
    btn.textContent = kept ? "Kept ✓" : "Keep this pairing";
  }

  function savePairing() {
    if (!current) return;
    if (saved.some(function (s) { return s.id === current.id; })) {
      setStatus(noticeMarkup("info", "Already kept.", "This pairing is on your keeper shelf.", false));
      updateSaveButton();
      return;
    }
    var r = current.result;
    var b = current.pair.book;
    var w = current.pair.brewery;
    saved.unshift({
      id: current.id,
      mood: r.mood,
      city: r.city,
      savedAt: Date.now(),
      book: {
        key: b.key,
        title: b.title,
        author: b.author,
        year: b.year,
        cover_i: b.cover_i
      },
      brewery: {
        id: w.id,
        name: w.name,
        type: w.type,
        street: w.street,
        city: w.city,
        state: w.state,
        postal: w.postal,
        website: w.website,
        phone: w.phone
      }
    });
    if (saved.length > 24) saved = saved.slice(0, 24);
    writeJSON(KEY_SAVED, saved);
    renderSaved();
    updateSaveButton();
    updateStats(current.result);
    setStatus(noticeMarkup("info", "Kept.", "Find it again under Saved pairings whenever you like.", false));
  }

  function removeSaved(id) {
    saved = saved.filter(function (s) { return s.id !== id; });
    writeJSON(KEY_SAVED, saved);
    renderSaved();
    updateSaveButton();
    updateStats(current ? current.result : null);
  }

  function savedCardMarkup(item) {
    var mood = MOODS[item.mood] || MOODS.rainy;
    var book = item.book || {};
    var brew = item.brewery || {};
    var website = safeUrl(brew.website);
    var bookHref = book.key ? "https://openlibrary.org" + (book.key.charAt(0) === "/" ? "" : "/") + book.key : "";
    var date = new Date(item.savedAt || Date.now());
    return '<article class="saved-card">' +
      '<div class="saved-top">' +
        '<div class="saved-cover">' + coverMarkup(book, "saved") + '</div>' +
        '<div class="saved-titles">' +
          '<h3>' + esc(book.title || "Untitled") + '</h3>' +
          '<span class="saved-brew">' + esc(book.author || "Author unknown") + '</span>' +
          '<div class="saved-meta">' +
            '<span>' + esc(mood.short) + '</span><span class="dot" aria-hidden="true">·</span>' +
            '<span>' + esc(brew.city || item.city || "") + '</span><span class="dot" aria-hidden="true">·</span>' +
            '<span>' + esc(date.toLocaleDateString(undefined, { month: "short", day: "numeric" })) + '</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<p class="saved-brew"><strong>' + esc(brew.name || "Reading spot") + '</strong><br>' + esc(addressLine(brew)) + '</p>' +
      '<div class="saved-actions">' +
        (bookHref ? '<a class="btn btn-ghost btn-small" href="' + esc(bookHref) + '" target="_blank" rel="noopener">Book</a>' : '') +
        (website ? '<a class="btn btn-ghost btn-small" href="' + esc(website) + '" target="_blank" rel="noopener">Taproom</a>' : '') +
        '<button class="icon-btn" type="button" data-remove="' + esc(item.id) + '" aria-label="Remove ' + esc(book.title || "pairing") + ' from saved">' +
          '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6M8.5 9v4.5M11.5 9v4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</button>' +
      '</div>' +
    '</article>';
  }

  function renderSaved() {
    if (!savedGrid) return;
    savedGrid.innerHTML = saved.map(savedCardMarkup).join("");
    if (savedEmpty) savedEmpty.hidden = saved.length > 0;
    var navCount = $("#navSavedCount");
    if (navCount) navCount.textContent = String(saved.length);
    animateCount($("#statSaved"), saved.length);
  }

  function initReveal() {
    var items = $$(".reveal");
    if (!("IntersectionObserver" in window) || reduceMotion.matches) {
      items.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    items.forEach(function (el) { io.observe(el); });
  }

  function initMotion() {
    if (!window.gsap || reduceMotion.matches) return;
    window.gsap.from(".hero-copy > *", {
      y: 24,
      opacity: 0,
      duration: 0.75,
      stagger: 0.075,
      ease: "power3.out",
      clearProps: "all"
    });
    if (window.ScrollTrigger) {
      window.gsap.registerPlugin(window.ScrollTrigger);
      window.gsap.to(".hero-art", {
        y: -26,
        ease: "none",
        scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: 0.6 }
      });
      window.gsap.to(".scroll-cue", {
        opacity: 0,
        scrollTrigger: { trigger: ".hero", start: "120 top", end: "340 top", scrub: true }
      });
    }
  }

  function initTilt() {
    var frame = $("#artTilt");
    if (!frame || !finePointer.matches || reduceMotion.matches) return;
    var raf = null;
    var target = { x: 0, y: 0 };
    var shown = { x: 0, y: 0 };

    function loop() {
      shown.x += (target.x - shown.x) * 0.14;
      shown.y += (target.y - shown.y) * 0.14;
      frame.style.transform = "perspective(900px) rotateX(" + shown.y.toFixed(2) + "deg) rotateY(" + shown.x.toFixed(2) + "deg)";
      if (Math.abs(target.x - shown.x) > 0.05 || Math.abs(target.y - shown.y) > 0.05) {
        raf = requestAnimationFrame(loop);
      } else {
        raf = null;
      }
    }

    frame.addEventListener("pointermove", function (event) {
      var rect = frame.getBoundingClientRect();
      var px = (event.clientX - rect.left) / rect.width - 0.5;
      var py = (event.clientY - rect.top) / rect.height - 0.5;
      target.x = px * 7;
      target.y = -py * 6;
      if (!raf) raf = requestAnimationFrame(loop);
    });
    frame.addEventListener("pointerleave", function () {
      target.x = 0;
      target.y = 0;
      if (!raf) raf = requestAnimationFrame(loop);
    });
  }

  function initAmbient() {
    var canvas = $("#ambient");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var motes = [];
    var width = 0;
    var height = 0;
    var dpr = 1;
    var raf = null;
    var onScreen = true;

    function build() {
      var count = width < 620 ? 16 : 34;
      motes = [];
      for (var i = 0; i < count; i += 1) {
        motes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 1 + Math.random() * 2.4,
          vy: -(0.08 + Math.random() * 0.22),
          vx: (Math.random() - 0.5) * 0.1,
          a: 0.12 + Math.random() * 0.3,
          warm: Math.random() > 0.45,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    function draw(animate, dt) {
      ctx.clearRect(0, 0, width, height);
      for (var i = 0; i < motes.length; i += 1) {
        var m = motes[i];
        if (animate) {
          m.x += m.vx * dt * 0.06;
          m.y += m.vy * dt * 0.06;
          m.phase += dt * 0.0012;
          if (m.y < -8) { m.y = height + 8; m.x = Math.random() * width; }
          if (m.x < -8) m.x = width + 8;
          if (m.x > width + 8) m.x = -8;
        }
        var alpha = m.a * (animate ? 0.65 + 0.35 * Math.sin(m.phase) : 1);
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = m.warm
          ? "rgba(178, 90, 29, " + alpha.toFixed(3) + ")"
          : "rgba(47, 76, 64, " + alpha.toFixed(3) + ")";
        ctx.fill();
      }
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
      if (reduceMotion.matches || !onScreen) draw(false, 0);
    }

    function loop(now) {
      if (!onScreen || document.hidden) {
        raf = null;
        return;
      }
      if (!loop.last) loop.last = now;
      var dt = Math.min(48, now - loop.last);
      loop.last = now;
      draw(true, dt);
      raf = requestAnimationFrame(loop);
    }

    function start() {
      if (reduceMotion.matches || raf) return;
      loop.last = 0;
      raf = requestAnimationFrame(loop);
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = null;
    }

    resize();
    if (!reduceMotion.matches) start();
    draw(reduceMotion.matches, 0);

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 160);
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop();
      else if (onScreen) start();
    });

    if ("IntersectionObserver" in window) {
      var hero = $(".hero");
      if (hero) {
        new IntersectionObserver(function (entries) {
          onScreen = entries[0].isIntersecting;
          if (onScreen) start();
          else stop();
        }, { threshold: 0 }).observe(hero);
      }
    }

    reduceMotion.addEventListener && reduceMotion.addEventListener("change", function () {
      if (reduceMotion.matches) { stop(); draw(false, 0); }
      else start();
    });
  }

  function restoreLast() {
    var lastKey = null;
    try { lastKey = window.localStorage.getItem(KEY_LAST); } catch (err) { lastKey = null; }
    if (!lastKey) return;
    var parts = lastKey.split("|");
    var mood = parts[0];
    var city = parts.slice(1).join("|");
    if (!MOODS[mood] || !city) return;
    var cached = getCache(mood, city);
    if (!cached) return;
    var radio = form ? form.querySelector('input[name="mood"][value="' + mood + '"]') : null;
    if (radio) radio.checked = true;
    if (cityInput) cityInput.value = city;
    setStatus(noticeMarkup("info", "Welcome back.", "Here's your last pairing for " + city + ". Press Find for a fresh one.", false));
    renderResult(cached, { fromCache: true, animate: false });
  }

  function initForm() {
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var checked = form.querySelector('input[name="mood"]:checked');
      runSearch(checked ? checked.value : "rainy", cityInput ? cityInput.value : "");
    });

    $$(".chip[data-city]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var city = chip.getAttribute("data-city");
        if (cityInput) cityInput.value = city;
        var checked = form.querySelector('input[name="mood"]:checked');
        runSearch(checked ? checked.value : "rainy", city);
      });
    });

    if (cityInput) {
      cityInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true }));
        }
      });
    }
  }

  function initResultEvents() {
    if (!resultArea) return;
    resultArea.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-action]");
      if (!btn) return;
      var action = btn.getAttribute("data-action");
      if (action === "remix" && current) {
        var pair = pickDifferent(current.result, current.pair);
        current.pair = pair;
        current.id = pairingId(pair.book, pair.brewery, current.result.mood);
        resultArea.innerHTML = pairingMarkup(current.result, pair, current.fromCache);
        animateIn(resultArea.firstElementChild);
        updateSaveButton();
      } else if (action === "save") {
        savePairing();
      } else if (action === "retry" && lastQuery) {
        runSearch(lastQuery.mood, lastQuery.city);
      }
    });
  }

  function initSavedEvents() {
    if (!savedGrid) return;
    savedGrid.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-remove]");
      if (btn) removeSaved(btn.getAttribute("data-remove"));
    });
  }

  function initOnlineState() {
    window.addEventListener("online", function () {
      if (statusBox && statusBox.querySelector(".notice.offline")) {
        setStatus(noticeMarkup("info", "Back online.", "Press Find for a fresh pairing.", false));
      }
    });
    window.addEventListener("offline", function () {
      setStatus(noticeMarkup("offline", "You're offline.", "Your last good pairing stays available on this device.", false));
    });
  }

  function initMeta() {
    var moods = $("#metaMoods");
    var cities = $("#metaCities");
    if (moods) moods.textContent = String(Object.keys(MOODS).length);
    if (cities) cities.textContent = String(CITIES.length);
    var navCount = $("#navSavedCount");
    if (navCount) navCount.textContent = String(saved.length);
  }

  document.documentElement.classList.remove("no-js");
  initMeta();
  renderSaved();
  initReveal();
  initMotion();
  initTilt();
  initAmbient();
  initForm();
  initResultEvents();
  initSavedEvents();
  initOnlineState();
  restoreLast();
})();
