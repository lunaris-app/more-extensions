/// <reference path="../lunaris.d.ts" />
// Weeb Central, a general English manga, manhwa and manhua catalogue. Every page is
// plain HTML; the search box posts to a fragment endpoint that returns the full list.

const BASE = "https://weebcentral.com";

/** @param {string} path */
function get(path) {
  const res = fetch(BASE + path);
  if (res.status !== 200) throw new Error(`Weeb Central: HTTP ${res.status}`);
  return res.text;
}

/** @param {string} href */
const absolute = (href) => (href.startsWith("http") ? href : BASE + href);

/** Collapses the indentation the site leaves inside multi-line nodes. @param {string} text */
const clean = (text) => text.replace(/\s+/g, " ").trim();

/** The series id from a /series/<id>[/<slug>] URL. @param {string} url */
function seriesId(url) {
  const m = url.match(/\/series\/([A-Z0-9]+)/);
  if (!m) throw new Error(`Weeb Central: not a series URL: ${url}`);
  return m[1];
}

/** The chapter id from a /chapters/<id> URL. @param {string} url */
function chapterId(url) {
  const m = url.match(/\/chapters\/([A-Z0-9]+)/);
  if (!m) throw new Error(`Weeb Central: not a chapter URL: ${url}`);
  return m[1];
}

/** @param {string} text */
function kindOf(text) {
  const kind = text.trim().toLowerCase();
  return kind === "manga" || kind === "manhwa" || kind === "manhua"
    ? /** @type {Kind} */ (kind)
    : undefined;
}

/** The series the search fragment endpoint lists for params. @param {string} params */
function results(params) {
  return html(get(`/search/data?${params}&display_mode=Full+Display`))
    .select("article.bg-base-300")
    .flatMap((entry) => {
      const link = entry.querySelector("a.link");
      if (!link) return [];
      const field = (/** @type {string} */ label) =>
        clean(
          entry
            .select("div")
            .find((d) => d.text().startsWith(label))
            ?.text()
            .slice(label.length) ?? "",
        );
      return [
        {
          title: link.text(),
          url: absolute(link.getAttribute("href") ?? ""),
          cover: entry.querySelector("picture img")?.getAttribute("src") ?? undefined,
          kind: kindOf(field("Type:")),
          author: field("Author(s):") || undefined,
        },
      ];
    });
}

/** A page of every series, in one of the search's sort orders. @param {string} sort @param {number} page */
const sorted = (sort, page) =>
  results(`text=&sort=${sort}&order=Descending&limit=32&offset=${(page - 1) * 32}`);

extension({
  info: {
    id: "weebcentral",
    name: "Weeb Central",
    lang: "en",
    kinds: ["manga", "manhwa", "manhua"],
    version: "1.1.0",
    api: 2,
    content: "mixed",
    site: BASE,
  },

  search(query, page) {
    // The site fetches every match at once (capped at 32) and has no second page.
    if (page > 1) return [];
    return results(`author=&text=${encodeURIComponent(query.trim())}`);
  },

  popular(page) {
    return sorted("Popularity", page);
  },

  latest(page) {
    return sorted("Latest+Updates", page);
  },

  chapters(url) {
    const doc = html(get(`/series/${seriesId(url)}/full-chapter-list`));
    return doc.select('a[href^="/chapters/"]').flatMap((a) => {
      const title = a.querySelector("span.grow > span")?.text() ?? "";
      if (!title) return [];
      return [
        {
          title,
          url: absolute(a.getAttribute("href") ?? ""),
          date: a.querySelector("time")?.getAttribute("datetime") ?? undefined,
        },
      ];
    });
  },

  details(url) {
    const raw = get(`/series/${seriesId(url)}`);
    const doc = html(raw);
    /** @type {Record<string, string>} */
    const fields = {};
    for (const li of doc.select("li")) {
      const strong = li.querySelector("strong");
      if (strong) fields[strong.text().replace(/:$/, "").trim()] = li.text().replace(strong.text(), "").trim();
    }
    return {
      description: doc.querySelector("p.whitespace-pre-wrap")?.text(),
      tags: doc.select('a[href*="included_tag="]').map((a) => a.text()),
      status: fields["Status"]?.toLowerCase(),
      author: fields["Author(s)"] || undefined,
      // The count is an Alpine value in the page's markup, not a visible node.
      bookmarks: Number(raw.match(/subscriptions:\s*(\d+)/)?.[1]) || undefined,
    };
  },

  pages(url) {
    const doc = html(
      get(
        `/chapters/${chapterId(url)}/images?is_prev=False&current_page=1&reading_style=long_strip`,
      ),
    );
    const pages = doc
      .select("#chapter-images img")
      .map((img) => img.getAttribute("src") ?? "")
      .filter((src) => src && !src.includes("/static/images/"));
    if (!pages.length) throw new Error("Weeb Central: this chapter has no pages");
    return pages;
  },
});
