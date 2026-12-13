// Downloads one RSS / Atom / RDF feed and turns it into a simple list of items.
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  cdataPropName: false,
  // Some feeds use thousands of &entities; and trip the parser's safety limit,
  // so we leave them alone here and decode them ourselves below.
  processEntities: false,
  htmlEntities: false,
});

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', rupee: '₹' };

export function decodeEntities(s) {
  let out = String(s || '');
  // Run twice: some feeds double-encode (&amp;#8217;).
  for (let i = 0; i < 2; i++) {
    out = out
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => safeChar(parseInt(d, 10)))
      .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m);
  }
  return out;
}
function safeChar(code) {
  try { return String.fromCodePoint(code); } catch { return ''; }
}

const USER_AGENT = 'StratWireBot/1.0 (+https://github.com/; RSS reader for a non-commercial news index)';

const asArray = (x) => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]);

// Pull plain text out of whatever the XML parser gave us.
export function textOf(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return textOf(v[0]);
  if (typeof v === 'object') return textOf(v['#text'] ?? v['@_href'] ?? '');
  return '';
}

// Remove HTML tags and squeeze whitespace, so summaries are plain text.
export function cleanText(html, max = 320) {
  // Decode first (descriptions often arrive as escaped HTML), then strip tags.
  const s = decodeEntities(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40)).trim() + '…';
}

// Remove the "The post … appeared first on …" style lines that blog feeds add, and a repeated title.
export function tidySummary(summary, title) {
  let s = String(summary || '')
    .replace(/The post .{0,300}? appeared first on .{0,80}?\.?\s*$/i, '')
    .replace(/This article was originally published on [\w.-]+\.?/i, '')
    .replace(/Read the full article on [\w.-]+:?.*$/i, '')
    .replace(/\s*(?:Continue reading|Read more|Read More)\.{0,3}\s*(?:»|→)?\s*$/i, '')
    .replace(/\s*\[(?:…|\.\.\.|&hellip;)\]\s*$/, '…')
    .trim();
  const t = title.trim().toLowerCase();
  if (t && s.toLowerCase().startsWith(t)) s = s.slice(t.length).replace(/^[\s:.\-–—]+/, '');
  if (s.length < 25 || s.toLowerCase() === t) return '';
  return s;
}

function linkOf(item) {
  // RSS: <link>url</link>. Atom: <link href="url" rel="alternate"/> (one or many).
  const links = asArray(item.link);
  for (const l of links) {
    if (typeof l === 'string' && l.startsWith('http')) return l.trim();
    if (l && typeof l === 'object') {
      const rel = l['@_rel'];
      if (l['@_href'] && (!rel || rel === 'alternate')) return String(l['@_href']).trim();
      if (l['#text'] && String(l['#text']).startsWith('http')) return String(l['#text']).trim();
    }
  }
  const guid = textOf(item.guid);
  if (guid.startsWith('http')) return guid.trim();
  return '';
}

function imageOf(item) {
  const media = asArray(item['media:content']).concat(asArray(item['media:thumbnail']));
  for (const m of media) if (m && m['@_url']) return m['@_url'];
  const enc = asArray(item.enclosure).find((e) => e && String(e['@_type'] || '').startsWith('image'));
  if (enc) return enc['@_url'];
  return '';
}

export async function fetchFeed(url, { timeoutMs = 20000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' },
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const xml = await res.text();
  const doc = parser.parse(xml);

  let raw = [];
  if (doc.rss && doc.rss.channel) raw = asArray(doc.rss.channel.item);
  else if (doc.feed) raw = asArray(doc.feed.entry);
  else if (doc['rdf:RDF']) raw = asArray(doc['rdf:RDF'].item);
  else throw new Error('Not an RSS/Atom feed');

  return raw.map((it) => {
    const source = it.source ? decodeEntities(textOf(it.source)).trim() : '';
    const title = cleanText(textOf(it.title), 300);
    return {
      title,
      link: decodeEntities(linkOf(it)),
      summary: cleanText(tidySummary(cleanText(textOf(it.description ?? it.summary ?? it.content ?? it['content:encoded']), 2000), title)),
      published: textOf(it.pubDate ?? it.published ?? it.updated ?? it['dc:date']),
      image: imageOf(it),
      origin: source, // Google News puts the real publisher here
    };
  }).filter((it) => it.title && it.link);
}
