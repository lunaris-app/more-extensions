# Lunaris extensions

Extra [Lunaris](https://lunaris.tbdh.app) extensions for sites the default repo doesn't
cover. Each folder holds one script, named after its extension's id.

| Extension     | Site                                                   | Kinds                 | Notes                                                        |
| ------------- | ------------------------------------------------------ | --------------------- | ------------------------------------------------------------ |
| Dynasty Scans | [dynasty-scans.com](https://dynasty-scans.com)         | manga                 | Yuri and doujinshi scanlations; some adult titles            |
| MangaPill     | [mangapill.com](https://mangapill.com)                 | manga, manhua         | Manga only: the site removed its manhwa catalogue            |
| MangaRead     | [mangaread.org](https://www.mangaread.org)             | manga, manhwa, manhua | Search returns one page of results                            |
| ManhuaPlus    | [manhuaplus.com](https://manhuaplus.com)               | manhua                | Some adult titles                                             |
| NovelBuddy    | [novelbuddy.me](https://novelbuddy.me)                 | novel                 | Some adult titles                                             |
| NovelFire     | [novelfire.net](https://novelfire.net)                 | novel                 | Long series take a few seconds to list; Cloudflare may ask    |
| WEBTOON       | [webtoons.com](https://www.webtoons.com)               | manhwa, manhua, manga | Official platform; some mature titles                         |
| Weeb Central  | [weebcentral.com](https://weebcentral.com)             | manga, manhwa, manhua | Search returns up to 32 results; Cloudflare may ask           |

## Installing

The repo's link is:

```
https://raw.githubusercontent.com/lunaris-app/more-extensions/main/index.json
```

In Lunaris:

1. Open **Extensions** and switch to the **Available** tab.
2. Scroll to the bottom and click **Add a repo**.
3. Paste the link above and confirm. Lunaris downloads `index.json` and checks it against
   `index.json.sig`; the eight extensions appear under the repo's name.
4. Click **Install** beside the ones you want.
5. Find titles in **Browse**, or switch an extension off in the **Installed** tab without
   removing it.

When a script changes, **Available** shows **Update from v…** beside it, plus an **Update
all** button at the top. Your library, history and downloads are kept.

To install a single script instead, use **Import script** at the top of **Extensions** and
pick the `.js` file, such as `mangapill/mangapill.js` from this repo.

Sources tagged `mixed` still appear by default. None of these extensions is marked
`nsfw`, so **Settings > Sources > Show NSFW extensions** does not need to be on.

Weeb Central and NovelFire may show a Cloudflare check the first time they are used. Pass
it in the window Lunaris opens; the site keeps the result for later calls.

## Working on them

`lunaris.d.ts` and `jsconfig.json` come from the [SDK](https://github.com/lunaris-app/sdk).
Download `lunaris-ext` from its
[releases page](https://github.com/lunaris-app/sdk/releases/latest) into `bin/`.

```sh
# Try one function. Arguments are JSON, so quote strings twice.
./bin/lunaris-ext run mangapill/mangapill.js search '"one piece"' 1

./bin/lunaris-ext run mangapill/mangapill.js chapters '"https://mangapill.com/manga/2/one-piece"'
./bin/lunaris-ext run mangapill/mangapill.js pages '"https://mangapill.com/chapters/2-11199000/one-piece-chapter-1199"'

# Type-check everything.
bunx tsc -p jsconfig.json

# Rebuild the index after every change, then sign it.
./bin/lunaris-ext index .
LUNARIS_SIGNING_KEY="$(cat ../lunaris-extensions-signing-key)" ./bin/lunaris-ext sign .
```

`lunaris-ext` can't pass a Cloudflare check. WEBTOON, MangaPill, MangaRead, ManhuaPlus,
Dynasty Scans and NovelBuddy work with it; Weeb Central and NovelFire may need the app,
which solves the check in its own window.

Pushing to `main` runs `.github/workflows/publish.yml`, which rebuilds and signs
`index.json`. Set the `LUNARIS_SIGNING_KEY` repository secret to the key's contents. The
key itself stays out of the repo (see `.gitignore`).

## Terms

These scripts read public pages the way a browser does. Check each site's terms before
publishing or using them. Several are fan-translation aggregators; support the official
releases where they exist.
