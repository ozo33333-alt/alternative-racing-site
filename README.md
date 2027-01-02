# ALTERNATIVE RACING

Static brand site for ALTERNATIVE RACING.

## Local Preview

Run `python -m http.server 8765 --bind 127.0.0.1` at the repository root and open http://127.0.0.1:8765/journal/.

## Journal and SEO

### Language switch

The public header defaults to English. EN / JP stores the choice in localStorage under
`alt-r.language`. Source HTML remains readable in its original language without JavaScript.
Add complete text passages to `assets/translations.js` under the **target** language:
`ja` for English originals and `en` for Japanese originals. Match punctuation and collapse
whitespace to one space. Translate each side of an inline link separately. Unmatched text
stays in its original language. For bilingual titles keep the English subtitle in
`p[lang="en"]` beside the Japanese headline. Test both directions and the Journal filters.

### Publishing

Keep outlines unlisted with `<meta name="robots" content="noindex">` until the text is ready.
To publish, remove that tag and the Outline label, add the article in journal/index.html only,
restore its category filter if needed, connect related and previous/next links,
update visible and structured dates, then run `node scripts/seo.mjs`. Verify the canonical URL
appears in sitemap.xml and commit the regenerated homepage and sitemap with the article.
Keep The Origin first and add new articles directly below it, newest first. The homepage
features The Origin followed by the first three other entries. Run `node scripts/seo.mjs --preview-only`
to refresh just that selection without rewriting the sitemap or robots.txt. Use filenames relative
to journal/ for article links. Both lists use assets/journal-entries.css.

Copy journal/article-template.html to a keyword slug in journal/. Remove the noindex meta tag, set the canonical and og:url to the new absolute URL, and update the metadata, JSON-LD, dates, headings, image alt and links. Add a row in journal/index.html and update adjacent articles. Remove Outline when the text is published.

Run `node scripts/seo.mjs` and commit the generated HTML, sitemap.xml and robots.txt. For a domain move, change only the base constant in that script (keep the trailing slash) and run it again. Update the public URL documented below. Redirects, the template and the independent hitsudan-board app are excluded. Project Pages serves robots.txt below the project path. Serve it at the domain root once a domain is available.

## GitHub Pages

Repository:

```text
https://github.com/ozo33333-alt/alternative-racing-site
```

Expected public site URL after GitHub Pages deploy:

```text
https://ozo33333-alt.github.io/alternative-racing-site/
```

If the public site does not open yet, commit and push the latest changes from GitHub Desktop, then wait for the GitHub Pages workflow to finish in the Actions tab.

## Product Assets

- `jersey.png`: One-piece jersey
- `assets/racing-tights.png`: Long tights
- `assets/base-layer-design.png`: Inner shirt / base layer
- `assets/off-bike-design.png`: Oversize long T-shirt / street line
