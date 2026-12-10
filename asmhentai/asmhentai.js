/// <reference path="../lunaris.d.ts" />
// AsmHentai, a doujinshi and manga gallery site. Search and gallery pages are
// plain HTML; the gallery page lists a page count and the CDN folder, from
// which the reader's page URLs follow a simple numbered pattern.

const BASE = "https://asmhentai.com";
const IMAGES = "https://images.asmhentai.com";

/** @param {string} url */
function get(url) {
  const res = fetch(url);
  if (res.status !== 200) throw new Error(`AsmHentai: HTTP ${res.status}`);
  return res.text;
}

/** @param {string} href */
const absolute = (href) =>
  href.startsWith("//") ? `https:${href}` : href.startsWith("http") ? href : BASE + href;

/** @param {string} text */
const clean = (text) => text.replace(/\s+/g, " ").trim();

/** The gallery number from a /g/<id>/ URL. @param {string} url */
function galleryId(url) {
  const m = url.match(/\/g\/(\d+)/);
  if (!m) throw new Error(`AsmHentai: not a gallery URL: ${url}`);
  return m[1];
}

/** @param {string} url */
function galleryPage(url) {
  return html(get(`${BASE}/g/${galleryId(url)}/`));
}

/** The gallery cards of a search or listing page. @param {string} url */
function cards(url) {
  return html(get(url))
    .select(".preview_item")
    .flatMap((card) => {
      const link = card.querySelector(".cpt a") ?? card.querySelector('a[href^="/g/"]');
      const title = card.querySelector(".caption")?.text();
      if (!link || !title) return [];
      const cover = card.querySelector(".image img[data-src]")?.getAttribute("data-src");
      return [
        {
          title,
          url: absolute(link.getAttribute("href") ?? ""),
          cover: cover ? absolute(cover) : undefined,
          kind: /** @type {Kind} */ ("manga"),
        },
      ];
    });
}

extension({
  info: {
    id: "asmhentai",
    name: "AsmHentai",
    lang: "multi",
    kinds: ["manga"],
    version: "1.1.0",
    api: 2,
    content: "nsfw",
    site: BASE,
  },

  search(query, page) {
    return cards(`${BASE}/search/?q=${encodeURIComponent(query.trim())}&page=${page}`);
  },

  // The home page lists the newest galleries; the site has no popular list.
  latest(page) {
    return cards(`${BASE}/?page=${page}`);
  },

  chapters(url) {
    const doc = galleryPage(url);
    const title = doc.querySelector(".info h1")?.text();
    if (!title) throw new Error("AsmHentai: this gallery has no title");
    return [{ title, url: `${BASE}/g/${galleryId(url)}/` }];
  },

  details(url) {
    const doc = galleryPage(url);
    const info = doc.querySelector(".book_page .info") ?? doc;
    /** @type {string[]} */
    const tags = [];
    let artists = "";
    for (const block of info.select(".tags")) {
      const label = block.querySelector("h3")?.text().replace(/:$/, "").trim().toLowerCase();
      if (!label) continue;
      const names = block
        .select(".tag_list .badge.tag")
        .map((badge) => clean(badge.text().replace(/\(\s*[\d,]+\s*\)\s*$/, "")))
        .filter(Boolean);
      if (label === "artist" || label === "artists") {
        artists = names.join(", ");
      } else if (label !== "groups") {
        tags.push(...names);
      }
    }
    const alt = info.querySelector("h2")?.text();
    return {
      tags,
      author: artists || undefined,
      artist: artists || undefined,
      altTitles: alt && alt !== info.querySelector("h1")?.text() ? [alt] : undefined,
    };
  },

  pages(url) {
    const doc = galleryPage(url);
    const cover = doc.querySelector('img[data-src*="/cover."]')?.getAttribute("data-src") ?? "";
    const folder = cover.match(/images\.asmhentai\.com\/([^/]+)\/(\d+)\//);
    const count = Number(
      doc.querySelector(".pages h3")?.text().match(/(\d+)/)?.[1] ?? 0,
    );
    if (!folder || !count) throw new Error("AsmHentai: this gallery has no pages");
    const pages = [];
    for (let n = 1; n <= count; n++) {
      pages.push(`${IMAGES}/${folder[1]}/${folder[2]}/${n}.jpg`);
    }
    return pages;
  },
});
