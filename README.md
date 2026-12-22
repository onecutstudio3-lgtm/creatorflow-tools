# CreatorFlow Tools

Free, client-side web tools for short-form video creators, published as a static site on GitHub Pages.

**Live site:** https://onecutstudio3-lgtm.github.io/creatorflow-tools/

## Tools

| Page | What it does |
| --- | --- |
| `script-timer.html` | Short-form script timer & word counter — words, characters, runtime at 120/150/180 WPM, 15/30/60-second fit gauges. Korean text is timed by syllable. |
| `rpm-calculator.html` | YouTube / TikTok / Reels RPM & revenue estimator — daily, monthly and yearly figures plus scenario tables. Estimates only. |
| `utm-builder.html` | Campaign & affiliate UTM link builder — live preview, validation, one-click copy. |
| `aspect-ratio.html` | Video aspect ratio & safe zone calculator — exact pixel dimensions and approximate platform UI coverage. |
| `video-bitrate-calculator.html` | Video file size & bitrate estimator — size and upload time from bitrate and runtime, preset table, and the highest bitrate that still fits Discord, email, WhatsApp, KakaoTalk and other size limits. |
| `youtube-title-checker.html` | YouTube title & description length checker — character limits, measured pixel width, truncation previews for search, feed and sidebar, plus hashtag, link and chapter checks. |
| `engagement-rate-calculator.html` | Engagement rate calculator — by followers and by reach for Instagram, TikTok and YouTube, per-post averages, platform and follower-tier benchmarks, copyable summary. |
| `caption-length-checker.html` | Social caption length & line-break checker — hard limits for eight platforms, what the feed shows before “more”, hashtag and mention counts, X weighted counting, and one-click spacing and hashtag-block fixes. |
| `rate-card-calculator.html` | Creator rate card & brand deal fee estimator — base fee by platform, follower tier and average views from 2026 benchmark data, add-ons for usage rights, exclusivity, whitelisting, footage and rush, management fee, and a copyable quote. |
| `thumbnail-ab-calculator.html` | Thumbnail CTR & A/B test significance calculator — CTR and relative lift for two variants, a two-proportion z-test with p-value and 90/95/99 thresholds, the impressions a conclusive test needs, and a sample-size planner with a reference table. |
| `voiceover-cost-calculator.html` | Voiceover & podcast recording time, cost and file size estimator — words to finished runtime at a chosen speaking speed, booth and editing hours from retake and edit factors, a Low / Suggested / High quote from the GVAA rate guide (Sept 2026) and 2026 podcast and audiobook editing ranges, and exact delivery file sizes per audio format. |
| `bio-length-checker.html` | Social bio & profile field length checker — one bio counted against the published profile limits on Instagram, TikTok, X, YouTube, LinkedIn, Threads, Bluesky and Pinterest, an over/under table for all eight, display name and username counters with character rules, word-safe trim and one-step undo, and a source table marking every figure as published or reported. |
| `affiliate-roas-calculator.html` | Affiliate commission & break-even ROAS calculator — commission per sale after approval, earnings per click, break-even CPC and ROAS on the sale value, a monthly traffic P&L and sales-to-goal; a seller side with profit before ads, break-even ROAS, max cost per sale and click, target ROAS and a ROAS what-if table; plus 2026 commission, ROAS and cost benchmarks with sources. |
| `email-subject-line-checker.html` | Email subject line length & inbox preview checker — character and word counts, the first 33 characters that Gmail for Android shows, where Gmail (33/37), Apple Mail (48) and desktop Gmail (88) cut a subject, how the preheader fills the row, SpamAssassin subject-rule scoring, preheader length guidance, short-subject templates and a copyable report. |
| `chapter-timestamp-formatter.html` | Chapter timestamp formatter & validator — parses timestamps from any common format, sorts and de-duplicates them, validates against YouTube's 10-second, Spotify's 30-second and Apple Podcasts' 2-minute rules, and copies the list as a YouTube description, Spotify description, Apple chapter block, Markdown or CSV. |
| `subtitle-reading-speed-checker.html` | Subtitle reading speed & cue checker — parses an SRT or WebVTT file, measures every cue's reading speed in CPS or WPM, line length, line count, duration and overlaps against the Netflix English (20/17 CPS, 42 chars, 2 lines, 5/6–7 s), BBC (160–180 WPM, 37/25 chars, 2–3 lines), TED (21 CPS) and DCMP (130–160 WPM, 32 chars, 2 lines, 40 frames–6 s) guides — with reflow, split, borrow-gap and trim-overlap fixes, a 7-column cue table and an exportable SRT and report. |
| `newsletter-revenue-calculator.html` | Newsletter growth, churn & sponsorship revenue calculator — projects a subscriber list 3/6/12/24 months from monthly adds and churn with a month-by-month chart, paid subscription revenue after Substack/beehiiv platform, billing and card fees, sponsorship revenue from CPM per 1,000 subscribers with extra slots at 58% of the main slot, list-math stats (net adds, break-even adds, doubling, ceiling), a churn scenario table, an optional revenue-goal month finder, and December 2026 CPM, open-rate and paid-tier benchmarks with sources. |
| `ai-credits-cost-calculator.html` | AI credits & per-video cost calculator — turns monthly videos into the credits, characters or minutes Google Flow, Kling, Runway, ElevenLabs, Cartesia, Murf, Submagic, Captions, Descript and CapCut charge, picks the cheapest published plan whose allowance (and, for Submagic, video and length limit) covers each tool, and reports the monthly total, cost per video and cost per finished minute on monthly or yearly billing, with December 2026 rate tables and sources. |
| `ypp-eligibility-calculator.html` | YouTube Partner Program eligibility & watch hours calculator — checks subscribers, qualified watch hours and qualified Shorts views against today's thresholds (1,000 + 4,000 hours or 10M Shorts views until Jan 31, 2027) and the doubled thresholds from Feb 1, 2027 (1,000 + 8,000 hours in 365 days or 20M Shorts views in 90 days), the unchanged 500-subscriber fan funding tier, and the 10M monthly Shorts bar for existing partners; turns a weekly upload plan into a monthly pace, projects the soonest eligibility date, reverses the arithmetic for a target date, and includes the before/after threshold tables, what-counts rules and sources (read December 2026). |

Supporting pages: `about.html`, `contact.html`, `privacy.html` (AdSense-ready), `terms.html`, `404.html`, `sitemap.xml`, `robots.txt`.

## Stack

Plain HTML, CSS and JavaScript. No build step, no framework, no external requests. To preview locally:

```sh
python3 -m http.server 8000
# http://localhost:8000
```

## Notes

- Everything runs in the browser; nothing typed into the tools is transmitted or stored.
- Revenue and safe-zone figures are labelled as estimates, not guarantees.
- `assets/img/og-cover.png` is the social preview image referenced by every page.

## Deploying

GitHub Pages is served from the `gh-pages` branch (root). Pushing to `gh-pages` alone is enough
to publish, but keep `main` in sync so the history stays readable:

```sh
git add -A && git commit -m "..." && git push origin main
git branch -f gh-pages main && git push -f origin gh-pages
```

HTML is cached by the CDN for about 10 minutes; asset URLs carry a `?v=` query so bump it when
CSS or JS changes.
