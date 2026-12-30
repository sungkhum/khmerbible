# Study architecture and deployment

## A question must lead back to evidence

For “Does chosen mean anointed in John 1:34?”, retrieve the verse and its note, inspect ἐκλεκτός, check the apparatus for the alternate reading, and follow the related title in 1:41. Distinguish the recorded translation decision from an inference about theology. The report should identify Edition 8, the verse and the field used, then offer a link into the reader. For “why did they choose this adjective?” without a matching record, state that the reason is undocumented. An aligned phrase establishes correspondence only.

The [MCP architecture](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture) separates data provided by a server from the model in its host. Here the website uses local retrieval and the user's MCP host can reason across passages. The service never calls a model. A hosted conversation product would need a separate privacy, evaluation and spending decision.

## Word links

The public export carries wordLinks as ordered, disjoint triples of start, exclusive end and one-based source position. Offsets count UTF-16 code units in the original Khmer verse. Greek positions start at one. Each suggestion stays inside a single existing phrase for its position. The browser, question search and MCP share the same lookup. The study_word result distinguishes word-or-compound from phrase and includes contextPhrases for the selected word. No runtime segmenter or invisible separators are needed.

## Small production footprint

- One Node application serves a compressed, self-contained reader and the Streamable HTTP endpoint. The same TypeScript search and evidence functions run in the browser and in the server. The browser makes no question requests. Model hosts send tool arguments to the endpoint. The application does not log questions. Proxy, host and model-provider policies are separate.
- Serve one immutable edition with 11,181 numbered verses across 377 chapters. Keep one Brotli copy of each page in memory and unpack it for the rare client that cannot take Brotli. Load study indexes on demand, retaining John and up to two other books. Open the dictionary when its tool is first called and release it after ten quiet minutes. With accounts and all three sites the container settles near 100 MiB. No managed database, queue, vector service, model subscription or dedicated GPU is required by this application. Existing host resources, data transfer, domain renewal and clients' model usage can still incur costs.
- Each page downloads one book with local fonts and study records. The manifest binds all book pages and data files to the same edition. Preserve Khmer clusters and wrap at natural breaks following [W3C Khmer layout guidance](https://www.w3.org/TR/khmr-lreq/). Test zoom, screen readers and touch targets with Cambodian readers using [WCAG target size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).
- Verse search runs in the browser. `src/prepare.ts` writes every verse and the edition's vocabulary to `bundle/search.js`. The server sends it as `/verses.json` when someone first searches beyond the open book, and offline pages load the file beside them. The manifest binds it to the edition. `src/search.ts` compares keys made of whole Khmer clusters, so a word is not found inside a longer one, and splits text typed without spaces into the fewest known words. The dictionary page and the `lookup_dictionary` tool use the same keys, with the words of their own titles and glosses.
- Begin with lexical retrieval. Normalize Khmer digits and spelling variants only in the lookup index. Keep the underlying verse text and offsets intact. Greek searches fold accents for discovery. Exact lemma counts retain accents. When adding more books, benchmark latency, memory, payload and relevance first. A read-only SQLite index with presegmented Khmer tokens is the next low-cost option. Keep lemma IDs and exact references independent of ranked text. Use a transactional database for collaborative review only if the editorial workflow needs it.

## MCP contract

Use the [official TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) v2, its [HTTP factory](https://ts.sdk.modelcontextprotocol.io/v2/serving/http) and [stdio factory](https://ts.sdk.modelcontextprotocol.io/v2/serving/stdio). Stateless HTTP handles the [2026-07-28 protocol](https://modelcontextprotocol.io/specification/2026-07-28) and legacy stateless requests through the SDK. No sticky routing or stored chat history is needed. A client can call multiple tools for one question.

Follow the [tools guide](https://ts.sdk.modelcontextprotocol.io/v2/servers/tools) for constrained inputs, read-only hints, structured output, text fallback and tool errors. The output envelope carries the edition and a snapshot digest. Positions are one-based inside a verse. Phrase ranges in the dataset are zero-based and end-exclusive. The verse hash covers only the Khmer wording. Compare the snapshot digest to detect changes elsewhere in the notes. Source lines and stable record IDs support inspection. Related links and dictionary entries are additional evidence, never proof of translator intent.

Keep publication tooling, credentials and private deliberations outside the public process. Accept no user-supplied source URLs, arbitrary SQL or file names. MCP arguments are untrusted. Limit search size, page size and body size. Check Host and Origin before dispatch. A global token bucket protects the MCP route but can affect everyone during abuse. Account and review calls pass a per-address allowance first, then their own shared bucket. Add [Cloudflare rate limiting](https://developers.cloudflare.com/waf/rate-limiting-rules/) scoped to the MCP route as traffic warrants. Avoid interactive challenges on machine clients. Use an authenticated, isolated service for any future restricted workflow.

## Deployment

1. Build and test against the selected manuscript. Review the entire input for publication rights and private comments. Anything embedded in the reader can be downloaded. Never include secrets or reviewer identities in the input.
2. Run npm test, which compiles the code and produces the manifest and 31 pairs of HTML and JSON files. Then run `npm run compress` to write a tightly packed `.html.br` beside each page. It takes a minute or two, makes pages about a fifth smaller than the server's own packing and halves startup time. The server checks each packed copy against the manifest and ignores one that does not match. Record its manifest alongside the source commit. Retain the prior bundle for rollback.
3. Create a [Coolify Dockerfile application](https://coolify.io/docs/applications/builds/dockerfile) on port 8080. Bind the prepared directory at /data/nt-v5. Keep it read-only to the application user. The image runs as node. Mount only the bundle, never a checkout or a credentials directory. Use the [Docker health check](https://coolify.io/docs/applications/configuration/health-checks) without a competing dashboard check.
4. Set the [Coolify domain](https://coolify.io/docs/core/networking/domains), PUBLIC_ORIGIN and Cloudflare DNS consistently. Use HTTPS with [Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/) after confirming the proxy can obtain a certificate. Preserve the MCP headers and POST body. Avoid caching the MCP route or rewriting the inline script, whose digest is covered by the Content Security Policy. Reader documents have a short public cache lifetime and an ETag, so a returning browser revalidates and downloads nothing. Pages leave the origin as Brotli with `no-transform`. Keep Cloudflare features that rewrite HTML turned off so it passes them through unchanged. To serve pages from Cloudflare's edge, add a cache rule for the reader and landing hosts that excludes `/api/*` and `/mcp`, and purge it on each deploy. Sharing images and logos cache for one day.
5. Verify /healthz, the draft badge, a deep link, a Khmer lookup, a word panel, a real tools/list and tools/call, and the public snapshot digest. Restore both the previous image and bundle if validation fails. The server loads reader pages at startup. Deploy a new immutable directory with each update and restart the service.

## Accounts and the three sites

One process can answer for three exact origins. `PUBLIC_ORIGIN` is the reader, `SITE_ORIGIN` the landing page and `REVIEW_ORIGIN` the review site. Leave the last two unset and the server is the reader alone. Requests for any other host are refused. The landing page is the only indexable page. It forwards links that predate the move, such as /GEN#1:3, to the reader through a small page that keeps the book's sharing card and carries saved verses and settings from the old address once. The MCP endpoint answers on the reader and the landing address, so existing clients keep working.

Accounts turn on when `ACCOUNTS_DB` names a SQLite file. [Better Auth](https://better-auth.com/docs) handles sign-in by emailed code with roles `user`, `editor` and `superadmin`. Only the routes the pages call are reachable, each with the fields it needs. [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) guards every request for a code, with further limits per address and per mailbox. One session cookie on the parent domain covers the three sites. Every write must carry the site's own Origin. Saved verses, notes, responses, sign-offs and an append-only event log live in the same file. Deleting an account removes its saved verses, notes and sign-offs and detaches its responses.

| Setting | Purpose |
| --- | --- |
| `SITE_ORIGIN`, `REVIEW_ORIGIN` | Exact HTTPS origins of the landing page and review site |
| `ACCOUNTS_DB` | Path of the SQLite file, on a persistent volume the `node` user can write. Keep it outside the bundle directory |
| `AUTH_SECRET` | At least 32 random characters. Changing it signs everyone out |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | A Turnstile widget that lists all three hostnames |
| `MAIL_FROM` | Sender of sign-in codes, on a domain the mail service has verified |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_EMAIL_TOKEN` | Send through [Cloudflare Email Service](https://developers.cloudflare.com/email-service/). Give the token Email Sending read and write and nothing else. On Workers Free only addresses verified in the account receive mail, and the sign-in sheet says sign-up is still opening |
| `RESEND_API_KEY` | Send through [Resend](https://resend.com/docs) instead, when the Cloudflare pair is absent |
| `SUPERADMIN_EMAIL` | The owner's address. Only a sign-in with this address holds the role, and it is applied at startup |
| `COOKIE_DOMAIN` | Optional. Defaults to the landing page's hostname |
| `CLIENT_IP_HEADER` | Header carrying the visitor's address. Defaults to `cf-connecting-ip` under HTTPS |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | Optional sign-in providers. Register `/api/auth/callback/google` or `/facebook` on each of the three origins |
| `COMPARE_VERSIONS` | Optional. Bible.com version ids and labels, as `id=label,id=label`, that a reviewer may open on Bible.com beside a verse. Nothing from them is copied or stored. Confirm the publisher's terms before turning it on |

| `ACCOUNTS_BACKUPS` | Optional folder for hourly copies of the database, each checked before it is kept. A day of hourly copies and two weeks of daily ones are retained |

Under HTTPS the server refuses to start without the secret, Turnstile keys and mail settings. Add the three domains to one Coolify application and mount a second, writable volume for the database. Allow the origin to accept traffic from Cloudflare only, since the visitor's address is read from its header. Set `ACCOUNTS_BACKUPS` to a folder on that volume for hourly checked copies, and send them to another machine on a schedule, since copies on the same disk do not survive losing it. Restore one to a scratch path from time to time and run `PRAGMA integrity_check`. Keep the copies private. They hold email addresses and private notes. During a rolling deploy the old and new containers share the file for a few seconds. SQLite allows that on one machine, so readers see no interruption. Never point servers on two machines at the same file.

The database is SQLite through `node:sqlite`, in WAL mode with `synchronous=FULL`, so a recorded decision survives a power cut. One process is the only writer, and each change is written with its history entry in one transaction. The editors' lists and the chapter map are answered from indexes, so they stay fast as responses accumulate. Move to PostgreSQL if a second application server, automatic failover or point-in-time recovery becomes necessary. Queries go through Kysely, which keeps that move small. Build the reader bundle with `PUBLIC_ORIGIN` set to the reader's new origin so sharing cards and canonical links point there, and set `PREVIEW_ORIGIN` for `npm run fetch-preview` once the reader has moved.

Keep reviewers' identities out of exports. `/api/review/export` gives editors the accepted wording with its history and short opaque ids, for the translation workflow to apply. The published text changes only through a new edition.

## Review roadmap

For each disputed choice, record a stable decision ID, versioned verse and token IDs, selected wording, alternatives, claims in Khmer and English, supporting and contrary sources with precise locators, review status and superseded decision. Keep the reviewer identity private by default. Promote only approved fields through an explicit publication export. A content hash gives change detection, not human approval.

Maintain a bilingual regression set including John 1:1, 1:18, 1:34, 3:8, 5:4, 7:53–8:11 and 21:17. Test the distinction between context and explicit Greek, homographs, repeated lemmas, question ambiguity, unavailable books and absent decision evidence. Score retrieval and generated answers separately. Have Khmer readers assess comprehension and biblical-language reviewers assess the cited reasoning. Programmatic tests do not establish either.

## Reading theme

Readers choose from five color themes, Sky, Sunrise, Berry, Ember and Aurora, from the settings cog. Each has light and dark palettes and its own mark in [brand](brand/). Sky is the default and keeps the original blue values. Light, dark or the device setting is a separate choice. Settings leave the page undimmed so readers can judge the colors and text size on the passage itself. The draft notice is in the information panel, one tap from every page. On the desktop side rail the book appears without its tile.

The Khmer text stays on near-white or near-black paper in every theme. The tinted pane keeps the current verse in view alongside its evidence, informed by the [Logos Insights panel](https://support.logos.com/hc/en-us/articles/25352521268109-Using-the-Insights-Panel). As in [Readwise Reader's appearance controls](https://docs.readwise.io/reader/docs/faqs/appearance), reading text, highlights and surfaces change together.

[themes.css](reader/themes.css) holds every color role for both pages, following [Radix's color scale roles](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale). Roles keep one job across themes: --blue is the main accent whatever its hue, --underline marks word links and --accent marks grammar. Save the gradient for the primary action and side rail. A line and a fill distinguish the selected phrase. The hues were chosen in OKLCH and the lightness was adjusted to reach the contrast target. The test suite checks all ten palettes against [WCAG text contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), with 3:1 for meaningful lines. This partial test does not certify accessibility.

[theme.js](reader/theme.js) runs in the head before the first paint. It keeps `jn8.theme`, `jn8.dark` and `jn8.plain` in local storage and mirrors them to a `kb.look` cookie on the parent domain, so the landing page, reader and review site look the same. The cookie holds those three choices and nothing else. An unknown value falls back to Sky and a null `jn8.dark` follows the device. Safari can clear this storage after seven days of use without a visit, which resets the colors. To add a theme, add its name to theme.js, both palettes to themes.css, its mark to brand/themes and its name to the lists in prepare.ts and the tests.

## Sharing cards

The book pages include [Open Graph](https://ogp.me/) and X card tags before the reader scripts and embedded fonts. The homepage and John aliases use the same card. Other books use their own title and image. Verse fragments are local to the browser. The server retains the draft’s noindex directive and allows [link preview crawlers](https://developers.facebook.com/documentation/sharing/webmasters/web-crawlers) to read the public pages and images.

Set PUBLIC_ORIGIN at build time as well as runtime for any domain other than https://khmerbible.com. The build versions each image URL using the JPEG content. Deploy the reader bundle and Docker image from the same revision, since the bundle contains the tags and the container serves the images.

The 1200 × 630 JPEGs in [brand/share](brand/share/) are ready to use. They place the logo's book and a title in the modern Khmer face on blue, with everything inside a central square for apps that crop. To refresh the artwork after a logo, font or catalog change, run `npm run build`, then `node scripts/share-images.cjs` with the same Playwright setup as the navigation tests, then `npm test` to rebuild the pages and check the image URLs.

## Interface icons

`reader/icons.js` holds the interface icons. They come from [Lucide](https://lucide.dev) 1.97.0, apart from the two line-spacing icons, which are ours. Take new ones from the same set. Its [license](reader/lucide.license) travels with every page.

## Browser and home-screen icons

Run `node scripts/icons.cjs` with the Playwright setup from the README to regenerate [the icon files](brand/icons/) after changing the logo. The tab icon is a copy of it and supplies the ICO fallback. An open page swaps its tab icon to match the chosen theme. The pages and manifest version each icon URL by its content, so a new logo is not held back by caches. Installed icons stay Sky, since the manifest and Apple artwork are fixed when the site is added to the home screen. The maskable version leaves room for launcher cropping. The public [web app manifest](brand/icons/site.webmanifest) opens the reader at the site root. It does not provide offline caching. Keep the study bundle's checksum manifest outside the HTTP routes.
