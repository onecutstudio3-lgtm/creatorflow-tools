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
