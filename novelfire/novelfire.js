/// <reference path="../lunaris.d.ts" />
// NovelFire, a web novel catalogue. Search, book pages and the reader are plain
// HTML; the full chapter list is spread over 100-chapter pages.

const BASE = "https://novelfire.net";

/** @param {string} url */
function get(url) {
  const res = fetch(url);
  if (res.status !== 200) throw new Error(`NovelFire: HTTP ${res.status}`);
  return res.text;
}

/** @param {string} href */
const absolute = (href) => (href.startsWith("http") ? href : BASE + href);

/** @param {string} text */
const clean = (text) => text.replace(/\s+/g, " ").trim();

/** "30.1K" as 30100. @param {string} text */
function count(text) {
  const m = clean(text).match(/([\d.]+)\s*([KMB]?)/i);
  if (!m) return undefined;
  const scale = { K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()] ?? 1;
  return Math.round(Number(m[1]) * scale) || undefined;
}

/** @param {string} url */
function bookPath(url) {
  const m = url.match(/\/book\/([^/?#]+)/);
  if (!m) throw new Error(`NovelFire: not a book URL: ${url}`);
  return m[1];
}

/** The novels of a search or listing page. @param {string} path */
function novels(path) {
  return html(get(BASE + path))
    .select("li.novel-item")
    .flatMap((item) => {
      const link = item.querySelector('a[href^="/book/"]');
      const title = item.querySelector("h4.novel-title")?.text();
      if (!link || !title) return [];
      // Listing pages load covers lazily, from data-src.
      const img = item.querySelector("img");
      const cover = img?.getAttribute("data-src") || img?.getAttribute("src");
      return [
        {
          title,
          url: absolute(link.getAttribute("href") ?? ""),
          cover: cover ? absolute(cover) : undefined,
        },
      ];
    });
}

extension({
  info: {
    id: "novelfire",
    name: "NovelFire",
    lang: "en",
    kinds: ["novel"],
    version: "1.1.0",
    api: 2,
    content: "mixed",
    site: BASE,
  },

  search(query, page) {
    return novels(`/search?keyword=${encodeURIComponent(query.trim())}&page=${page}`);
  },

  popular(page) {
    return novels(`/genre-all/sort-popular/status-all/all-novel?page=${page}`);
  },

  latest(page) {
    return novels(`/latest-release-novels?page=${page}`);
  },

  chapters(url) {
    const path = bookPath(url);
    /** @type {Map<string, { title: string, url: string }>} */
    const found = new Map();
    // The list pages hold 100 chapters each; the last page repeats the newest
    // chapter in the page header, which the dedupe takes care of.
    for (let page = 1; page <= 60; page++) {
      const doc = html(get(`${BASE}/book/${path}/chapters?page=${page}`));
      let added = 0;
      for (const link of doc.select('a[href^="/book/"]')) {
        const href = link.getAttribute("href") ?? "";
        if (!/\/chapter-\d+$/.test(href) || found.has(href)) continue;
        found.set(href, { title: link.text(), url: absolute(href) });
        added++;
      }
      if (!added) break;
    }
    return [...found.values()].sort(
      (a, b) => Number(b.url.match(/chapter-(\d+)/)?.[1]) - Number(a.url.match(/chapter-(\d+)/)?.[1]),
    );
  },

  details(url) {
    const doc = html(get(url));
    const status = doc.querySelector(".header-stats .ongoing, .header-stats .completed");
    const summary = doc.querySelector(".summary");
    return {
      description:
        clean(
          summary?.text().replace(/^summary\s*/i, "").replace(/\s*show more$/i, "") ?? "",
        ) || undefined,
      tags: doc.select(".categories li a").map((a) => a.text()),
      status: status ? clean(status.text()).toLowerCase() : undefined,
      author: doc.querySelector(".author a")?.text() || undefined,
      // The site rates out of 5; Lunaris shows ratings out of 10.
      rating: Number(doc.querySelector(".rating .nub")?.text()) * 2 || undefined,
      bookmarks: count(doc.select(".header-stats span")[2]?.text() ?? ""),
    };
  },

  pages() {
    return [];
  },

  text(url) {
    const doc = html(get(url));
    // The container also holds ads and reader controls: keep the prose paragraphs.
    const paragraphs = doc.select("#chapter-container p");
    if (!paragraphs.length) throw new Error("NovelFire: this chapter has no text");
    return paragraphs.map((p) => `<p>${p.html()}</p>`).join("");
  },
});
