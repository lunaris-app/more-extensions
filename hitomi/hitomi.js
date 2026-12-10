/// <reference path="../lunaris.d.ts" />
// Hitomi.la, a doujinshi and manga gallery site. Gallery metadata and image
// hashes come from the site's JSON scripts; search runs in the site's own page
// because it builds its results in the browser from its search indexes.

const BASE = "https://hitomi.la";

/**
 * @typedef {{
 *   id: number,
 *   title: string,
 *   japanese_title: string | null,
 *   date: string | null,
 *   artists: { artist: string }[] | null,
 *   tags: { tag: string, male?: string, female?: string }[] | null,
 *   files: { name: string, hash: string }[]
 * }} GalleryInfo
 */

/** @param {string} url */
function get(url) {
  const res = fetch(url);
  if (res.status !== 200) throw new Error(`Hitomi: HTTP ${res.status}`);
  return res.text;
}

/** The gallery number from a gallery, reader or search-result URL. @param {string} url */
function galleryId(url) {
  const m = url.match(/-(\d+)\.html(?:[?#].*)?$/) ?? url.match(/\/galleries\/(\d+)/);
  if (!m) throw new Error(`Hitomi: not a gallery URL: ${url}`);
  return m[1];
}

/** @param {string} page */
function dataHost(page) {
  const m = page.match(/\/\/(ltn\.[a-z0-9.-]+)\//i);
  return m ? m[1] : "ltn.gold-usergeneratedcontent.net";
}

/** The gallery page and the JSON script beside it. @param {string} url */
function gallery(url) {
  const id = galleryId(url);
  const host = dataHost(get(`${BASE}/galleries/${id}.html`));
  const raw = get(`https://${host}/galleries/${id}.js`);
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end < 0) throw new Error("Hitomi: this gallery has no data");
  /** @type {GalleryInfo} */
  const info = JSON.parse(raw.slice(start, end + 1));
  return { id, host, info };
}

/**
 * The image-path prefix and subdomain map from gg.js. The map turns the last
 * three hash digits into one of the CDN's numbered hosts.
 * @param {string} host
 */
function geometry(host) {
  const source = get(`https://${host}/gg.js`);
  const base = source.match(/b:\s*'([^']+)'/)?.[1];
  if (!base) throw new Error("Hitomi: could not read the image paths");
  // gg.m starts with a default value and lowers it for the cases it lists, so
  // both the older numbered groups and the newer two-host list parse the same.
  const fallback = Number(source.match(/var o\s*=\s*(\d+)/)?.[1] ?? 0);
  /** @type {Record<number, number>} */
  const map = {};
  const groups = /((?:case \d+:\s*)+)o = (\d+); break;/g;
  let group;
  while ((group = groups.exec(source))) {
    const value = Number(group[2]);
    for (const match of group[1].matchAll(/case (\d+):/g)) {
      map[Number(match[1])] = value;
    }
  }
  return { base, map, fallback };
}

/** @param {string} hash @param {string} base */
function imagePath(hash, base) {
  const m = hash.match(/(..)(.)$/);
  if (!m) throw new Error(`Hitomi: bad image hash: ${hash}`);
  return `${base}${parseInt(m[2] + m[1], 16)}/${hash}`;
}

/** @param {string} hash @param {Record<number, number>} map @param {number} fallback */
function imageHost(hash, map, fallback) {
  const m = hash.match(/(..)(.)$/);
  if (!m) throw new Error(`Hitomi: bad image hash: ${hash}`);
  const index = map[parseInt(m[2] + m[1], 16)] ?? fallback;
  return `w${index + 1}`;
}

// Search and list pages fetch their result blocks themselves, so wait inside the
// page until the list or the "no results" message appears, then read the cards.
const SEARCH_SCRIPT = `new Promise((resolve) => {
  const collect = () => JSON.stringify(
    Array.from(document.querySelectorAll(".gallery-content .dj")).flatMap((card) => {
      const link = card.querySelector("h1 a");
      if (!link) return [];
      const image = card.querySelector("img[data-src]");
      const cover = image && image.getAttribute("data-src");
      const author = Array.from(card.querySelectorAll(".artist-list a"))
        .map((a) => a.textContent.trim())
        .filter(Boolean)
        .join(", ");
      return [{
        title: link.textContent.trim(),
        url: new URL(link.getAttribute("href"), location.origin).href,
        cover: cover ? new URL(cover, location.origin).href : undefined,
        author: author || undefined,
        kind: "manga"
      }];
    })
  );
  const ready = () =>
    document.querySelector(".gallery-content .dj") !== null ||
    document.querySelector(".gallery-content .search-message") !== null;
  if (ready()) {
    resolve(collect());
    return;
  }
  const target = document.querySelector(".gallery-content") || document.body;
  const observer = new MutationObserver(() => {
    if (ready()) {
      observer.disconnect();
      resolve(collect());
    }
  });
  observer.observe(target, { childList: true, subtree: true });
  setTimeout(() => {
    observer.disconnect();
    resolve(collect());
  }, 8000);
})`;

/** A page of one of the site's doujinshi lists, the cards search reads. @param {string} path */
function list(path) {
  /** @type {Item[]} */
  const items = JSON.parse(render(BASE + path, { script: SEARCH_SCRIPT }) || "[]");
  return items;
}

extension({
  info: {
    id: "hitomi",
    name: "Hitomi.la",
    lang: "multi",
    kinds: ["manga"],
    version: "1.1.0",
    api: 2,
    content: "nsfw",
    site: BASE,
  },

  search(query, page) {
    const term = query.trim();
    if (!term) return [];
    const raw = render(
      `${BASE}/search.html?${encodeURIComponent(term)}#${page}`,
      { script: SEARCH_SCRIPT },
    );
    /** @type {Item[]} */
    const items = JSON.parse(raw || "[]");
    return items;
  },

  popular(page) {
    return list(`/type/popular/week/doujinshi-all.html?page=${page}`);
  },

  latest(page) {
    return list(`/type/doujinshi-all.html?page=${page}`);
  },

  chapters(url) {
    const { id, info } = gallery(url);
    return [
      {
        title: info.title || `Gallery ${id}`,
        url: `${BASE}/galleries/${id}.html`,
        date: info.date ? info.date.slice(0, 10) : undefined,
      },
    ];
  },

  details(url) {
    const { info } = gallery(url);
    const artists = (info.artists ?? []).map((artist) => artist.artist).join(", ");
    return {
      tags: (info.tags ?? []).map(
        (tag) => `${tag.tag}${tag.male ? " ♂" : tag.female ? " ♀" : ""}`,
      ),
      author: artists || undefined,
      artist: artists || undefined,
      altTitles: info.japanese_title ? [info.japanese_title] : undefined,
    };
  },

  pages(url) {
    const { host, info } = gallery(url);
    if (!info.files.length) throw new Error("Hitomi: this gallery has no pages");
    const { base, map, fallback } = geometry(host);
    const domain = host.replace(/^ltn\./, "");
    return info.files.map(
      (file) =>
        `https://${imageHost(file.hash, map, fallback)}.${domain}/${imagePath(file.hash, base)}.webp`,
    );
  },
});
