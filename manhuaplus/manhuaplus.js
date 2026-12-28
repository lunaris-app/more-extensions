/// <reference path="../lunaris.d.ts" />
// ManhuaPlus, a manhua catalogue on a Madara (WordPress) theme. Search, chapter
// lists and reader pages are all plain HTML.

const BASE = "https://manhuaplus.com";

/** @param {string} url */
function get(url) {
  const res = fetch(url);
  if (res.status !== 200) throw new Error(`ManhuaPlus: HTTP ${res.status}`);
  return res.text;
}

/** @param {string} text */
const clean = (text) => text.replace(/\s+/g, " ").trim();

// Folders the site lists as chapters by mistake, with no pages in them.
const STRAY = /^(mu-plugins|[a-z]\d)$/i;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "November 23, 2023" as "2023-11-23"; anything else is left out. @param {string} text */
function isoDate(text) {
  const m = clean(text).match(/^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/);
  if (!m) return undefined;
  const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1;
  if (!month) return undefined;
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

/** A page of the site's title list. @param {"views" | "latest"} order @param {number} page */
function titles(order, page) {
  const res = fetch(`${BASE}/manga/${page > 1 ? `page/${page}/` : ""}?m_orderby=${order}`);
  // WordPress answers 404 past the last page.
  if (res.status === 404 && page > 1) return [];
  if (res.status !== 200) throw new Error(`ManhuaPlus: HTTP ${res.status}`);
  return html(res.text)
    .select(".page-item-detail")
    .flatMap((card) => {
      const link = card.querySelector(".post-title a");
      const title = link?.text();
      if (!link || !title) return [];
      const img = card.querySelector("img");
      const cover = img?.getAttribute("data-src") || img?.getAttribute("src") || undefined;
      return [{ title, url: link.getAttribute("href") ?? "", cover }];
    });
}

extension({
  info: {
    id: "manhuaplus",
    name: "ManhuaPlus",
    lang: "en",
    kinds: ["manhua"],
    version: "1.1.1",
    api: 2,
    content: "mixed",
    site: BASE,
  },

  search(query, page) {
    const path =
      page > 1
        ? `/page/${page}/?s=${encodeURIComponent(query.trim())}&post_type=wp-manga`
        : `/?s=${encodeURIComponent(query.trim())}&post_type=wp-manga`;
    const res = fetch(BASE + path);
    // WordPress answers 404 past the last page of results.
    if (res.status === 404 && page > 1) return [];
    if (res.status !== 200) throw new Error(`ManhuaPlus: HTTP ${res.status}`);
    const doc = html(res.text);
    return doc.select(".c-tabs-item__content").flatMap((card) => {
      const link = card.querySelector(".post-title a");
      const title = link?.text();
      if (!link || !title) return [];
      return [
        {
          title,
          url: link.getAttribute("href") ?? "",
          cover:
            card.querySelector("img")?.getAttribute("data-src") ||
            card.querySelector("img")?.getAttribute("src") ||
            undefined,
        },
      ];
    });
  },

  popular(page) {
    return titles("views", page);
  },

  latest(page) {
    return titles("latest", page);
  },

  chapters(url) {
    const doc = html(get(url.replace(/\/?$/, "/")));
    return doc.select(".wp-manga-chapter").flatMap((row) => {
      const link = row.querySelector("a");
      const title = link?.text();
      if (!link || !title || STRAY.test(title)) return [];
      return [
        {
          title,
          url: link.getAttribute("href") ?? "",
          date: isoDate(row.querySelector(".chapter-release-date")?.text() ?? ""),
        },
      ];
    });
  },

  details(url) {
    const doc = html(get(url.replace(/\/?$/, "/")));
    /** @type {Record<string, string>} */
    const fields = {};
    for (const item of doc.select(".post-content_item")) {
      const key = item.querySelector(".summary-heading")?.text().replace(/\(s\)/i, "s").trim();
      const value = item.querySelector(".summary-content")?.text();
      if (key && value) fields[key] = clean(value);
    }
    return {
      description: clean(doc.querySelector(".summary__content")?.text() ?? "") || undefined,
      tags: doc.select(".genres-content a").map((a) => a.text()),
      status: fields["Status"]?.toLowerCase(),
      author: fields["Authors"] || undefined,
      artist: fields["Artists"] || undefined,
      altTitles: fields["Alternative"] ? [fields["Alternative"]] : undefined,
    };
  },

  pages(url) {
    const doc = html(get(url));
    const pages = doc
      .select(".reading-content img")
      .map((img) => (img.getAttribute("data-src") || img.getAttribute("src") || "").trim());
    if (!pages.length) throw new Error("ManhuaPlus: this chapter has no pages");
    return pages;
  },
});
