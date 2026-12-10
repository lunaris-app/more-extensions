/// <reference path="../lunaris.d.ts" />
// nhentai, a doujinshi and manga gallery site. Its public v2 JSON API serves
// search results, gallery metadata and the page order, so no HTML is parsed.

const BASE = "https://nhentai.net";
const API = "https://nhentai.net/api/v2";
const IMAGES = "https://i.nhentai.net";
const THUMBS = "https://t.nhentai.net";

/**
 * @typedef {{
 *   id: number,
 *   english_title: string | null,
 *   japanese_title: string | null,
 *   thumbnail: string,
 *   num_pages: number,
 *   num_favorites: number
 * }} SearchItem
 * @typedef {{
 *   id: number,
 *   num_favorites: number,
 *   upload_date: number,
 *   title: { english: string | null, japanese: string | null, pretty: string },
 *   pages: { number: number, path: string }[],
 *   tags: { type: string, name: string }[]
 * }} Gallery
 */

/** @param {string} path */
function get(path) {
  const res = fetch(API + path);
  if (res.status !== 200) throw new Error(`nhentai: HTTP ${res.status}`);
  return res.text;
}

/** The gallery number from a /g/<id>/ URL. @param {string} url */
function galleryId(url) {
  const m = url.match(/\/g\/(\d+)/);
  if (!m) throw new Error(`nhentai: not a gallery URL: ${url}`);
  return m[1];
}

/** @param {{ english_title: string | null, japanese_title: string | null, id: number }} item */
function titleOf(item) {
  return item.english_title || item.japanese_title || `Gallery ${item.id}`;
}

/** @param {string} url */
function gallery(url) {
  /** @type {Gallery} */
  const data = JSON.parse(get(`/galleries/${galleryId(url)}`));
  return data;
}

/** The galleries of a search or list answer. @param {string} path */
function list(path) {
  /** @type {{ result: SearchItem[] }} */
  const body = JSON.parse(get(path));
  return body.result.map((item) => ({
    title: titleOf(item),
    url: `${BASE}/g/${item.id}/`,
    cover: item.thumbnail ? `${THUMBS}/${item.thumbnail}` : undefined,
    kind: /** @type {Kind} */ ("manga"),
  }));
}

extension({
  info: {
    id: "nhentai",
    name: "nhentai",
    lang: "multi",
    kinds: ["manga"],
    version: "1.1.0",
    api: 1,
    content: "nsfw",
    site: BASE,
    terms: "nhentai limits anonymous API use to ten requests a minute.",
  },

  search(query, page) {
    return list(`/search?query=${encodeURIComponent(query.trim())}&page=${page}`);
  },

  // A query that matches every gallery: search needs one.
  popular(page) {
    return list(`/search?query=${encodeURIComponent("pages:>0")}&sort=popular&page=${page}`);
  },

  latest(page) {
    return list(`/galleries?page=${page}`);
  },

  chapters(url) {
    const data = gallery(url);
    return [
      {
        title:
          data.title.pretty ||
          data.title.english ||
          data.title.japanese ||
          `Gallery ${data.id}`,
        url: `${BASE}/g/${data.id}/`,
        date: data.upload_date
          ? new Date(data.upload_date * 1000).toISOString().slice(0, 10)
          : undefined,
      },
    ];
  },

  details(url) {
    const data = gallery(url);
    /** @param {string} type */
    const names = (type) =>
      data.tags.filter((tag) => tag.type === type).map((tag) => tag.name);
    const artists = names("artist");
    const altTitles = [data.title.english, data.title.japanese].flatMap(
      (title) => (title && title !== data.title.pretty ? [title] : []),
    );
    return {
      tags: [
        ...names("tag"),
        ...names("parody"),
        ...names("character"),
        ...names("language"),
        ...names("category"),
      ],
      author: artists.join(", ") || undefined,
      artist: artists.join(", ") || undefined,
      altTitles: altTitles.length ? altTitles : undefined,
      bookmarks: data.num_favorites || undefined,
    };
  },

  pages(url) {
    const data = gallery(url);
    const pages = data.pages.map((page) => `${IMAGES}/${page.path}`);
    if (!pages.length) throw new Error("nhentai: this gallery has no pages");
    return pages;
  },
});
