/// <reference path="../lunaris.d.ts" />
// NovelBuddy, a web novel catalogue. Search results and chapter pages are server
// rendered with Next.js, so their data sits in the page's __NEXT_DATA__ JSON; the
// chapter list comes from the site's own JSON API.

const BASE = "https://novelbuddy.me";
const API = "https://api.novelbuddy.me";

/** @param {string} url */
function get(url) {
  const res = fetch(url);
  if (res.status !== 200) throw new Error(`NovelBuddy: HTTP ${res.status}`);
  return res.text;
}

/** Reads the JSON Next.js embeds in a page. @param {string} text */
function pageData(text) {
  const start = text.indexOf('id="__NEXT_DATA__"');
  if (start < 0) throw new Error("NovelBuddy: the page has no data");
  const open = text.indexOf(">", start) + 1;
  const close = text.indexOf("</script>", open);
  return JSON.parse(text.slice(open, close));
}

/** @param {string} raw */
function plainText(raw) {
  return html(
    (raw ?? "").replace(/<\/p>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""),
  ).text();
}

/** "2,354" as 2354. @param {string | null | undefined} text */
const count = (text) => {
  const n = Number((text ?? "").replace(/[^\d]/g, ""));
  return n || undefined;
};

/** The novels of a search or listing page's data. @param {any[] | undefined} items */
const novels = (items) =>
  (items ?? []).map((item) => ({
    title: item.name,
    url: BASE + item.url,
    cover: item.cover || undefined,
    kind: /** @type {Kind} */ ("novel"),
    author: item.authors?.[0]?.name,
  }));

extension({
  info: {
    id: "novelbuddy",
    name: "NovelBuddy",
    lang: "en",
    kinds: ["novel"],
    version: "1.1.0",
    api: 1,
    content: "mixed",
    site: BASE,
  },

  search(query, page) {
    const url = `${BASE}/search?q=${encodeURIComponent(query.trim())}&page=${page}`;
    return novels(pageData(get(url)).props.pageProps.ssrItems);
  },

  // The site's ranking, by today's reads.
  popular(page) {
    return novels(pageData(get(`${BASE}/ranking?page=${page}`)).props.pageProps.initialItems);
  },

  latest(page) {
    return novels(pageData(get(`${BASE}/latest?page=${page}`)).props.pageProps.items);
  },

  chapters(url) {
    const data = pageData(get(url));
    const manga = data.props.pageProps.initialManga;
    /** @type {{ data: { chapters: { name: string, url: string, updated_at?: string }[] } }} */
    const body = JSON.parse(get(`${API}/titles/${manga.id}/chapters?page=1`));
    // The API lists newest first already.
    return body.data.chapters.map((c) => ({
      title: c.name,
      url: BASE + c.url,
      date: c.updated_at,
    }));
  },

  details(url) {
    const data = pageData(get(url));
    const m = data.props.pageProps.initialManga;
    return {
      description: plainText(m.summary).replace(/\n{3,}/g, "\n\n").trim() || undefined,
      tags: (m.genres ?? []).map((/** @type {{ name: string }} */ g) => g.name),
      status: (m.status ?? "").toLowerCase(),
      author: (m.authors ?? []).map((/** @type {{ name: string }} */ a) => a.name).join(", "),
      altTitles: (m.altNames ?? []).map((/** @type {{ name: string }} */ a) => a.name),
      // The site rates out of 5; Lunaris shows ratings out of 10.
      rating: m.rating ? Math.round(m.rating * 20) / 10 : undefined,
      bookmarks: count(m.displayBookmarks),
    };
  },

  pages() {
    return [];
  },

  text(url) {
    const data = pageData(get(url));
    const content = data.props.pageProps.initialChapter?.content;
    if (!content) throw new Error("NovelBuddy: this chapter has no text");
    return content.trim();
  },
});
