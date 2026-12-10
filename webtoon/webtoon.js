/// <reference path="../lunaris.d.ts" />
// WEBTOON, the official vertical-scroll platform. Search results are plain HTML; the
// episode list and the reader come from the site's own mobile JSON API.

const BASE = "https://www.webtoons.com";
const API = "https://m.webtoons.com/api/v1/webtoon";

/** @param {string} url */
function get(url) {
  const res = fetch(url);
  if (res.status !== 200) throw new Error(`WEBTOON: HTTP ${res.status}`);
  return res.text;
}

/** @param {string} href */
const absolute = (href) => (href.startsWith("http") ? href : BASE + href);

/** The title number from a list or viewer URL. @param {string} url */
function titleNo(url) {
  const m = url.match(/[?&]title_no=(\d+)/);
  if (!m) throw new Error(`WEBTOON: not a series URL: ${url}`);
  return m[1];
}

/** Turns "1.1B", "3.8M" or "12,345" into a number. @param {string} text */
function count(text) {
  const m = text.trim().match(/^([\d.,]+)\s*([KMB]?)$/i);
  if (!m) return undefined;
  const n = Number(m[1].replace(/,/g, ""));
  const scale = { K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()] ?? 1;
  return Math.round(n * scale);
}

/** The title cards of a search, ranking or originals page. @param {string} path */
function cards(path) {
  return html(get(BASE + path))
    .select("ul.webtoon_list > li > a.link")
    .flatMap((a) => {
      const title = a.querySelector("strong.title")?.text();
      const href = a.getAttribute("href");
      if (!title || !href) return [];
      return [
        {
          title,
          url: absolute(href),
          cover: a.querySelector("img")?.getAttribute("src") ?? undefined,
          author: a.querySelector("div.author")?.text() || undefined,
        },
      ];
    });
}

extension({
  info: {
    id: "webtoon",
    name: "WEBTOON",
    lang: "en",
    kinds: ["manhwa", "manhua", "manga"],
    version: "1.1.0",
    api: 2,
    content: "mixed",
    site: BASE,
  },

  search(query, page) {
    return cards(`/en/search?keyword=${encodeURIComponent(query.trim())}&page=${page}`);
  },

  // The Originals ranking: one page.
  popular(page) {
    return page > 1 ? [] : cards("/en/ranking/popular");
  },

  // Today's Originals, most recently updated first: one page.
  latest(page) {
    return page > 1 ? [] : cards("/en/originals?sortOrder=UPDATE");
  },

  chapters(url) {
    /** @type {{ episodeNo: number, episodeTitle: string, viewerLink: string, exposureDateMillis: number }[]} */
    const list = [];
    let cursor = 0;
    // A page holds 1000 episodes, which covers almost every series.
    for (let i = 0; i < 5; i++) {
      /** @type {{ result: { episodeList: typeof list, nextCursor: number } }} */
      const body = JSON.parse(
        get(`${API}/${titleNo(url)}/episodes?pageSize=1000${cursor ? `&cursor=${cursor}` : ""}`),
      );
      list.push(...body.result.episodeList);
      cursor = body.result.nextCursor;
      if (!cursor) break;
    }
    // The API lists oldest first.
    return list.reverse().map((e) => ({
      title: e.episodeTitle,
      url: absolute(e.viewerLink),
      date: new Date(e.exposureDateMillis).toISOString().slice(0, 10),
    }));
  },

  details(url) {
    const doc = html(get(url));
    const counts = doc.select("ul.grade_area .cnt").map((n) => count(n.text()));
    return {
      description: doc.querySelector("p.summary")?.text(),
      tags: [doc.querySelector("h2.genre")?.text() ?? ""].filter(Boolean),
      author: doc
        .querySelector(".detail_header .author_area")
        ?.text()
        .replace(/\s*author info\s*$/i, "")
        .trim(),
      bookmarks: counts[1],
    };
  },

  pages(url) {
    const doc = html(get(url));
    const pages = doc
      .select("#_imageList img[data-url]")
      .map((img) => img.getAttribute("data-url") ?? "");
    if (!pages.length) throw new Error("WEBTOON: this episode has no images");
    return pages;
  },
});
