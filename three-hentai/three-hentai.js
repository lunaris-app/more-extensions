/// <reference path="../lunaris.d.ts" />
// 3Hentai, a doujinshi and manga gallery site. Search, gallery metadata and
// thumbnails are plain HTML; full images live beside the thumbnails on the CDN.

const BASE = "https://3hentai.net";

/** @param {string} url */
function get(url) {
  const res = fetch(url);
  if (res.status !== 200) throw new Error(`3Hentai: HTTP ${res.status}`);
  return res.text;
}

/** @param {string} href */
const absolute = (href) => (href.startsWith("http") ? href : BASE + href);

/** @param {string} text */
const clean = (text) => text.replace(/\s+/g, " ").trim();

/** The gallery number from a /d/<id>[/<page>] URL. @param {string} url */
function galleryId(url) {
  const m = url.match(/\/d\/(\d+)/);
  if (!m) throw new Error(`3Hentai: not a gallery URL: ${url}`);
  return m[1];
}

/** @param {string} url */
function galleryPage(url) {
  return html(get(`${BASE}/d/${galleryId(url)}`));
}

/** A page of search results. @param {string} query @param {number} page @param {string} [sort] */
function results(query, page, sort) {
  const doc = html(
    get(`${BASE}/search?q=${encodeURIComponent(query)}&page=${page}${sort ? `&sort=${sort}` : ""}`),
  );
  return doc.select(".doujin-col").flatMap((card) => {
    const link = card.querySelector('a.cover[href*="/d/"]');
    const title = card.querySelector(".title")?.text();
    if (!link || !title) return [];
    const cover = card.querySelector("img[data-src]")?.getAttribute("data-src");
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

// Matches every gallery, for the listings: the site's search needs a query.
const ALL = "pages:>0";

extension({
  info: {
    id: "three-hentai",
    name: "3Hentai",
    lang: "multi",
    kinds: ["manga"],
    version: "1.1.0",
    api: 2,
    content: "nsfw",
    site: BASE,
  },

  search(query, page) {
    return results(query.trim(), page);
  },

  popular(page) {
    return results(ALL, page, "popular");
  },

  // Search lists the newest first.
  latest(page) {
    return results(ALL, page);
  },

  chapters(url) {
    const doc = galleryPage(url);
    const title = doc.querySelector("h1")?.text();
    if (!title) throw new Error("3Hentai: this gallery has no title");
    const released = doc.querySelector("time[datetime]")?.getAttribute("datetime") ?? "";
    return [
      {
        title,
        url: `${BASE}/d/${galleryId(url)}`,
        date: released ? released.slice(0, 10) : undefined,
      },
    ];
  },

  details(url) {
    const doc = galleryPage(url);
    /** @type {string[]} */
    const tags = [];
    let artists = "";
    for (const block of doc.select(".tag-container.field-name")) {
      const label = block
        .querySelector("span.font-weight-bold")
        ?.text()
        .replace(/:$/, "")
        .trim()
        .toLowerCase();
      if (!label || label === "pages") continue;
      const names = block.select("a.name").map((a) => clean(a.text())).filter(Boolean);
      if (label === "artist" || label === "artists") {
        artists = names.join(", ");
      } else {
        tags.push(...names);
      }
    }
    return {
      tags,
      author: artists || undefined,
      artist: artists || undefined,
    };
  },

  pages(url) {
    const doc = galleryPage(url);
    /** @type {{ title: string, url: string }[]} */
    const thumbs = doc
      .select("#thumbnail-gallery .single-thumb img[data-src]")
      .flatMap((img) => {
        const src = img.getAttribute("data-src");
        return src ? [{ title: img.getAttribute("alt") ?? "", url: absolute(src) }] : [];
      });
    if (!thumbs.length) throw new Error("3Hentai: this gallery has no pages");

    const pages = thumbs.map((thumb) =>
      thumb.url.replace(/t\.(jpe?g|png|webp)$/i, ".$1"),
    );

    // A long gallery may render only part of its thumbnail list. The CDN keeps
    // every page beside the first thumbnail, so fill in the rest from its name.
    const countText = doc
      .select(".tag-container.field-name")
      .find((block) => block.text().startsWith("Pages:"))
      ?.text();
    const count = Number(countText?.match(/(\d+)/)?.[1]);
    const first = thumbs[0].url.match(/^(.*\/)(\d+)t\.(jpe?g|png|webp)$/i);
    if (count > pages.length && first) {
      for (let n = pages.length + 1; n <= count; n++) {
        pages.push(`${first[1]}${n}.${first[3]}`);
      }
    }
    return pages;
  },
});
