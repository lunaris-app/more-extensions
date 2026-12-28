/// <reference path="../lunaris.d.ts" />
// Dynasty Scans, a yuri scanlation group with its own reader. Series and chapter
// pages are plain HTML; the reader's page list is a JSON array inside a script.

const BASE = "https://dynasty-scans.com";

/** @param {string} url */
function get(url) {
  const res = fetch(url);
  if (res.status !== 200) throw new Error(`Dynasty Scans: HTTP ${res.status}`);
  return res.text;
}

/** @param {string} href */
const absolute = (href) => (href.startsWith("http") ? href : BASE + href);

/** @param {string} text */
const clean = (text) => text.replace(/\s+/g, " ").trim();

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Oct 28 '19" as "2019-10-28". @param {string} text */
function isoDate(text) {
  const m = clean(text).match(/^([A-Za-z]{3})\w*\s+(\d{1,2})\s+'(\d{2})$/);
  if (!m) return undefined;
  const month = MONTHS.indexOf(m[1].toLowerCase()) + 1;
  if (!month) return undefined;
  return `20${m[3]}-${String(month).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

extension({
  info: {
    id: "dynasty-scans",
    name: "Dynasty Scans",
    lang: "en",
    kinds: ["manga"],
    version: "1.1.1",
    api: 2,
    content: "mixed",
    site: BASE,
  },

  search(query, page) {
    // Only series, or chapters and tags fill the page.
    const q = `q=${encodeURIComponent(query.trim())}&classes%5B%5D=Series`;
    const doc = html(get(`${BASE}/search?${q}&page=${page}`));
    return doc.select("dl.chapter-list dd").flatMap((row) => {
      const link = row.querySelector("a.name");
      const href = link?.getAttribute("href") ?? "";
      if (!link || !href.startsWith("/series/")) return [];
      return [{ title: link.text(), url: absolute(href) }];
    });
  },

  // The series of the newest chapters, from the site's "Recently added" feed;
  // one-shots outside a series are left out. The site has no popular list.
  latest(page) {
    /** @type {{ chapters: { tags: { type: string, name: string, permalink: string }[] }[] }} */
    const body = JSON.parse(get(`${BASE}/chapters/added.json?page=${page}`));
    const series = body.chapters.flatMap((c) => c.tags.filter((t) => t.type === "Series"));
    return series
      .filter((s, i) => series.findIndex((o) => o.permalink === s.permalink) === i)
      .map((s) => ({ title: s.name, url: `${BASE}/series/${s.permalink}` }));
  },

  chapters(url) {
    const doc = html(get(url));
    // The series page lists oldest first.
    return doc
      .select("dl.chapter-list dd")
      .flatMap((row) => {
        const link = row.querySelector("a.name");
        const title = link?.text();
        if (!link || !title) return [];
        const released = row.select("small")[0]?.text() ?? "";
        return [
          {
            title,
            url: absolute(link.getAttribute("href") ?? ""),
            date: isoDate(released.replace(/^released\s+/i, "")),
          },
        ];
      })
      .reverse();
  },

  details(url) {
    const doc = html(get(url));
    const heading = doc.querySelector("h2.tag-title");
    const status = heading?.querySelector("small")?.text().replace(/^[—-]\s*/, "");
    const alias = doc.querySelector("p.aliases b")?.text();
    return {
      description: clean(doc.querySelector("div.description")?.text() ?? "") || undefined,
      tags: doc.select("div.tag-tags a.label").map((a) => a.text()),
      status: status ? clean(status).toLowerCase() : undefined,
      author: heading?.querySelector('a[href^="/authors/"]')?.text() || undefined,
      altTitles: alias ? [clean(alias)] : undefined,
    };
  },

  pages(url) {
    const text = get(url);
    const match = text.match(/var pages\s*=\s*(\[[\s\S]*?\]);/);
    if (!match) throw new Error("Dynasty Scans: this chapter has no pages");
    /** @type {{ image: string }[]} */
    const list = JSON.parse(match[1]);
    if (!list.length) throw new Error("Dynasty Scans: this chapter has no pages");
    return list.map((p) => absolute(p.image));
  },
});
