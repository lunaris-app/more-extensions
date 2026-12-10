/// <reference path="../lunaris.d.ts" />
// MangaRead, a general manga, manhwa and manhua catalogue on a Madara (WordPress)
// theme. Search, chapter lists and reader pages are plain HTML.

const BASE = "https://www.mangaread.org";

/** @param {string} url */
function get(url) {
  const res = fetch(url);
  if (res.status !== 200) throw new Error(`MangaRead: HTTP ${res.status}`);
  return res.text;
}

/** @param {string} text */
const clean = (text) => text.replace(/\s+/g, " ").trim();

/** @param {string} text */
function kindOf(text) {
  const kind = text.trim().toLowerCase();
  return kind === "manga" || kind === "manhwa" || kind === "manhua"
    ? /** @type {Kind} */ (kind)
    : undefined;
}

/** A page of the site's title list. @param {"views" | "latest"} order @param {number} page */
function titles(order, page) {
  const res = fetch(`${BASE}/manga/${page > 1 ? `page/${page}/` : ""}?m_orderby=${order}`);
  // WordPress answers 404 past the last page.
  if (res.status === 404 && page > 1) return [];
  if (res.status !== 200) throw new Error(`MangaRead: HTTP ${res.status}`);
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
    id: "mangaread",
    name: "MangaRead",
    lang: "en",
    kinds: ["manga", "manhwa", "manhua"],
    version: "1.1.0",
    api: 2,
    content: "mixed",
    site: BASE,
  },

  search(query, page) {
    // The search results page holds every match and offers no second page.
    if (page > 1) return [];
    const doc = html(get(`${BASE}/?s=${encodeURIComponent(query.trim())}&post_type=wp-manga`));
    return doc.select(".c-tabs-item__content").flatMap((card) => {
      const link = card.querySelector(".post-title a");
      const title = link?.text();
      if (!link || !title) return [];
      const type = card
        .select(".post-content_item")
        .find((item) => item.text().startsWith("Type"))
        ?.text();
      return [
        {
          title,
          url: link.getAttribute("href") ?? "",
          cover: card.querySelector("img")?.getAttribute("src") || undefined,
          kind: kindOf(type?.slice(4) ?? ""),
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
      if (!link || !title) return [];
      return [{ title, url: link.getAttribute("href") ?? "" }];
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
    // The site rates out of 5; Lunaris shows ratings out of 10.
    const rating = Number(fields["Rating"]?.match(/([\d.]+)\s*\/\s*5/)?.[1]);
    return {
      description: clean(doc.querySelector(".summary__content")?.text() ?? "") || undefined,
      tags: doc.select(".genres-content a").map((a) => a.text()),
      status: fields["Status"]?.toLowerCase(),
      author: fields["Authors"] || undefined,
      artist: fields["Artists"] || undefined,
      altTitles: fields["Alternative"] ? [fields["Alternative"]] : undefined,
      rating: rating ? Math.round(rating * 2 * 10) / 10 : undefined,
    };
  },

  pages(url) {
    const doc = html(get(url));
    const pages = doc
      .select(".reading-content img")
      .map((img) => (img.getAttribute("data-src") || img.getAttribute("src") || "").trim());
    if (!pages.length) throw new Error("MangaRead: this chapter has no pages");
    return pages;
  },
});
