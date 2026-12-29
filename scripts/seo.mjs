import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const base = 'https://ozo33333-alt.github.io/alternative-racing-site/';
const pages = [];
for (const dir of ['', 'journal/', 'about/', 'contact/', 'privacy/']) {
  for (const name of readdirSync(dir || '.').filter(n => n.endsWith('.html'))) {
    const file = dir + name;
    const source = readFileSync(file, 'utf8');
    const canonical = source.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    if (!canonical) throw Error('Missing canonical in ' + file);
    const redirect = source.includes('http-equiv="refresh"');
    const path = redirect ? source.match(/content="0; url=([^"]+)"/)[1] : file.replace(/(^|\/)index\.html$/, '$1');
    const root = canonical.slice(0, canonical.length - path.length);
    if (!canonical.endsWith(path) || !root.endsWith('/')) throw Error('Check canonical in ' + file);
    const updated = source.replaceAll(root, base);
    if (updated !== source) writeFileSync(file, updated);
    if (!redirect && !source.includes('noindex')) pages.push(base + path);
  }
}
writeFileSync('sitemap.xml', [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...pages.sort().map(url => '  <url><loc>' + url + '</loc></url>'),
  '</urlset>', ''
].join('\n'));
writeFileSync('robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + base + 'sitemap.xml\n');
