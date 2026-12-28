/// <reference path="../lunaris.d.ts" />
// MangaPill, a general manga and manhua catalogue. Its reader pages are plain HTML
// with the full page list in data-src attributes.

const BASE = "https://mangapill.com";

/** @param {string} path */
function get(path) {
  const res = fetch(BASE + path);
  if (res.status !== 200) throw new Error(`MangaPill: HTTP ${res.status}`);
  return res.text;
}

/** @param {string} href */
const absolute = (href) => (href.startsWith("http") ? href : BASE + href);

/** @param {string} text */
const clean = (text) => text.replace(/\s+/g, " ").trim();

/** @param {string} text */
function kindOf(text) {
  const kind = text.trim().toLowerCase();
  if (kind === "manhua") return /** @type {Kind} */ ("manhua");
  if (kind === "manga" || kind === "one-shot" || kind === "doujinshi" || kind === "oel")
    return /** @type {Kind} */ ("manga");
  return undefined;
}

const STATUS = /** @type {Record<string, string>} */ ({
  publishing: "ongoing",
  finished: "completed",
  "on hiatus": "hiatus",
  discontinued: "cancelled",
});

/**
 * The title cards of the search grid, or of the home page's trending one.
 * @param {string} path @param {string[]} words kept only when every one is in the title
 */
function cards(path, words) {
  return html(get(path))
    .select("div.my-3.grid > div")
    .flatMap((card) => {
      const link = card.querySelector('a[href^="/manga/"]');
      const title = card.querySelector("div.font-black")?.text();
      if (!link || !title) return [];
      const alt = card.querySelector("div.text-secondary")?.text() ?? "";
      const haystack = `${title} ${alt}`.toLowerCase();
      if (words.length && !words.every((w) => haystack.includes(w))) return [];
      // The site keeps a "novel" type that its reader does not serve.
      const type = card.querySelector("div.bg-purple-500")?.text() ?? "";
      if (type.trim().toLowerCase() === "novel") return [];
      return [
        {
          title,
          url: absolute(link.getAttribute("href") ?? ""),
          cover: card.querySelector("img[data-src]")?.getAttribute("data-src") ?? undefined,
          kind: kindOf(type),
        },
      ];
    });
}

extension({
  info: {
    id: "mangapill",
    name: "MangaPill",
    lang: "en",
    kinds: ["manga", "manhua"],
    version: "1.1.1",
    api: 2,
    content: "mixed",
    site: BASE,
  },

  search(query, page) {
    // The site lists real matches first and then pads the same grid with
    // unrelated titles, so keep only what the query words appear in.
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return cards(`/search?q=${encodeURIComponent(query.trim())}&page=${page}`, words);
  },

  // The home page's "Trending" titles: one page.
  popular(page) {
    return page > 1 ? [] : cards("/", []);
  },

  // The titles of the newest chapters: one page.
  latest(page) {
    if (page > 1) return [];
    /** @type {Item[]} */
    const items = [];
    for (const card of html(get("/chapters")).select("div.grid > div")) {
      const link = card.querySelector('a[href^="/manga/"]');
      const url = absolute(link?.getAttribute("href") ?? "");
      if (!link || items.some((item) => item.url === url)) continue;
      const cover = card.querySelector("img[data-src]")?.getAttribute("data-src");
      items.push({ title: clean(link.text()), url, cover: cover ?? undefined });
    }
    return items;
  },

  chapters(url) {
    const doc = html(get(url.replace(BASE, "")));
    return doc.select('a[href^="/chapters/"]').map((a) => ({
      title: a.text(),
      url: absolute(a.getAttribute("href") ?? ""),
    }));
  },

  details(url) {
    const doc = html(get(url.replace(BASE, "")));
    /** @type {Record<string, string>} */
    const fields = {};
    for (const box of doc.select("div.grid > div")) {
      const key = box.querySelector("label")?.text();
      if (key) fields[key] = clean(box.text().slice(key.length));
    }
    return {
      description: clean(doc.querySelector("p.text--secondary")?.text() ?? "") || undefined,
      tags: doc.select('a[href^="/search?genre="]').map((a) => a.text()),
      status: STATUS[fields["Status"]?.toLowerCase() ?? ""] ?? fields["Status"]?.toLowerCase(),
    };
  },

  pages(url) {
    const doc = html(get(url.replace(BASE, "")));
    const pages = doc
      .select("img.js-page")
      .map((img) => img.getAttribute("data-src") || img.getAttribute("src") || "");
    if (!pages.length) throw new Error("MangaPill: this chapter has no pages");
    return pages;
  },
});
